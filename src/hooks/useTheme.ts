import { useCallback, useEffect, useState } from 'react';

export interface ThemeOption {
  id: string;
  label: string;
  swatch: string;
  mode: 'dark' | 'light';
}

export const THEMES: ThemeOption[] = [
  { id: 'canary', label: 'Canary', swatch: '#ffd23f', mode: 'dark' },
  { id: 'ultraviolet', label: 'Ultraviolet', swatch: '#c09bff', mode: 'dark' },
  { id: 'kelp', label: 'Kelp', swatch: '#7cefa6', mode: 'dark' },
  { id: 'paper', label: 'Paper', swatch: '#1f49d6', mode: 'light' }
];

const KEY = 'gauntlet.theme.v1';

function initialTheme(): string {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved && THEMES.some((theme) => theme.id === saved)) return saved;
  } catch {
    // Ignore storage errors.
  }
  return 'canary';
}

export function useTheme(): [string, (id: string) => void] {
  const [theme, setThemeState] = useState<string>(() => initialTheme());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    const found = THEMES.find((item) => item.id === theme);
    if (meta && found) meta.setAttribute('content', found.mode === 'light' ? '#ece8dd' : '#0b0e13');
    try {
      window.localStorage.setItem(KEY, theme);
    } catch {
      // Ignore storage errors.
    }
  }, [theme]);

  const setTheme = useCallback((id: string) => {
    if (THEMES.some((theme) => theme.id === id)) setThemeState(id);
  }, []);

  return [theme, setTheme];
}
