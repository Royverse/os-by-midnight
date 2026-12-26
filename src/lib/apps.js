'use client';

import React from 'react';
import { Folder, Globe, FileText, Clock, Calculator, Activity, Settings, ExternalLink, Cpu, SquareTerminal, LayoutGrid } from 'lucide-react';

// Every app on the desktop, in dock order. On a phone the dock keeps only the
// `phoneDock` apps, plus any other app while it is open; the rest are under Apps.
// The components are required when an
// app is first opened, so the desktop itself loads quickly.
export const APPS = [
    { id: 'vm', phoneDock: true, name: 'PC', title: 'PC · x86 emulator', icon: Cpu, color: { light: '#2563eb', dark: '#93c5fd' }, load: () => require('../components/VirtualMachine').default, size: { width: 900, height: 740 } },
    { id: 'terminal', phoneDock: true, name: 'Terminal', icon: SquareTerminal, color: { light: '#0f172a', dark: '#e2e8f0' }, load: () => require('../components/Terminal').default, size: { width: 680, height: 440 } },
    { id: 'finder', phoneDock: true, name: 'Files', icon: Folder, color: { light: '#1e88e5', dark: '#6ab0f3' }, load: () => require('../components/FileManager').default },
    { id: 'notes', phoneDock: true, name: 'Notes', icon: FileText, color: { light: '#d97706', dark: '#f6ad55' }, load: () => require('../components/Notes').default },
    { id: 'browser', phoneDock: true, name: 'Browser', icon: Globe, color: { light: '#00897b', dark: '#4fd1c5' }, load: () => require('../components/Browser').default },
    { id: 'focus', name: 'Focus', icon: Clock, color: { light: '#c53030', dark: '#fc8181' }, load: () => require('../components/Focus').default },
    { id: 'calculator', name: 'Calculator', icon: Calculator, color: { light: '#b7791f', dark: '#f6e05e' }, load: () => require('../components/Calculator').default, size: { width: 340, height: 520 } },
    { id: 'system', name: 'System', icon: Activity, color: { light: '#97266d', dark: '#d53f8c' }, load: () => require('../components/SystemMonitor').default },
    { id: 'quicklinks', name: 'Links', icon: ExternalLink, color: { light: '#4a5568', dark: '#a0a0b0' }, load: () => require('../components/QuickLinks').default },
    { id: 'settings', name: 'Settings', icon: Settings, color: { light: '#4b5563', dark: '#9ca3af' }, load: () => require('../components/Settings').default },
    { id: 'app-launcher', name: 'Apps', icon: LayoutGrid, color: { light: '#4a5568', dark: '#f0f0f0' }, load: () => require('../components/AppLauncher').default, dockOnly: true, phoneDock: true },
];

export const appById = (id) => APPS.find((a) => a.id === id);

// Opens an app (or brings it forward). `props` reach the app's component;
// with `replace`, an app that is already open is given the new props.
export function launch(openWindow, id, props = {}, { replace = false } = {}) {
    const app = appById(id);
    if (!app) return false;
    const Content = app.load();
    openWindow(app.id, <Content {...props} />, app.title || app.name, { size: app.size, replace });
    return true;
}

// Apps talk to each other with window events, e.g. Terminal asking the PC to boot.
export const BOOT_EVENT = 'midnight:boot';
export function requestBoot(image = 'kolibri') {
    window.dispatchEvent(new CustomEvent(BOOT_EVENT, { detail: { image } }));
}

// Opens the PC and boots an image: a PC that is already open gets the request as an event.
export function bootPC({ windows, openWindow }, image = 'kolibri') {
    if (windows.some((w) => w.id === 'vm')) {
        launch(openWindow, 'vm');
        requestBoot(image);
    } else {
        launch(openWindow, 'vm', { autoBoot: image });
    }
}
