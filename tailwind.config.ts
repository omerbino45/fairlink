import type { Config } from 'tailwindcss';

/**
 * One small token set for the whole app: a warm paper ground, near-black ink,
 * teal for navigation and confirmed states, and clay orange for the one main action.
 */
export default {
  // relative: paths are resolved from this file, not from the folder the build runs in
  content: { relative: true, files: ['./index.html', './src/**/*.ts'] },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Heebo', 'system-ui', 'sans-serif'],
        display: ['Rubik', 'Heebo', 'system-ui', 'sans-serif'],
      },
      colors: {
        paper: '#F6F4EF',
        ink: { DEFAULT: '#1A1D1C', soft: '#3F4441', muted: '#5F6562' },
        line: { DEFAULT: '#E6E2D9', strong: '#D3CEC2' },
        primary: { DEFAULT: '#0F766E', dark: '#0B5A54', light: '#E3F1EE' },
        accent: { DEFAULT: '#C2410C', dark: '#9A3412', light: '#FCEBDD' },
        ok: { DEFAULT: '#15803D', light: '#E5F4EA' },
        whatsapp: '#25D366',
      },
      boxShadow: {
        card: '0 1px 2px rgba(26,29,28,.04), 0 2px 8px rgba(26,29,28,.04)',
        lift: '0 2px 4px rgba(26,29,28,.05), 0 12px 28px rgba(26,29,28,.09)',
        pop: '0 24px 64px rgba(26,29,28,.22)',
      },
    },
  },
  plugins: [],
} satisfies Config;
