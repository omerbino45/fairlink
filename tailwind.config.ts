import type { Config } from 'tailwindcss';

export default {
  // relative: paths are resolved from this file, not from the folder the build runs in
  content: { relative: true, files: ['./index.html', './src/**/*.ts'] },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Heebo', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          teal: '#0F766E',
          tealDark: '#115E59',
          tealLight: '#CCFBF1',
          coral: '#F97316',
          coralDark: '#EA580C',
          coralLight: '#FFEDD5',
          sand: '#FAF8F5',
          ink: '#1E293B',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
