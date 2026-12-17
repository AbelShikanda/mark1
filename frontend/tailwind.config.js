const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const rgbVar = (name) => `rgb(var(${name}) / <alpha-value>)`;
const scale = (prefix) => Object.fromEntries(SHADES.map((shade) => [shade, rgbVar(`${prefix}-${shade}-rgb`)]));

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        white: rgbVar('--white-rgb'),
        slate: scale('--slate'),
        gray: scale('--slate'),
        neutral: scale('--slate'),
        purple: scale('--accent'),
        indigo: scale('--accent'),
        violet: scale('--accent'),
        accent: {
          DEFAULT: rgbVar('--accent-rgb'),
          strong: rgbVar('--accent-strong-rgb'),
          soft: rgbVar('--accent-soft-rgb'),
          pale: rgbVar('--accent-pale-rgb'),
          2: rgbVar('--accent-2-rgb'),
        },
        surface: {
          0: rgbVar('--surface-0-rgb'),
          1: rgbVar('--surface-1-rgb'),
          2: rgbVar('--surface-2-rgb'),
          3: rgbVar('--surface-3-rgb'),
        },
        ink: {
          strong: rgbVar('--ink-strong-rgb'),
          secondary: rgbVar('--ink-secondary-rgb'),
          muted: rgbVar('--ink-muted-rgb'),
          subtle: rgbVar('--ink-subtle-rgb'),
        },
        line: {
          DEFAULT: rgbVar('--line-rgb'),
          strong: rgbVar('--line-strong-rgb'),
        },
        sidebar: {
          bg: rgbVar('--sidebar-bg-rgb'),
          panel: rgbVar('--sidebar-panel-rgb'),
          hover: rgbVar('--sidebar-hover-rgb'),
          border: rgbVar('--sidebar-border-rgb'),
          text: rgbVar('--sidebar-text-rgb'),
          muted: rgbVar('--sidebar-muted-rgb'),
        },
      },
    },
  },
  plugins: [],
};
