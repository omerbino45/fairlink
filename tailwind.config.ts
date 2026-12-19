import type { Config } from 'tailwindcss';

/**
 * Tailwind is used for layout only (flex, grid, gap, padding, width). Colours, fonts, text sizes, corners and shadows
 * are switched off on purpose: how things look lives in src/theme/, so a new design replaces that folder and nothing else.
 */
export default {
  content: { relative: true, files: ['./index.html', './src/**/*.ts'] },
  theme: { colors: {}, fontFamily: {}, fontSize: {}, fontWeight: {}, borderRadius: {}, boxShadow: {} },
  plugins: [],
} satisfies Config;
