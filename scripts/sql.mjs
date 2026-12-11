// Runs SQL against the Supabase project through the Management API.
//   node scripts/sql.mjs supabase/seed.sql          run a file
//   node scripts/sql.mjs -e "select count(*) from public.fairs"
// Needs SUPABASE_ACCESS_TOKEN and VITE_SUPABASE_URL in .env.local (never commit the token).
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const token = env.SUPABASE_ACCESS_TOKEN;
const ref = new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0];
if (!token) throw new Error('SUPABASE_ACCESS_TOKEN missing in .env.local');

const [flag, arg] = process.argv.slice(2);
const query = flag === '-e' ? arg : readFileSync(flag, 'utf8');
if (!query) throw new Error('Usage: node scripts/sql.mjs <file.sql> | -e "<sql>"');

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query }),
});
const body = await res.text();
if (!res.ok) {
  console.error(`HTTP ${res.status}: ${body}`);
  process.exit(1);
}
console.log(JSON.stringify(JSON.parse(body), null, 1));
