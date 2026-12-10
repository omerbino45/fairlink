import type { Config } from 'tailwindcss';

/**
 * FairLink tokens: a warm market-day cream ground, warm near-black ink,
 * fair-orange for the one main action, forest green for confirmed states and the
 * active fair, and a sun yellow used only for small highlights.
 */
export default {
  // relative: paths are resolved from this file, not from the folder the build runs in
  content: { relative: true, files: ['./index.html', './src/**/*.ts'] },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Assistant', 'system-ui', 'sans-serif'],
        display: ['"Suez One"', 'Assistant', 'Georgia', 'serif'],
      },
      colors: {
        paper: '#FBF6EE',
        sand: '#F3EADB',
        ink: { DEFAULT: '#1C1917', soft: '#44403C', muted: '#6B635B' },
        line: { DEFAULT: '#EADFCF', strong: '#D6C7B0' },
        accent: { DEFAULT: '#C2410C', dark: '#9A3412', bright: '#EA580C', light: '#FDEBDC' },
        primary: { DEFAULT: '#1F4D3A', dark: '#163829', light: '#E3EFE8' },
        ok: { DEFAULT: '#1F6B45', light: '#E3F2E9' },
        sun: { DEFAULT: '#F2B33D', light: '#FDF1D6' },
        whatsapp: '#25D366',
      },
      boxShadow: {
        card: '0 1px 2px rgba(28,25,23,.05), 0 4px 14px rgba(28,25,23,.05)',
        lift: '0 2px 4px rgba(28,25,23,.06), 0 18px 36px rgba(28,25,23,.12)',
        pop: '0 28px 70px rgba(28,25,23,.28)',
        ticket: '0 18px 44px rgba(22,56,41,.28)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
} satisfies Config;
