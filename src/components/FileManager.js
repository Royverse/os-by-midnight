'use client';

import React, { useState } from 'react';
import { Folder, FileText, Save, ArrowLeft, Home, Monitor, Download } from 'lucide-react';
import { useWindowManager } from '../context/WindowManager';
import { launch, bootPC } from '../lib/apps';
import * as fs from '../lib/fs';

const PLACES = [
    { label: 'Home', path: fs.HOME, icon: Home },
    { label: 'Desktop', path: `${fs.HOME}/Desktop`, icon: Monitor },
    { label: 'Documents', path: `${fs.HOME}/Documents`, icon: FileText },
    { label: 'Downloads', path: `${fs.HOME}/Downloads`, icon: Download },
    { label: 'Floppy', path: '/media/floppy', icon: Save },
];

export default function FileManager() {
    fs.useFs();
    const wm = useWindowManager();
    const [cwd, setCwd] = useState(fs.HOME);
    const items = fs.list(cwd) || [];

    const open = (item) => {
        if (item.type === 'dir') setCwd(item.path);
        else if (item.type === 'disk') bootPC(wm, item.image);
        else launch(wm.openWindow, 'notes', { path: item.path }, { replace: true });
    };

    const icon = (item) => {
        if (item.type === 'dir') return <Folder size={40} color="#6ab0f3" fill="#6ab0f3" fillOpacity={0.2} />;
        if (item.type === 'disk') return <Save size={40} color="#f6ad55" />;
        return <FileText size={40} color="#a0aec0" />;
    };

    const atRoot = cwd === '/';

    return (
        <div className="files">
            <div className="files-bar">
                <button
                    className="files-up"
                    onClick={() => setCwd(fs.resolve('..', cwd))}
                    disabled={atRoot}
                    aria-label="Up one folder"
                >
                    <ArrowLeft size={18} />
                </button>
                <span className="files-path">{fs.pretty(cwd)}</span>
            </div>
            <div className="files-body">
                <nav className="files-places" aria-label="Places">
                    {PLACES.map(({ label, path, icon: Icon }) => (
                        <button key={path} className={cwd === path ? 'is-here' : ''} onClick={() => setCwd(path)}>
                            <Icon size={15} /> {label}
                        </button>
                    ))}
                </nav>
                <div className="files-grid">
                    {items.map((item) => (
                        <button key={item.name} className="files-item" onClick={() => open(item)} title={item.type === 'disk' ? 'Boot this disk' : `Open ${item.name}`}>
                            {icon(item)}
                            <span>{item.name}</span>
                        </button>
                    ))}
                    {!items.length && <p className="files-empty">This folder is empty. Try <code>touch</code> or <code>echo hi &gt; note.txt</code> in Terminal.</p>}
                </div>
            </div>
        </div>
    );
}
