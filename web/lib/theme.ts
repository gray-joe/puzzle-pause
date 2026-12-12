export type Theme = 'dark' | 'light';

export const defaultTheme: Theme = 'dark';
export const themeStorageKey = 'puzzle-pause:theme';
export const themeColors = { dark: '#0f172a', light: '#eeefe8' } as const;

// Apply the saved preference before the first render of the page.
export const initializeTheme = `try {
    if (localStorage.getItem(${JSON.stringify(themeStorageKey)}) === 'light') {
        document.documentElement.dataset.theme = 'light';
    }
} catch {}`;
