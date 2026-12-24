'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Folder, Save, SquareTerminal } from 'lucide-react';
import { useWindowManager } from '../context/WindowManager';
import { launch, bootPC } from '../lib/apps';
import * as fs from '../lib/fs';

// The desktop shows ~/Desktop, so a file made in Terminal
// (echo hi > ~/Desktop/hi.txt) appears here at once.
export default function DesktopIcons() {
    fs.useFs();
    const wm = useWindowManager();
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    if (!mounted) return null; // the files live in this browser's storage

    const files = (fs.list(`${fs.HOME}/Desktop`) || []).slice(0, 6);
    const icons = [
        { key: 'floppy', label: 'kolibri.img', icon: Save, color: '#f59e0b', open: () => bootPC(wm, 'kolibri'), hint: 'Boot KolibriOS' },
        { key: 'terminal', label: 'Terminal', icon: SquareTerminal, color: 'var(--text-primary)', open: () => launch(wm.openWindow, 'terminal') },
        ...files.map((f) => ({
            key: f.path,
            label: f.name,
            icon: f.type === 'dir' ? Folder : f.type === 'disk' ? Save : FileText,
            color: f.type === 'dir' ? '#6ab0f3' : 'var(--text-secondary)',
            open: () => (f.type === 'dir'
                ? launch(wm.openWindow, 'finder')
                : f.type === 'disk' ? bootPC(wm, f.image) : launch(wm.openWindow, 'notes', { path: f.path }, { replace: true })),
        })),
    ];

    return (
        <div className="desk-icons" role="list" aria-label="Desktop">
            {icons.map(({ key, label, icon: Icon, color, open, hint }) => (
                <button key={key} role="listitem" className="desk-icon" onClick={open} title={hint || `Open ${label}`}>
                    <span className="desk-icon-tile"><Icon size={26} color={color} /></span>
                    <span className="desk-icon-label">{label}</span>
                </button>
            ))}
        </div>
    );
}
