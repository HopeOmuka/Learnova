import { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type MotionChoice = 'full' | 'reduced';

interface SettingsState {
  theme: ThemeChoice;
  motion: MotionChoice;
  background: boolean;
  technical: boolean;
  resolvedTheme: 'light' | 'dark';
  setTheme: (value: ThemeChoice) => void;
  setMotion: (value: MotionChoice) => void;
  setBackground: (value: boolean) => void;
  setTechnical: (value: boolean) => void;
  reset: () => void;
}

const STORAGE_KEY = 'learnova.settings.v1';
const Ctx = createContext<SettingsState | null>(null);

interface Stored { theme?: ThemeChoice; motion?: MotionChoice; background?: boolean; technical?: boolean }

function readStored(): Stored {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const stored = readStored();
  const [theme, setTheme] = useState<ThemeChoice>(stored.theme ?? 'system');
  const [motion, setMotion] = useState<MotionChoice>(stored.motion ?? 'full');
  const [background, setBackground] = useState<boolean>(stored.background ?? true);
  const [technical, setTechnical] = useState<boolean>(stored.technical ?? false);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener?.('change', handler);
    return () => query.removeEventListener?.('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.motion = motion;
    root.dataset.background = background ? 'on' : 'off';
    root.dataset.technical = technical ? 'on' : 'off';
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme, motion, background, technical }));
    } catch {
      // Private mode: settings simply do not persist.
    }
  }, [resolvedTheme, theme, motion, background, technical]);

  const value = useMemo<SettingsState>(() => ({
    theme, motion, background, technical, resolvedTheme,
    setTheme, setMotion, setBackground, setTechnical,
    reset: () => {
      setTheme('system');
      setMotion('full');
      setBackground(true);
      setTechnical(false);
    },
  }), [theme, motion, background, technical, resolvedTheme]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
