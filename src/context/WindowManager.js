'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';

const WindowContext = createContext();

export const useWindowManager = () => {
    const context = useContext(WindowContext);
    if (!context) {
        throw new Error('useWindowManager must be used within a WindowManagerProvider');
    }
    return context;
};

export const WindowManagerProvider = ({ children }) => {
    const [windows, setWindows] = useState([]);
    const [activeWindowId, setActiveWindowId] = useState(null);
    const zCounter = useRef(1);

    const openWindow = useCallback((appId, component, title, opts = {}) => {
        const z = ++zCounter.current;
        setWindows((prev) => {
            const existing = prev.find((w) => w.id === appId);
            if (existing) {
                // Bring it forward; with `replace` it also takes the new content (Notes opening another file)
                return prev.map(w => w.id === appId
                    ? { ...w, minimized: false, z, ...(opts.replace ? { component, title } : {}) }
                    : w);
            }

            const size = opts.size || { width: 600, height: 450 };
            const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
            const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
            // Large windows open centred; the rest cascade from the top left
            const position = size.width > 700
                ? { x: Math.max(8, (vw - size.width) / 2), y: Math.max(8, (vh - 88 - size.height) / 2) }
                : { x: 100 + (prev.length * 28), y: 80 + (prev.length * 28) };

            return [...prev, {
                id: appId,
                title,
                component,
                minimized: false,
                isMaximized: false,
                z,
                position,
                size,
            }];
        });
        setActiveWindowId(appId);
    }, []);

    const closeWindow = useCallback((id) => {
        setWindows((prev) => prev.filter((w) => w.id !== id));
        setActiveWindowId((current) => (current === id ? null : current));
    }, []);

    const minimizeWindow = useCallback((id) => {
        setWindows((prev) => prev.map((w) =>
            w.id === id ? { ...w, minimized: true } : w
        ));
        setActiveWindowId((current) => (current === id ? null : current));
    }, []);

    const focusWindow = useCallback((id) => {
        const z = ++zCounter.current;
        setActiveWindowId(id);
        setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, z, minimized: false } : w)));
    }, []);

    const restoreWindow = focusWindow;

    const updateWindowPosition = useCallback((id, position) => {
        setWindows((prev) => prev.map(w => w.id === id ? { ...w, position } : w));
    }, []);

    const updateWindowSize = useCallback((id, size) => {
        setWindows((prev) => prev.map(w => w.id === id ? { ...w, size } : w));
    }, []);

    const toggleMaximize = useCallback((id) => {
        setWindows((prev) => prev.map(w => w.id === id ? { ...w, isMaximized: !w.isMaximized } : w));
    }, []);

    const value = {
        windows,
        activeWindowId,
        openWindow,
        closeWindow,
        minimizeWindow,
        restoreWindow,
        focusWindow,
        toggleMaximize,
        updateWindowPosition,
        updateWindowSize
    };

    return (
        <WindowContext.Provider value={value}>
            {children}
        </WindowContext.Provider>
    );
};
