import { defineConfig } from 'vitest/config';

/** Database rules, against the local Supabase only (npm run test:db). */
export default defineConfig({
  test: { environment: 'node', include: ['supabase/tests/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 40_000 },
});
