import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Absolute asset paths: every screen has its own address (/fair/12), and the files sit at the root
  base: '/',
  test: { environment: 'node', include: ['src/**/*.test.ts'], css: true },
});
