'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useWindowManager } from '../context/WindowManager';
import { useTheme } from '../context/ThemeContext';
import { APPS, appById, launch, bootPC } from '../lib/apps';
import * as fs from '../lib/fs';

const HELP = [
    ['ls [-l] [dir]', 'list a folder'],
    ['cd [dir]', 'change folder (~ is home)'],
    ['pwd', 'print the current folder'],
    ['cat <file>', 'print a file'],
    ['echo <text> [> file]', 'print text, or write (>) or append (>>) it to a file'],
    ['touch, mkdir, rm [-r], mv', 'make, remove and move files'],
    ['tree [dir]', 'show a folder and everything in it'],
    ['edit <file>', 'open a file in Notes'],
    ['open <app>', 'open an app (try: apps)'],
    ['boot [kolibri | <file.img>]', 'start the emulated PC'],
    ['neofetch', 'about this system'],
    ['theme [light | dark]', 'switch the desktop theme'],
    ['date, uptime, whoami, uname, history, clear, exit', ''],
];

const COMMANDS = ['apps', 'boot', 'cat', 'cd', 'clear', 'date', 'echo', 'edit', 'exit', 'help', 'history', 'hostname', 'ls', 'mkdir', 'mv', 'neofetch', 'open', 'pwd', 'rm', 'theme', 'touch', 'tree', 'uname', 'uptime', 'whoami'];

const MOON = [
    '      .-""-.   ',
    '    .\'  .-\'    ',
    '   /   /       ',
    '  |   |        ',
    '   \\   \\       ',
    '    \'.  \'-.    ',
    '      \'-..-\'   ',
];

// Splits a command line into words, keeping "quoted strings" together
function tokenize(line) {
    const out = [];
    const re = /"([^"]*)"|'([^']*)'|(>>|>)|(\S+)/g;
    let m;
    while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
    return out;
}

function browserName() {
    const ua = navigator.userAgent;
    const brands = navigator.userAgentData?.brands?.map((b) => b.brand).filter((b) => !/Not.?A.?Brand|Chromium/i.test(b));
    if (brands?.length) return brands[0];
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Edg\//.test(ua)) return 'Edge';
    if (/Chrome\//.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'a browser';
}

function platformName() {
    const p = navigator.userAgentData?.platform || navigator.platform || '';
    if (/Win/i.test(p)) return 'Windows';
    if (/Mac/i.test(p)) return /iPhone|iPad/.test(navigator.userAgent) ? 'iOS' : 'macOS';
    if (/Android/i.test(p) || /Android/.test(navigator.userAgent)) return 'Android';
    if (/Linux/i.test(p)) return 'Linux';
    return p || 'unknown';
}

const since = (ms) => {
    const m = Math.floor(ms / 60000);
    return m < 1 ? `${Math.floor(ms / 1000)} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

function countFiles(path = '/') {
    const items = fs.list(path) || [];
    return items.reduce((n, i) => n + (i.type === 'dir' ? countFiles(i.path) : 1), 0);
}

function treeLines(path, prefix = '') {
    const items = fs.list(path) || [];
    return items.flatMap((item, i) => {
        const last = i === items.length - 1;
        const line = `${prefix}${last ? '└── ' : '├── '}${item.name}${item.type === 'dir' ? '/' : ''}`;
        return item.type === 'dir' ? [line, ...treeLines(item.path, prefix + (last ? '    ' : '│   '))] : [line];
    });
}

export default function Terminal() {
    const wm = useWindowManager();
    const { theme, toggleTheme } = useTheme();
    const [lines, setLines] = useState([]);
    const [input, setInput] = useState('');
    const [cwd, setCwd] = useState(fs.HOME);
    const [history, setHistory] = useState([]);
    const [cursor, setCursor] = useState(-1);
    const inputRef = useRef(null);
    const scrollRef = useRef(null);

    useEffect(() => {
        setLines([
            { kind: 'out', text: 'Midnight shell 1.0' },
            { kind: 'dim', text: 'Type help to see the commands, or boot to start the emulated PC.' },
        ]);
        inputRef.current?.focus();
    }, []);

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }, [lines]);

    const prompt = `guest@midnight:${fs.pretty(cwd)}$`;

    const run = (raw) => {
        const out = [];
        const print = (text, kind = 'out') => out.push({ kind, text });
        let nextCwd = cwd;
        let clear = false;
        const words = tokenize(raw.trim());
        const [cmd, ...rawArgs] = words;

        // Redirection: echo hi > file
        let redirect = null;
        const r = rawArgs.findIndex((a) => a === '>' || a === '>>');
        const args = r >= 0 ? rawArgs.slice(0, r) : rawArgs;
        if (r >= 0) redirect = { append: rawArgs[r] === '>>', path: rawArgs[r + 1] };
        const flags = new Set(args.filter((a) => /^-\w+$/.test(a)).flatMap((a) => a.slice(1).split('')));
        const operands = args.filter((a) => !/^-\w+$/.test(a));
        const at = (p) => fs.resolve(p, cwd);

        try {
            switch (cmd) {
                case undefined: break;
                case 'help':
                    HELP.forEach(([c, d]) => print(d ? `${c.padEnd(30)}${d}` : c));
                    break;
                case 'ls': {
                    const target = at(operands[0] || '.');
                    const node = fs.stat(target);
                    if (!node) throw new fs.FsError(`ls: ${operands[0]}: No such file or directory`);
                    if (node.type !== 'dir') { print(operands[0]); break; }
                    const items = fs.list(target);
                    if (flags.has('l')) {
                        items.forEach((i) => print(`${i.type === 'dir' ? 'd' : '-'}rw-r--r--  ${String(fs.sizeOf(i)).padStart(8)}  ${new Date(i.mtime).toLocaleDateString(undefined, { month: 'short', day: '2-digit' })}  ${i.name}${i.type === 'dir' ? '/' : ''}`));
                    } else if (items.length) {
                        out.push({ kind: 'ls', items });
                    }
                    break;
                }
                case 'cd': {
                    const target = at(operands[0] || '~');
                    const node = fs.stat(target);
                    if (!node) throw new fs.FsError(`cd: ${operands[0]}: No such file or directory`);
                    if (node.type !== 'dir') throw new fs.FsError(`cd: ${operands[0]}: Not a directory`);
                    nextCwd = target;
                    break;
                }
                case 'pwd': print(cwd); break;
                case 'cat':
                    if (!operands.length) throw new fs.FsError('cat: which file?');
                    operands.forEach((p) => print(fs.readFile(at(p)).replace(/\n$/, '')));
                    break;
                case 'echo': {
                    const text = operands.join(' ');
                    if (redirect) {
                        if (!redirect.path) throw new fs.FsError('echo: where to? (echo text > file)');
                        fs.writeFile(at(redirect.path), text + '\n', { append: redirect.append });
                    } else print(text);
                    break;
                }
                case 'touch':
                    operands.forEach((p) => { if (!fs.stat(at(p))) fs.writeFile(at(p), ''); });
                    break;
                case 'mkdir':
                    if (!operands.length) throw new fs.FsError('mkdir: which folder?');
                    operands.forEach((p) => fs.makeDir(at(p)));
                    break;
                case 'rm':
                    if (!operands.length) throw new fs.FsError('rm: which file?');
                    operands.forEach((p) => fs.remove(at(p), { recursive: flags.has('r') || flags.has('f') }));
                    break;
                case 'mv':
                    if (operands.length !== 2) throw new fs.FsError('mv: usage: mv <from> <to>');
                    fs.move(at(operands[0]), at(operands[1]));
                    break;
                case 'tree': {
                    const target = at(operands[0] || '.');
                    if (fs.stat(target)?.type !== 'dir') throw new fs.FsError(`tree: ${operands[0]}: Not a directory`);
                    print(fs.pretty(target));
                    treeLines(target).forEach((l) => print(l));
                    break;
                }
                case 'edit':
                case 'nano':
                case 'vi': {
                    if (!operands.length) throw new fs.FsError(`${cmd}: which file?`);
                    const target = at(operands[0]);
                    const node = fs.stat(target);
                    if (node && node.type !== 'file') throw new fs.FsError(`${cmd}: ${operands[0]}: not a text file`);
                    if (!node) fs.writeFile(target, '');
                    launch(wm.openWindow, 'notes', { path: target }, { replace: true });
                    print(`Opened ${fs.pretty(target)} in Notes`, 'dim');
                    break;
                }
                case 'apps':
                    APPS.filter((a) => !a.dockOnly).forEach((a) => print(`${a.id.padEnd(12)}${a.name}`));
                    break;
                case 'open': {
                    const name = (operands[0] || '').toLowerCase();
                    const app = appById(name) || APPS.find((a) => a.name.toLowerCase() === name);
                    if (!app) throw new fs.FsError(`open: no app called "${operands[0] || ''}" (try: apps)`);
                    if (app.id === 'terminal') { print('You are here.', 'dim'); break; }
                    launch(wm.openWindow, app.id);
                    break;
                }
                case 'boot': {
                    const what = operands[0] || 'kolibri';
                    if (what !== 'kolibri') {
                        const node = fs.stat(at(what));
                        if (node?.type !== 'disk') throw new fs.FsError(`boot: ${what}: not a disk image (try: boot kolibri, or ls /media/floppy)`);
                    }
                    bootPC(wm, 'kolibri');
                    print('Powering on the PC with KolibriOS…', 'dim');
                    break;
                }
                case 'neofetch': out.push({ kind: 'neofetch' }); break;
                case 'theme': {
                    const want = operands[0];
                    if (want && want !== 'light' && want !== 'dark') throw new fs.FsError('theme: light or dark');
                    if (!want || want !== theme) toggleTheme();
                    print(`Theme: ${want || (theme === 'light' ? 'dark' : 'light')}`, 'dim');
                    break;
                }
                case 'date': print(new Date().toString()); break;
                case 'uptime': print(`up ${since(performance.now())}`); break;
                case 'whoami': print('guest'); break;
                case 'hostname': print('midnight'); break;
                case 'uname':
                    print(flags.has('a') ? `Midnight 1.0 midnight web ${platformName()} ${browserName()}` : 'Midnight');
                    break;
                case 'history': history.forEach((h, i) => print(`${String(i + 1).padStart(4)}  ${h}`)); break;
                case 'clear': clear = true; break;
                case 'exit': wm.closeWindow('terminal'); break;
                case 'sudo': throw new fs.FsError('guest is not in the sudoers file. This incident will be reported.');
                default:
                    throw new fs.FsError(`${cmd}: command not found. Try help.`);
            }
        } catch (e) {
            if (e instanceof fs.FsError) print(e.message.replace(/^(?!\w+: )/, `${cmd}: `), 'err');
            else { console.error(e); print(`${cmd}: ${e.message}`, 'err'); }
        }

        setLines((prev) => [...(clear ? [] : prev), ...(clear ? [] : [{ kind: 'in', prompt, text: raw }]), ...out]);
        setCwd(nextCwd);
    };

    const complete = () => {
        const words = input.split(/\s+/);
        const last = words[words.length - 1];
        let options;
        if (words.length === 1) {
            options = COMMANDS.filter((c) => c.startsWith(last));
        } else if (words[0] === 'open') {
            options = APPS.filter((a) => !a.dockOnly && a.id.startsWith(last)).map((a) => a.id);
        } else {
            const slash = last.lastIndexOf('/');
            const dirPart = slash >= 0 ? last.slice(0, slash + 1) : '';
            const base = last.slice(slash + 1);
            const items = fs.list(fs.resolve(dirPart || '.', cwd)) || [];
            options = items.filter((i) => i.name.startsWith(base)).map((i) => dirPart + i.name + (i.type === 'dir' ? '/' : ''));
        }
        if (options.length === 1) {
            words[words.length - 1] = options[0] + (options[0].endsWith('/') ? '' : ' ');
            setInput(words.join(' '));
        } else if (options.length > 1) {
            // Fill in what they share and show the choices
            let common = options[0];
            options.forEach((o) => { while (!o.startsWith(common)) common = common.slice(0, -1); });
            words[words.length - 1] = common;
            setInput(words.join(' '));
            setLines((prev) => [...prev, { kind: 'in', prompt, text: input }, { kind: 'dim', text: options.join('   ') }]);
        }
    };

    const onKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (input.trim()) setHistory((h) => [...h, input]);
            setCursor(-1);
            run(input);
            setInput('');
        } else if (e.key === 'Tab') {
            e.preventDefault();
            complete();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!history.length) return;
            const next = cursor < 0 ? history.length - 1 : Math.max(0, cursor - 1);
            setCursor(next);
            setInput(history[next]);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (cursor < 0) return;
            const next = cursor + 1;
            if (next >= history.length) { setCursor(-1); setInput(''); } else { setCursor(next); setInput(history[next]); }
        } else if (e.key === 'l' && e.ctrlKey) {
            e.preventDefault();
            setLines([]);
        } else if (e.key === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
            e.preventDefault();
            setLines((prev) => [...prev, { kind: 'in', prompt, text: input + '^C' }]);
            setInput('');
        }
    };

    return (
        <div className="term" onClick={() => { if (!window.getSelection()?.toString()) inputRef.current?.focus(); }}>
            <div className="term-scroll" ref={scrollRef} role="log" aria-live="polite">
                {lines.map((line, i) => <Line key={i} line={line} theme={theme} />)}
                <div className="term-line term-input-row">
                    <span className="term-prompt">{prompt}</span>
                    <input
                        ref={inputRef}
                        className="term-input"
                        value={input}
                        onChange={(e) => { setInput(e.target.value); setCursor(-1); }}
                        onKeyDown={onKeyDown}
                        aria-label="Command"
                        autoCapitalize="off"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                </div>
            </div>
            <div className="term-keys" aria-label="Shortcuts">
                {['help', 'ls', 'neofetch', 'boot'].map((c) => (
                    <button key={c} onClick={(e) => { e.stopPropagation(); setHistory((h) => [...h, c]); run(c); }}>{c}</button>
                ))}
                <button onClick={(e) => { e.stopPropagation(); complete(); inputRef.current?.focus(); }}>Tab</button>
            </div>
        </div>
    );
}

function Line({ line, theme }) {
    if (line.kind === 'in') {
        return <div className="term-line"><span className="term-prompt">{line.prompt}</span> {line.text}</div>;
    }
    if (line.kind === 'ls') {
        return (
            <div className="term-line term-ls">
                {line.items.map((i) => (
                    <span key={i.name} className={`term-${i.type}`}>{i.name}{i.type === 'dir' ? '/' : ''}</span>
                ))}
            </div>
        );
    }
    if (line.kind === 'neofetch') return <Neofetch theme={theme} />;
    return <div className={`term-line term-${line.kind}`}>{line.text}</div>;
}

function Neofetch({ theme }) {
    const info = [
        ['OS', 'Midnight OS 1.0 (web)'],
        ['Host', `${browserName()} on ${platformName()}`],
        ['Kernel', 'React 19 · Next.js 16, static'],
        ['Uptime', since(performance.now())],
        ['Shell', 'msh 1.0'],
        ['Display', `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`],
        ['Theme', theme],
        ['CPU', `${navigator.hardwareConcurrency || '?'} logical cores`],
        ...(navigator.deviceMemory ? [['Memory', `≥ ${navigator.deviceMemory} GB`]] : []),
        ['Files', `${countFiles()} in this browser`],
        ['Guest PC', 'v86 · i686 · KolibriOS on fd0'],
    ];
    return (
        <div className="term-line term-neofetch">
            <pre className="term-moon" aria-hidden="true">{MOON.join('\n')}</pre>
            <div>
                <div><span className="term-accent">guest</span>@<span className="term-accent">midnight</span></div>
                <div className="term-dim">────────────────</div>
                {info.map(([k, v]) => <div key={k}><span className="term-accent">{k}</span>: {v}</div>)}
                <div className="term-swatches" aria-hidden="true">
                    {['#1e293b', '#f87171', '#4ade80', '#fbbf24', '#60a5fa', '#c084fc', '#22d3ee', '#e2e8f0'].map((c) => <span key={c} style={{ background: c }} />)}
                </div>
            </div>
        </div>
    );
}
