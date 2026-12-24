'use client';

import React from 'react';
import { useWindowManager } from '../context/WindowManager';
import { useTheme } from '../context/ThemeContext';
import { APPS, launch } from '../lib/apps';

export default function AppLauncher() {
    const { openWindow, closeWindow } = useWindowManager();
    const { theme } = useTheme();

    const handleLaunch = (app) => {
        launch(openWindow, app.id);
        closeWindow('app-launcher');
    };

    return (
        <div style={{
            padding: '24px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
            gap: '24px',
            alignContent: 'start'
        }}>
            {APPS.filter((app) => !app.dockOnly).map(app => {
                const iconColor = theme === 'light' ? app.color.light : app.color.dark;

                return (
                    <button
                        key={app.id}
                        onClick={() => handleLaunch(app)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '8px',
                            cursor: 'pointer',
                            color: 'var(--text-primary)'
                        }}
                    >
                        <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '14px',
                            backgroundColor: 'var(--surface-highlight)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: 'var(--shadow-sm)',
                            transition: 'transform 0.1s',
                            border: '1px solid var(--border)',
                        }}
                            onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
                            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                        >
                            <app.icon size={32} color={iconColor} />
                        </div>
                        <span style={{ fontSize: '0.85rem' }}>{app.name}</span>
                    </button>
                );
            })}
        </div>
    );
}
