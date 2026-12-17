import { useEffect, useState } from 'react';

export type ThemeId = 'midnight' | 'graphite' | 'ocean' | 'ember' | 'dawn';
export type Theme = ThemeId;
export type ThemeMode = 'dark' | 'light';

export type ThemeDefinition = {
  id: ThemeId;
  label: string;
  mode: ThemeMode;
  description: string;
  preview: {
    bg: string;
    surface: string;
    sidebar: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
    accentSoft: string;
    accent2: string;
  };
};

export const THEMES: ThemeDefinition[] = [
  {
    id: 'midnight',
    label: 'Midnight',
    mode: 'dark',
    description: 'Deep indigo with violet focus',
    preview: {
      bg: '#080B14',
      surface: '#11182A',
      sidebar: '#06080F',
      border: '#2B374E',
      text: '#F8FAFC',
      muted: '#718096',
      accent: '#7C3AED',
      accentSoft: '#A78BFA',
      accent2: '#22D3EE',
    },
  },
  {
    id: 'graphite',
    label: 'Graphite',
    mode: 'dark',
    description: 'Neutral charcoal with cool blue focus',
    preview: {
      bg: '#0D0F13',
      surface: '#1D2129',
      sidebar: '#0B0D11',
      border: '#3B4456',
      text: '#F7F8FA',
      muted: '#7E8898',
      accent: '#3F62F5',
      accentSoft: '#93AAFF',
      accent2: '#2DD4BF',
    },
  },
  {
    id: 'ocean',
    label: 'Ocean',
    mode: 'dark',
    description: 'Deep teal with aqua accents',
    preview: {
      bg: '#040F11',
      surface: '#0B1F23',
      sidebar: '#030C0E',
      border: '#204444',
      text: '#EAF8F6',
      muted: '#5A8481',
      accent: '#0A7371',
      accentSoft: '#5EEAD4',
      accent2: '#38BDF8',
    },
  },
  {
    id: 'ember',
    label: 'Ember',
    mode: 'dark',
    description: 'Warm espresso with amber focus',
    preview: {
      bg: '#110B0C',
      surface: '#221619',
      sidebar: '#0F0A0A',
      border: '#4E362F',
      text: '#FDF6EC',
      muted: '#947564',
      accent: '#C2410C',
      accentSoft: '#FB923C',
      accent2: '#FB7185',
    },
  },
  {
    id: 'dawn',
    label: 'Soft Dawn',
    mode: 'light',
    description: 'Warm, low-glare light with muted violet',
    preview: {
      bg: '#EBE8E0',
      surface: '#F8F5EE',
      sidebar: '#272B33',
      border: '#CEC9C0',
      text: '#23272E',
      muted: '#71747C',
      accent: '#6E58B8',
      accentSoft: '#9D87CE',
      accent2: '#549694',
    },
  },
];

export const THEME_BY_ID: Record<ThemeId, ThemeDefinition> = Object.fromEntries(
  THEMES.map((theme) => [theme.id, theme]),
) as Record<ThemeId, ThemeDefinition>;

export const DEFAULT_THEME: ThemeId = 'midnight';
export const THEME_STORAGE_KEY = 'theme';
const EVENT = 'app-theme-change';

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  dark: 'midnight',
  light: 'dawn',
};

export function normalizeTheme(value: string | null | undefined): ThemeId | null {
  if (!value) return null;
  if (value in THEME_BY_ID) return value as ThemeId;
  return LEGACY_THEME_MAP[value] ?? null;
}

export function getTheme(): ThemeId {
  try {
    const saved = normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // localStorage can be unavailable in hardened browser contexts.
  }
  if (typeof document !== 'undefined') {
    const attr = normalizeTheme(document.documentElement.dataset.theme);
    if (attr) return attr;
  }
  return DEFAULT_THEME;
}

export function applyTheme(theme: ThemeId): void {
  const definition = THEME_BY_ID[theme] ?? THEME_BY_ID[DEFAULT_THEME];
  document.documentElement.dataset.theme = definition.id;
  document.documentElement.classList.toggle('dark', definition.mode === 'dark');
  document.documentElement.style.colorScheme = definition.mode;
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) themeColor.content = definition.preview.bg;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, definition.id);
  } catch {
    // Persisting is best effort; the in-memory state still works.
  }
  window.dispatchEvent(new CustomEvent<ThemeId>(EVENT, { detail: definition.id }));
}

export function setTheme(theme: ThemeId): void {
  applyTheme(theme);
}

export function toggleTheme(current: ThemeId): ThemeId {
  const next: ThemeId = THEME_BY_ID[current]?.mode === 'dark' ? 'dawn' : 'midnight';
  applyTheme(next);
  return next;
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    if (typeof document !== 'undefined') {
      const attr = normalizeTheme(document.documentElement.dataset.theme);
      if (attr) return attr;
    }
    return getTheme();
  });

  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = normalizeTheme((event as CustomEvent<ThemeId>).detail);
      if (detail) setThemeState(detail);
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);

  const definition = THEME_BY_ID[theme] ?? THEME_BY_ID[DEFAULT_THEME];

  return {
    theme,
    definition,
    isDark: definition.mode === 'dark',
    mode: definition.mode,
    setTheme: (next: ThemeId) => {
      applyTheme(next);
      setThemeState(next);
    },
    toggle: () => {
      const next = toggleTheme(theme);
      setThemeState(next);
    },
  };
}
