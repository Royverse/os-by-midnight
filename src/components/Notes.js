'use client';

import React, { useEffect, useState } from 'react';
import * as fs from '../lib/fs';

// Notes edits a text file in the shared file system, so what you write here
// shows up in Files and in Terminal (cat), and the other way round.
export default function Notes({ path = `${fs.HOME}/Documents/notes.txt` }) {
    fs.useFs();
    const [content, setContent] = useState('');
    const [saved, setSaved] = useState(true);

    useEffect(() => {
        try {
            setContent(fs.readFile(path));
        } catch {
            setContent('');
        }
        setSaved(true);
    }, [path]);

    // Typing saves after a short pause
    useEffect(() => {
        if (saved) return;
        const t = setTimeout(() => {
            try {
                fs.writeFile(path, content);
                setSaved(true);
            } catch (e) {
                console.warn(e.message);
            }
        }, 400);
        return () => clearTimeout(t);
    }, [content, saved, path]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '8px 12px',
                borderBottom: '1px solid var(--border)',
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--surface-highlight)',
                fontFamily: 'var(--font-geist-mono)',
            }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fs.pretty(path)}</span>
                <span>{saved ? 'Saved' : 'Editing…'}</span>
            </div>
            <textarea
                value={content}
                onChange={(e) => { setContent(e.target.value); setSaved(false); }}
                placeholder="Type your ideas here..."
                aria-label={`Contents of ${fs.pretty(path)}`}
                style={{
                    flex: 1,
                    width: '100%',
                    backgroundColor: 'transparent',
                    border: 'none',
                    resize: 'none',
                    color: 'var(--text-primary)',
                    padding: '16px',
                    fontSize: '1rem',
                    fontFamily: 'var(--font-geist-mono)',
                    lineHeight: '1.6',
                    outline: 'none',
                }}
            />
        </div>
    );
}
