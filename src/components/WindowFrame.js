'use client';

import React, { useState, useEffect } from 'react';
import { useWindowManager } from '../context/WindowManager';
import { X, Minus, Square } from 'lucide-react';
import { motion } from 'framer-motion';

const DOCK_SPACE = 88; // the dock and the gaps around it
const GAP = 8;

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// The size of the screen, kept current when it is resized, rotated or unfolded
function useViewport() {
    const read = () => ({ width: window.innerWidth, height: window.innerHeight });
    const [viewport, setViewport] = useState(read);
    useEffect(() => {
        const update = () => setViewport(read());
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);
    return viewport;
}

export default function WindowFrame({ window: win }) {
    const { closeWindow, minimizeWindow, focusWindow, toggleMaximize, updateWindowPosition, updateWindowSize, activeWindowId } = useWindowManager();
    const viewport = useViewport();
    const [drag, setDrag] = useState(null);

    const isActive = activeWindowId === win.id;
    const compact = viewport.width < 640 || viewport.height < 500;
    const filled = compact || win.isMaximized;

    // A window always fits above the dock with its title bar on screen, whatever size it was left at
    const room = { width: viewport.width - GAP * 2, height: viewport.height - GAP - DOCK_SPACE };
    const width = filled ? room.width : Math.min(win.size.width, room.width);
    const height = filled ? room.height : Math.min(win.size.height, room.height);
    const x = filled ? GAP : clamp(win.position.x, GAP, viewport.width - GAP - width);
    const y = filled ? GAP : clamp(win.position.y, GAP, viewport.height - DOCK_SPACE - 48);

    const startDrag = (kind) => (e) => {
        if (filled || e.button !== 0 || e.target.closest('.window-controls')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(kind === 'move'
            ? { kind, x: e.clientX - x, y: e.clientY - y }
            : { kind, x: e.clientX - width, y: e.clientY - height });
    };

    const moveDrag = (e) => {
        if (!drag) return;
        const to = { x: e.clientX - drag.x, y: e.clientY - drag.y };
        if (drag.kind === 'move') updateWindowPosition(win.id, to);
        else updateWindowSize(win.id, { width: Math.max(300, to.x), height: Math.max(200, to.y) });
    };

    const dragHandlers = (kind) => ({
        onPointerDown: startDrag(kind),
        onPointerMove: moveDrag,
        onPointerUp: () => setDrag(null),
        onPointerCancel: () => setDrag(null),
    });

    const controls = [
        { label: 'Close', color: '#ff5f57', icon: X, size: 7, onClick: () => closeWindow(win.id) },
        { label: 'Minimise', color: '#febc2e', icon: Minus, size: 7, onClick: () => minimizeWindow(win.id) },
        // On a small screen every window already fills it
        !compact && { label: win.isMaximized ? 'Restore' : 'Maximise', color: '#27c93f', icon: Square, size: 5, onClick: () => toggleMaximize(win.id) },
    ].filter(Boolean);

    return (
        <motion.div
            role="dialog"
            aria-label={win.title}
            onPointerDown={() => focusWindow(win.id)}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            style={{
                position: 'absolute',
                top: y,
                left: x,
                width: width,
                height: height,
                backgroundColor: isActive ? 'var(--surface-active)' : 'var(--surface-inactive)',
                backdropFilter: `blur(${isActive ? 'var(--glass-blur-active)' : 'var(--glass-blur-inactive)'}) saturate(140%)`,
                WebkitBackdropFilter: `blur(${isActive ? 'var(--glass-blur-active)' : 'var(--glass-blur-inactive)'}) saturate(140%)`,
                opacity: isActive ? 'var(--glass-opacity-active)' : 'var(--glass-opacity-inactive)',
                border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: '12px',
                boxShadow: isActive ? 'var(--shadow-active)' : 'var(--shadow-inactive)',
                // Minimised windows stay mounted (hidden), so a running PC keeps running
                display: win.minimized ? 'none' : 'flex',
                flexDirection: 'column',
                zIndex: 10 + win.z,
                overflow: 'hidden',
                transition: 'background-color 0.25s ease, backdrop-filter 0.25s ease, opacity 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease',
            }}
        >
            {/* Title Bar */}
            <div {...dragHandlers('move')} style={{
                padding: '0 0.6rem 0 1.2rem',
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                userSelect: 'none',
                cursor: filled ? 'default' : drag ? 'grabbing' : 'grab',
                touchAction: 'none',
                flexShrink: 0,
                transition: 'opacity 0.2s ease',
                opacity: isActive ? 1 : 0.7
            }}>
                <span style={{ 
                    fontSize: '0.85rem', 
                    fontWeight: 500,
                    color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                    transition: 'color 0.2s ease'
                }}>{win.title}</span>

                <div className="window-controls" style={{ display: 'flex', alignItems: 'center' }}>
                    {controls.map(({ label, color, icon: Icon, size, onClick }) => (
                        <button key={label} className="window-control" aria-label={`${label} ${win.title}`} onClick={onClick}>
                            <span
                                className="window-control-dot"
                                style={{ backgroundColor: isActive ? color : 'rgba(148, 148, 160, 0.45)' }}
                            >
                                <Icon size={size} strokeWidth={4} />
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
                <div style={{ flex: 1, overflow: 'auto' }}>
                    {win.component}
                </div>

                {/* Resize Handle */}
                {!filled && <div
                    {...dragHandlers('resize')}
                    style={{
                        position: 'absolute',
                        bottom: 0,
                        right: 0,
                        width: '24px',
                        height: '24px',
                        cursor: 'nwse-resize',
                        touchAction: 'none',
                        zIndex: 20,
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'flex-end',
                        padding: '2px'
                    }}
                >
                    <div style={{
                        width: '6px',
                        height: '6px',
                        borderRight: '2px solid var(--text-secondary)',
                        borderBottom: '2px solid var(--text-secondary)',
                        opacity: 0.5
                    }} />
                </div>}
            </div>
        </motion.div>
    );
}
