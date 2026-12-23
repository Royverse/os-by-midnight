'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

// v86 is pinned: "@latest" renamed V86Starter to V86 and its npm package
// stopped shipping the BIOS images, which left this app unable to boot.
const V86_VERSION = '0.5.494';
const V86_BUILD = `https://cdn.jsdelivr.net/npm/v86@${V86_VERSION}/build`;
// SeaBIOS and the VGA BIOS from the v86 repository, pinned to a commit.
const V86_BIOS = 'https://cdn.jsdelivr.net/gh/copy/v86@3d290f2fcdde31e41a70374fc87fc6ba19bc6849/bios';
const FLOPPY_MAX = 2880 * 1024;

// .iso boots as a CD; a small .img as a floppy, a larger one as a hard disk.
function diskFor(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.iso')) return { cdrom: { buffer: file } };
    if (file.size <= FLOPPY_MAX) return { fda: { buffer: file } };
    return { hda: { buffer: file } };
}

const VirtualMachine = () => {
    const screenRef = useRef(null);
    const emulatorRef = useRef(null);
    const [isRunning, setIsRunning] = useState(false);
    const [status, setStatus] = useState('Idle');
    const { theme } = useTheme();

    const stopEmulator = () => {
        const emu = emulatorRef.current;
        emulatorRef.current = null;
        if (!emu) return;
        try {
            emu.stop();
            emu.destroy();
        } catch (e) {
            console.error('Error stopping emulator:', e);
        }
    };

    useEffect(() => {
        // Load v86 once per page; reopening the window reuses it.
        if (window.V86 || window.V86Starter) {
            setStatus('Ready to boot');
            return stopEmulator;
        }
        let script = document.querySelector('script[data-v86]');
        if (!script) {
            script = document.createElement('script');
            script.src = `${V86_BUILD}/libv86.js`;
            script.async = true;
            script.dataset.v86 = V86_VERSION;
            document.body.appendChild(script);
        }
        const ready = () => setStatus('Ready to boot');
        const failed = () => setStatus('Error: the v86 engine could not be loaded.');
        script.addEventListener('load', ready);
        script.addEventListener('error', failed);
        // Cleanup reads the ref, not state: a cleanup made on mount would only
        // ever see the first value (null) and leave a booted machine running.
        return () => {
            script.removeEventListener('load', ready);
            script.removeEventListener('error', failed);
            stopEmulator();
        };
    }, []);

    const handleFileSelect = (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;

        const V86 = window.V86 || window.V86Starter;
        if (!V86) {
            setStatus('Error: v86 Engine not loaded yet.');
            return;
        }

        stopEmulator();
        setStatus(`Booting ${file.name}...`);
        setIsRunning(true);

        try {
            const emu = new V86({
                wasm_path: `${V86_BUILD}/v86.wasm`,
                memory_size: 64 * 1024 * 1024,
                vga_memory_size: 8 * 1024 * 1024,
                screen_container: screenRef.current,
                bios: { url: `${V86_BIOS}/seabios.bin` },
                vga_bios: { url: `${V86_BIOS}/vgabios.bin` },
                ...diskFor(file),
                autostart: true,
            });

            emu.add_listener('emulator-ready', () => {
                setStatus(`Running: ${file.name}`);
            });

            emulatorRef.current = emu;
        } catch (err) {
            console.error(err);
            setStatus(`Error: ${err.message}`);
            setIsRunning(false);
        }
    };

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            backgroundColor: '#000',
            color: '#fff',
            fontFamily: 'monospace'
        }}>
            <div style={{
                padding: '8px',
                borderBottom: '1px solid #333',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: theme === 'light' ? '#f0f0f0' : '#1a1a1a',
                color: theme === 'light' ? '#333' : '#f0f0f0'
            }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <label style={{
                        padding: '4px 12px',
                        backgroundColor: '#0070f3',
                        color: 'white',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.9rem'
                    }}>
                        Select ISO / IMG
                        <input type="file" onChange={handleFileSelect} accept=".iso,.img,.bin" style={{ display: 'none' }} />
                    </label>
                    <span style={{ fontSize: '0.9rem' }}>{status}</span>
                </div>
                <div>
                    {/* Controls could go here */}
                </div>
            </div>

            <div
                ref={screenRef}
                style={{
                    flex: 1,
                    position: 'relative',
                    overflow: 'hidden',
                    backgroundColor: '#000'
                }}
            >
                {/* v86 writes text mode into the first div and graphics into the canvas */}
                <div style={{ whiteSpace: 'pre', font: '14px monospace', lineHeight: '14px', color: '#fff' }} />
                <canvas style={{ display: 'none' }} />
                <div style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: 'min(420px, calc(100% - 32px))',
                    textAlign: 'center',
                    color: '#666',
                    display: isRunning ? 'none' : 'block'
                }}>
                    To boot an OS:
                    1. Click "Select ISO / IMG"
                    2. Choose a valid x86 bootable image
                    (e.g., FreeDOS, Alpine Linux, or your custom OS)
                </div>
            </div>
        </div>
    );
};

export default VirtualMachine;
