'use client';

import React, { useState, useEffect } from 'react';
import { useWindowManager } from '../context/WindowManager';
import { useTheme } from '../context/ThemeContext'; // Import useTheme
import { APPS, launch } from '../lib/apps';

export default function Taskbar() {
    const { windows, activeWindowId, openWindow, minimizeWindow, restoreWindow, focusWindow } = useWindowManager();
    const { theme } = useTheme(); // Get theme
    // The page is prerendered at build time, so the clock starts empty and is
    // filled in after mount; a time in the static HTML would never match the
    // visitor's and React would throw a hydration error (#418) on every load.
    const [time, setTime] = useState(null);

    useEffect(() => {
        setTime(new Date());
        const timer = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const handleAppClick = (app) => {
        const isOpen = windows.find(w => w.id === app.id);

        if (isOpen) {
            if (isOpen.minimized) {
                restoreWindow(app.id);
            } else if (activeWindowId === app.id) {
                minimizeWindow(app.id);
            } else {
                focusWindow(app.id);
            }
        } else {
            launch(openWindow, app.id);
        }
    };

    return (
        <nav aria-label="Desktop Taskbar" className="dock" style={{
            backgroundColor: 'var(--surface)', // Use theme surface
            backdropFilter: 'blur(20px)',
            borderRadius: '24px',
            border: '1px solid var(--glass-border)',
            boxShadow: 'var(--shadow-lg)',
        }}>
            {APPS.map((app) => {
                const isOpen = windows.find(w => w.id === app.id);
                const isActive = activeWindowId === app.id;
                const iconColor = theme === 'light' ? app.color.light : app.color.dark;

                return (
                    <button
                        key={app.id}
                        onClick={() => handleAppClick(app)}
                        aria-label={app.name}
                        title={app.name}
                        className={app.phoneDock || isOpen ? 'dock-app' : 'dock-app dock-extra'}
                        style={{
                            position: 'relative',
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '48px',
                            height: '48px',
                            flexShrink: 0,
                        }}
                    >
                        <div style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--surface-highlight)', // Use theme highlight
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
                            border: '1px solid var(--border)', // Add subtle border
                        }}>
                            <app.icon size={24} color={iconColor} />
                        </div>

                        {/* Active Indicator */}
                        {isOpen && (
                            <div style={{
                                position: 'absolute',
                                bottom: '-6px',
                                width: '4px',
                                height: '4px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--text-primary)',
                                opacity: isActive ? 1 : 0.5,
                            }} />
                        )}
                    </button>
                );
            })}

            <div className="dock-clock" style={{ width: '1px', height: '32px', backgroundColor: 'var(--border)', margin: '0 8px' }} />

            {/* Clock - simplified */}
            <div className="dock-clock" style={{
                color: 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums'
            }}>
                {time ? time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
            </div>
        </nav>
    );
}
