'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Power, SquareTerminal } from 'lucide-react';
import { useWindowManager } from '../context/WindowManager';
import { launch, bootPC } from '../lib/apps';

export default function Greeting() {
    const wm = useWindowManager();
    const [greeting, setGreeting] = useState('');

    useEffect(() => {
        const updateGreeting = () => {
            const h = new Date().getHours();
            if (h < 5) setGreeting('Good night');
            else if (h < 12) setGreeting('Good morning');
            else if (h < 18) setGreeting('Good afternoon');
            else setGreeting('Good evening');
        };

        updateGreeting();
        const timer = setInterval(updateGreeting, 60000);
        return () => clearInterval(timer);
    }, []);

    return (
        <motion.div
            initial={{ opacity: 0, x: '-50%', y: 20 }}
            animate={{ opacity: 1, x: '-50%', y: 0 }}
            transition={{ duration: 1, ease: 'easeOut' }}
            className="greeting"
        >
            {/* The greeting depends on the visitor's clock, so it is filled in after mount */}
            <h1 className="greeting-title">{greeting || '\u00a0'}{greeting && '.'}</h1>
            <p className="greeting-lead">A desktop in your browser, with a real x86 PC inside it.</p>
            <div className="greeting-actions">
                <button className="greeting-boot" onClick={() => bootPC(wm, 'kolibri')}>
                    <Power size={16} aria-hidden="true" /> Boot KolibriOS
                </button>
                <button className="greeting-term" onClick={() => launch(wm.openWindow, 'terminal')}>
                    <SquareTerminal size={16} aria-hidden="true" /> Open Terminal
                </button>
            </div>
            <p className="greeting-note">A 1.44 MB operating system, booted from a floppy image by an emulator in this tab.</p>
        </motion.div>
    );
}
