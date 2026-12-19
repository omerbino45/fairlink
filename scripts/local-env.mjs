// Writes .env.local so the app and the tests use the local Supabase (npx supabase start), never the live project.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const status = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
writeFileSync(
  new URL('../.env.local', import.meta.url),
  `# Local Supabase, written by scripts/local-env.mjs
VITE_SUPABASE_URL=${status.API_URL}
VITE_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY ?? status.ANON_KEY}
LOCAL_SERVICE_KEY=${status.SECRET_KEY ?? status.SERVICE_ROLE_KEY}
LOCAL_DB_URL=${status.DB_URL}
`,
);
console.log('.env.local points to', status.API_URL);
