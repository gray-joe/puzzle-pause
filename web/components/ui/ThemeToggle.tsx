'use client';

import { useEffect, useState } from 'react';
import { defaultTheme, themeColors, themeStorageKey, type Theme } from '@/lib/theme';

export default function ThemeToggle() {
    const [theme, setTheme] = useState<Theme>(defaultTheme);

    function applyTheme(nextTheme: Theme) {
        document.documentElement.dataset.theme = nextTheme;
        document
            .querySelector('meta[name="theme-color"]')
            ?.setAttribute('content', themeColors[nextTheme]);
        setTheme(nextTheme);
    }

    useEffect(() => {
        applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : defaultTheme);

        function syncTheme(event: StorageEvent) {
            if (event.key !== themeStorageKey && event.key !== null) return;
            applyTheme(event.newValue === 'light' ? 'light' : defaultTheme);
        }

        window.addEventListener('storage', syncTheme);
        return () => window.removeEventListener('storage', syncTheme);
    }, []);

    function toggleTheme() {
        const nextTheme =
            document.documentElement.dataset.theme === 'light' ? defaultTheme : 'light';
        applyTheme(nextTheme);
        try {
            localStorage.setItem(themeStorageKey, nextTheme);
        } catch {
            // The current page still uses the selected theme if storage is unavailable.
        }
    }

    return (
        <button
            type="button"
            role="switch"
            aria-checked={theme === 'light'}
            className="sage-theme-toggle"
            onClick={toggleTheme}
        >
            <span className="sage-theme-track" aria-hidden="true" />
            Light mode
        </button>
    );
}
