'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Power, RotateCcw, Maximize2, Keyboard, Save, HardDriveUpload, MousePointer2 } from 'lucide-react';
import { useWindowManager } from '../context/WindowManager';
import { BOOT_EVENT } from '../lib/apps';

// v86 is pinned: "@latest" renamed V86Starter to V86 and its npm package
// stopped shipping the BIOS images, which left this app unable to boot.
const V86_VERSION = '0.5.494';
const V86_BUILD = `https://cdn.jsdelivr.net/npm/v86@${V86_VERSION}/build`;
// SeaBIOS and the VGA BIOS from the v86 repository, pinned to a commit.
const V86_BIOS = 'https://cdn.jsdelivr.net/gh/copy/v86@3d290f2fcdde31e41a70374fc87fc6ba19bc6849/bios';
const BASE_PATH = '/midnight-os';
const FLOPPY_MAX = 2880 * 1024;
const MEMORY_MB = 64;

// The disks this PC comes with. KolibriOS is GPL-2.0; its licence and a
// source link are served next to the image (public/os/kolibrios/).
export const IMAGES = {
    kolibri: {
        name: 'KolibriOS',
        version: '0.7.7.0+8930',
        file: 'kolibri.img',
        size: 1474560,
        drive: 'fd0',
        url: `${BASE_PATH}/os/kolibrios/kolibri.img`,
        licence: `${BASE_PATH}/os/kolibrios/COPYING.TXT`,
        about: `${BASE_PATH}/os/kolibrios/SOURCE.txt`,
        source: 'https://git.kolibrios.org/KolibriOS/kolibrios',
        blurb: 'A graphical operating system written in assembly. Kernel, desktop and about forty programs fit on one 1.44 MB floppy.',
    },
};

const STAGES = [
    { id: 'bios', label: 'BIOS' },
    { id: 'loader', label: 'Loader' },
    { id: 'kernel', label: 'Kernel' },
    { id: 'desktop', label: 'Desktop' },
];

// Ctrl+Alt+Delete as PS/2 scan codes (press, then release)
const CTRL_ALT_DEL = [0x1d, 0x38, 0xe0, 0x53, 0xe0, 0xd3, 0xb8, 0x9d];
const ENTER = [0x1c, 0x9c];

let v86Loading = null;
function loadV86() {
    if (window.V86 || window.V86Starter) return Promise.resolve();
    if (v86Loading) return v86Loading;
    v86Loading = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = `${V86_BUILD}/libv86.js`;
        script.async = true;
        script.dataset.v86 = V86_VERSION;
        script.onload = () => resolve();
        script.onerror = () => { v86Loading = null; script.remove(); reject(new Error('The emulator could not be downloaded.')); };
        document.body.appendChild(script);
    });
    return v86Loading;
}

// .iso boots as a CD; a small .img as a floppy, a larger one as a hard disk.
function diskFor(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.iso')) return { drive: 'cd0', config: { cdrom: { buffer: file } } };
    if (file.size <= FLOPPY_MAX) return { drive: 'fd0', config: { fda: { buffer: file } } };
    return { drive: 'hd0', config: { hda: { buffer: file } } };
}

const mb = (bytes) => `${(bytes / 1048576).toFixed(bytes < 10 * 1048576 ? 2 : 0)} MB`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function VirtualMachine({ autoBoot }) {
    const { activeWindowId } = useWindowManager();
    const isActive = activeWindowId === 'vm';

    const viewportRef = useRef(null);
    const screenRef = useRef(null);
    const textRef = useRef(null);
    const canvasRef = useRef(null);
    const emuRef = useRef(null);
    const runRef = useRef(null); // what is booted, for the timers

    const [phase, setPhase] = useState('off'); // off | loading | booting | running | error
    const [stage, setStage] = useState(null);
    const [message, setMessage] = useState('');
    const [disk, setDisk] = useState(null); // { name, file, size, drive }
    const [stats, setStats] = useState({ mips: 0, uptime: 0 });
    const [scale, setScale] = useState(1);
    const [locked, setLocked] = useState(false);
    const [coarse, setCoarse] = useState(false);

    // Scale whatever the PC is showing (80×25 text or a graphics mode) to fit the window
    const fit = useCallback(() => {
        const viewport = viewportRef.current;
        const canvas = canvasRef.current;
        const text = textRef.current;
        if (!viewport || !canvas || !text) return;
        const graphical = canvas.style.display !== 'none' && canvas.width > 0;
        const w = graphical ? canvas.width : text.offsetWidth;
        const h = graphical ? canvas.height : text.offsetHeight;
        if (!w || !h) return;
        const s = Math.min(viewport.clientWidth / w, viewport.clientHeight / h);
        setScale(Math.max(0.1, Math.min(s, graphical ? 2 : 1.6)));
    }, []);

    useEffect(() => {
        setCoarse(window.matchMedia('(pointer: coarse)').matches);
        // Start fetching the emulator as soon as the window opens
        loadV86().catch(() => {});
    }, []);

    const stop = useCallback(() => {
        const emu = emuRef.current;
        emuRef.current = null;
        runRef.current = null;
        if (!emu) return;
        try {
            emu.stop();
            emu.destroy();
        } catch (e) {
            console.warn('Stopping the emulator:', e);
        }
    }, []);

    const powerOff = useCallback(() => {
        stop();
        if (document.pointerLockElement) document.exitPointerLock();
        setPhase('off');
        setStage(null);
        setDisk(null);
        setStats({ mips: 0, uptime: 0 });
    }, [stop]);

    const boot = useCallback(async (source) => {
        stop();
        const preset = typeof source === 'string' ? IMAGES[source] : null;
        let config;
        let info;
        if (preset) {
            info = { name: preset.name, file: preset.file, size: preset.size, drive: preset.drive, preset: source };
            config = { fda: { url: preset.url, size: preset.size, async: false } };
        } else if (source instanceof File) {
            const d = diskFor(source);
            info = { name: source.name, file: source.name, size: source.size, drive: d.drive };
            config = d.config;
        } else {
            return;
        }

        const run = { info, started: performance.now(), lastCount: 0, lastTime: performance.now(), enterSent: false, stage: 'bios' };
        runRef.current = run;
        setDisk(info);
        setStage('bios');
        setPhase('loading');
        setMessage('Loading the emulator');
        try {
            await loadV86();
        } catch (e) {
            if (runRef.current !== run) return;
            setPhase('error');
            setMessage(e.message);
            return;
        }
        if (runRef.current !== run) return; // powered off or rebooted while loading
        const V86 = window.V86 || window.V86Starter;

        try {
            const emu = new V86({
                wasm_path: `${V86_BUILD}/v86.wasm`,
                memory_size: MEMORY_MB * 1024 * 1024,
                vga_memory_size: 8 * 1024 * 1024,
                screen_container: screenRef.current,
                bios: { url: `${V86_BIOS}/seabios.bin` },
                vga_bios: { url: `${V86_BIOS}/vgabios.bin` },
                ...config,
                autostart: true,
            });
            emuRef.current = emu;

            emu.add_listener('download-progress', (e) => {
                if (runRef.current !== run || !e.total) return;
                const name = (e.file_name || '').split('/').pop();
                setMessage(`Loading ${name} · ${Math.round((e.loaded / e.total) * 100)}%`);
            });
            emu.add_listener('download-error', () => {
                if (runRef.current !== run) return;
                setPhase('error');
                setMessage('A disk or BIOS file could not be downloaded.');
            });
            emu.add_listener('emulator-started', () => {
                if (runRef.current !== run) return;
                run.started = performance.now();
                setPhase('booting');
                setMessage('');
            });
            emu.add_listener('screen-set-size', (args) => {
                if (runRef.current !== run) return;
                const graphical = args && args[2] > 0;
                if (graphical && (run.stage === 'bios' || run.stage === 'loader')) {
                    run.stage = 'kernel';
                    setStage('kernel');
                }
                requestAnimationFrame(fit);
            });
        } catch (err) {
            console.error(err);
            setPhase('error');
            setMessage(err.message);
        }
    }, [stop, fit]);

    useEffect(() => {
        const viewport = viewportRef.current;
        if (!viewport) return;
        const ro = new ResizeObserver(() => fit());
        ro.observe(viewport);
        return () => ro.disconnect();
    }, [fit]);

    // Once a second: speed, uptime, and where a KolibriOS boot has got to
    useEffect(() => {
        if (phase !== 'booting' && phase !== 'running') return;
        let probe = null;
        const timer = setInterval(() => {
            const emu = emuRef.current;
            const run = runRef.current;
            if (!emu || !run) return;
            const now = performance.now();
            const count = emu.get_instruction_counter() >>> 0;
            const delta = (count - run.lastCount + 2 ** 32) % 2 ** 32;
            const mips = run.lastCount ? delta / ((now - run.lastTime) * 1000) : 0;
            run.lastCount = count;
            run.lastTime = now;
            setStats({ mips, uptime: Math.floor((now - run.started) / 1000) });
            fit();

            if (!run.info.preset) {
                if (run.stage === 'bios' && now - run.started > 3000) setPhase('running');
                return;
            }
            const text = textRef.current?.innerText || '';
            if (run.stage === 'bios' && text.includes('KolibriOS')) {
                run.stage = 'loader';
                setStage('loader');
            }
            // KolibriOS's loader waits a few seconds for a choice; take the defaults
            if (run.stage === 'loader' && !run.enterSent && /Press|\[abcde\]/.test(text)) {
                run.enterSent = true;
                setTimeout(() => emuRef.current === emu && emu.keyboard_send_scancodes(ENTER), 700);
            }
            // The kernel log is white on black; the desktop is not
            if (run.stage === 'kernel') {
                const canvas = canvasRef.current;
                try {
                    // Copy one pixel out, so the emulator's own canvas is never read back
                    probe ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
                    const ctx = probe.getContext('2d', { willReadFrequently: true });
                    const sum = (x, y) => {
                        ctx.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
                        const px = ctx.getImageData(0, 0, 1, 1).data;
                        return px[0] + px[1] + px[2];
                    };
                    // The taskbar is drawn, and so is the wallpaper below the log
                    if (sum(6, canvas.height - 6) > 120 && sum(Math.round(canvas.width * 0.4), Math.round(canvas.height * 0.7)) > 30) {
                        run.stage = 'desktop';
                        setStage('desktop');
                        setPhase('running');
                    }
                } catch { /* canvas not ready */ }
                if (now - run.started > 60000) setPhase('running');
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [phase, fit]);

    // Keys and the mouse go to the PC only while its window is in front
    useEffect(() => {
        const emu = emuRef.current;
        if (!emu) return;
        try {
            emu.keyboard_set_status(isActive);
            emu.mouse_set_status(isActive);
        } catch { /* not ready */ }
    }, [isActive, phase]);

    useEffect(() => {
        const onLock = () => setLocked(Boolean(document.pointerLockElement));
        document.addEventListener('pointerlockchange', onLock);
        return () => document.removeEventListener('pointerlockchange', onLock);
    }, []);

    // Boot on open, or when Terminal or the desktop asks
    useEffect(() => {
        if (autoBoot) boot(autoBoot);
        const onBoot = (e) => boot(e.detail?.image || 'kolibri');
        window.addEventListener(BOOT_EVENT, onBoot);
        return () => {
            window.removeEventListener(BOOT_EVENT, onBoot);
            stop();
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const on = phase === 'loading' || phase === 'booting' || phase === 'running';

    const captureMouse = () => {
        const emu = emuRef.current;
        if (!emu || coarse || document.pointerLockElement || phase === 'loading') return;
        emu.lock_mouse?.();
    };

    const reset = () => {
        const emu = emuRef.current;
        const run = runRef.current;
        if (!emu || !run) return;
        emu.restart();
        Object.assign(run, { stage: 'bios', enterSent: false, started: performance.now(), lastCount: 0 });
        setStage('bios');
        setPhase('booting');
    };

    // On a phone, full screen also turns the screen sideways, where the PC's
    // 4:3 desktop is about three times larger than in the upright window
    const fullscreen = () => {
        const el = viewportRef.current;
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
            return;
        }
        el?.requestFullscreen?.()
            .then(() => coarse && screen.orientation?.lock?.('landscape').catch(() => {}))
            .catch(() => {});
    };

    useEffect(() => {
        const onChange = () => {
            if (!document.fullscreenElement) {
                try { screen.orientation?.unlock?.(); } catch { /* not locked */ }
            }
            requestAnimationFrame(fit);
        };
        document.addEventListener('fullscreenchange', onChange);
        window.addEventListener('resize', onChange);
        return () => {
            document.removeEventListener('fullscreenchange', onChange);
            window.removeEventListener('resize', onChange);
        };
    }, [fit]);

    const currentStage = STAGES.findIndex((s) => s.id === stage);

    return (
        <div className="pc">
            <div className="pc-bar">
                <div className="pc-status" aria-live="polite">
                    <span className={`pc-led ${on ? (phase === 'running' ? 'on' : 'busy') : ''} ${phase === 'error' ? 'error' : ''}`} />
                    <span className="pc-status-text">
                        {phase === 'off' && 'Powered off'}
                        {phase === 'error' && 'Stopped'}
                        {phase === 'loading' && message}
                        {phase === 'booting' && `Booting ${disk?.name}`}
                        {phase === 'running' && disk?.name}
                    </span>
                </div>

                {on && disk?.preset && (
                    <ol className="pc-stages" aria-label="Boot progress">
                        {STAGES.map((s, i) => (
                            <li key={s.id} className={i < currentStage ? 'done' : i === currentStage ? 'now' : ''}>{s.label}</li>
                        ))}
                    </ol>
                )}

                <div className="pc-actions">
                    {on && (
                        <>
                            <button className="pc-btn" onClick={() => emuRef.current?.keyboard_send_scancodes(CTRL_ALT_DEL)} title="Send Ctrl+Alt+Delete" aria-label="Send Ctrl+Alt+Delete">
                                <Keyboard size={15} /><span className="pc-btn-label">Ctrl+Alt+Del</span>
                            </button>
                            <button className="pc-btn" onClick={reset} title="Reset" aria-label="Reset the PC"><RotateCcw size={15} /></button>
                            <button className="pc-btn" onClick={fullscreen} title="Full screen" aria-label="Full screen"><Maximize2 size={15} /></button>
                        </>
                    )}
                    {on && (
                        <button className="pc-btn pc-power" onClick={powerOff} title="Power off" aria-label="Power off"><Power size={15} /></button>
                    )}
                </div>
            </div>

            <div
                ref={viewportRef}
                className={`pc-screen ${on ? 'is-on' : ''} ${locked ? 'is-locked' : ''}`}
                onClick={captureMouse}
            >
                <div ref={screenRef} className="pc-crt" style={{ transform: `translate(-50%, -50%) scale(${scale})`, visibility: on ? 'visible' : 'hidden' }}>
                    {/* v86 writes text mode into the first div and graphics into the canvas */}
                    <div ref={textRef} className="pc-text" />
                    <canvas ref={canvasRef} style={{ display: 'none' }} />
                </div>

                {!on && (
                    <Library phase={phase} message={message} onBoot={boot} />
                )}
            </div>

            <div className="pc-foot">
                <span>i686 · {MEMORY_MB} MB</span>
                {disk && on && <span className="pc-foot-disk">{disk.drive}: {disk.file} ({mb(disk.size)})</span>}
                {on && phase !== 'loading' && <span className="pc-num">{stats.mips.toFixed(0)} MIPS</span>}
                {on && phase !== 'loading' && <span className="pc-num">up {clock(stats.uptime)}</span>}
                <span className="pc-hint">
                    {on && !coarse && (locked ? 'Esc releases the mouse' : <><MousePointer2 size={12} aria-hidden="true" /> Click the screen to use the mouse</>)}
                    {on && coarse && 'Drag to move, tap to click'}
                    {!on && <>Emulated by <a href="https://github.com/copy/v86" target="_blank" rel="noreferrer">v86</a> in WebAssembly</>}
                </span>
            </div>
        </div>
    );
}

function Library({ phase, message, onBoot }) {
    const k = IMAGES.kolibri;
    return (
        <div className="pc-library">
            <p className="pc-lead">An x86 PC, emulated in this tab. Choose a disk to start it.</p>
            {phase === 'error' && <p className="pc-error" role="alert">{message}</p>}
            <div className="pc-disks">
                <div className="pc-disk">
                    <div className="pc-disk-head">
                        <Save size={18} aria-hidden="true" />
                        <span className="pc-disk-name">{k.name}</span>
                        <span className="pc-disk-meta">{k.version} · 1.44 MB floppy</span>
                    </div>
                    <p className="pc-disk-blurb">{k.blurb}</p>
                    <button className="pc-boot" onClick={() => onBoot('kolibri')}>
                        <Power size={15} aria-hidden="true" /> Boot KolibriOS
                    </button>
                    <p className="pc-disk-legal">
                        GPL-2.0 · <a href={k.licence} target="_blank" rel="noreferrer">licence</a> · <a href={k.source} target="_blank" rel="noreferrer">source</a> · <a href={k.about} target="_blank" rel="noreferrer">about this image</a>
                    </p>
                </div>
                <label className="pc-disk pc-disk-own">
                    <div className="pc-disk-head">
                        <HardDriveUpload size={18} aria-hidden="true" />
                        <span className="pc-disk-name">Your own image</span>
                    </div>
                    <p className="pc-disk-blurb">An .iso boots as a CD, an .img as a floppy or a hard disk. The file stays on your device.</p>
                    <span className="pc-boot pc-boot-quiet">Choose a file</span>
                    <input
                        type="file"
                        accept=".iso,.img,.bin"
                        className="visually-hidden"
                        onChange={(e) => {
                            const file = e.target.files[0];
                            e.target.value = '';
                            if (file) onBoot(file);
                        }}
                    />
                </label>
            </div>
        </div>
    );
}
