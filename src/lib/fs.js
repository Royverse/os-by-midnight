'use client';

// One file system for the whole desktop: the Terminal, Finder and Notes all
// read and write the same tree, and it is kept in localStorage between visits.

import { useSyncExternalStore } from 'react';

const KEY = 'midnight-fs-v1';
export const HOME = '/home/guest';

const file = (content) => ({ type: 'file', content, mtime: Date.now() });
const dir = (children = {}) => ({ type: 'dir', children, mtime: Date.now() });

function seed() {
    // Notes used to keep one note in its own key; it becomes a file here.
    let oldNote = '';
    try { oldNote = localStorage.getItem('midnight-notes') || ''; } catch { /* private mode */ }
    return dir({
        home: dir({
            guest: dir({
                Desktop: dir({
                    'readme.txt': file(
                        'Midnight OS\n\n' +
                        'A desktop that runs in a browser tab, with an emulated x86 PC inside it.\n\n' +
                        'Try:\n' +
                        '  - Boot KolibriOS from the desktop, or type `boot` in Terminal.\n' +
                        '  - Write something in Terminal: echo hello > hi.txt, then `edit hi.txt`.\n' +
                        '  - Everything you save here stays in this browser.\n'
                    ),
                }),
                Documents: dir({
                    'notes.txt': file(oldNote || 'Things to try:\n- ls, cd, cat, mkdir, neofetch\n- boot kolibri\n'),
                    'plan.md': file('# Plan\n1. Boot a real OS in a tab\n2. Make the shell feel at home\n3. Polish\n'),
                }),
                Downloads: dir(),
            }),
        }),
        media: dir({
            floppy: dir({
                'kolibri.img': { type: 'disk', image: 'kolibri', size: 1474560, mtime: Date.now() },
            }),
        }),
        etc: dir({
            hostname: file('midnight\n'),
            motd: file('Welcome to Midnight OS. Type `help` to see what this shell can do.\n'),
        }),
    });
}

let root = null;
const listeners = new Set();
let version = 0;

function load() {
    if (root) return root;
    if (typeof window === 'undefined') return (root = seed());
    try {
        const saved = localStorage.getItem(KEY);
        root = saved ? JSON.parse(saved) : seed();
    } catch {
        root = seed();
    }
    return root;
}

function commit() {
    version++;
    try { localStorage.setItem(KEY, JSON.stringify(root)); } catch { /* full or private */ }
    listeners.forEach((fn) => fn());
}

export function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

// Re-renders the caller whenever anything in the tree changes.
export function useFs() {
    return useSyncExternalStore(subscribe, () => version, () => 0);
}

export function resolve(path, cwd = HOME) {
    if (!path) return cwd;
    if (path === '~' || path.startsWith('~/')) path = HOME + path.slice(1);
    const parts = (path.startsWith('/') ? path : `${cwd}/${path}`).split('/');
    const out = [];
    for (const p of parts) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop();
        else out.push(p);
    }
    return '/' + out.join('/');
}

export function pretty(path) {
    if (path === HOME) return '~';
    return path.startsWith(HOME + '/') ? '~' + path.slice(HOME.length) : path;
}

export function stat(path) {
    let node = load();
    for (const part of path.split('/').filter(Boolean)) {
        if (node.type !== 'dir' || !node.children[part]) return null;
        node = node.children[part];
    }
    return node;
}

export function list(path) {
    const node = stat(path);
    if (!node || node.type !== 'dir') return null;
    return Object.entries(node.children)
        .map(([name, n]) => ({ name, ...n, path: resolve(name, path) }))
        .sort((a, b) => (a.type === 'dir') !== (b.type === 'dir') ? (a.type === 'dir' ? -1 : 1) : a.name.localeCompare(b.name));
}

function parentOf(path) {
    const i = path.lastIndexOf('/');
    return { parent: path.slice(0, i) || '/', name: path.slice(i + 1) };
}

class FsError extends Error {}

export function readFile(path) {
    const node = stat(path);
    if (!node) throw new FsError(`${pretty(path)}: No such file or directory`);
    if (node.type === 'dir') throw new FsError(`${pretty(path)}: Is a directory`);
    if (node.type === 'disk') throw new FsError(`${pretty(path)}: binary disk image (try: boot ${pretty(path)})`);
    return node.content;
}

export function writeFile(path, content, { append = false } = {}) {
    const { parent, name } = parentOf(path);
    const p = stat(parent);
    if (!p || p.type !== 'dir') throw new FsError(`${pretty(parent)}: No such directory`);
    if (!name) throw new FsError('missing file name');
    const existing = p.children[name];
    if (existing && existing.type !== 'file') throw new FsError(`${pretty(path)}: not a text file`);
    p.children[name] = file(append && existing ? existing.content + content : content);
    commit();
}

export function makeDir(path) {
    const { parent, name } = parentOf(path);
    const p = stat(parent);
    if (!p || p.type !== 'dir') throw new FsError(`${pretty(parent)}: No such directory`);
    if (p.children[name]) throw new FsError(`${pretty(path)}: File exists`);
    p.children[name] = dir();
    commit();
}

export function remove(path, { recursive = false } = {}) {
    const { parent, name } = parentOf(path);
    const p = stat(parent);
    const node = p && p.children[name];
    if (!node) throw new FsError(`${pretty(path)}: No such file or directory`);
    if (path === HOME || path === '/') throw new FsError(`refusing to remove ${pretty(path)}`);
    if (node.type === 'dir' && Object.keys(node.children).length && !recursive) {
        throw new FsError(`${pretty(path)}: Directory not empty (use rm -r)`);
    }
    delete p.children[name];
    commit();
}

export function move(from, to) {
    const src = parentOf(from);
    const sp = stat(src.parent);
    const node = sp && sp.children[src.name];
    if (!node) throw new FsError(`${pretty(from)}: No such file or directory`);
    const target = stat(to);
    const dest = target && target.type === 'dir' ? { parent: to, name: src.name } : parentOf(to);
    const dp = stat(dest.parent);
    if (!dp || dp.type !== 'dir') throw new FsError(`${pretty(dest.parent)}: No such directory`);
    delete sp.children[src.name];
    dp.children[dest.name] = node;
    commit();
}

export function reset() {
    root = seed();
    commit();
}

export function sizeOf(node) {
    if (node.type === 'disk') return node.size;
    if (node.type === 'file') return new Blob([node.content]).size;
    return 0;
}

export { FsError };
