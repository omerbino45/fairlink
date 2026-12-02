import { fileURLToPath } from 'node:url';

export default {
  plugins: {
    // Explicit path so the build works no matter which folder it is started from
    tailwindcss: { config: fileURLToPath(new URL('./tailwind.config.ts', import.meta.url)) },
    autoprefixer: {},
  },
};
