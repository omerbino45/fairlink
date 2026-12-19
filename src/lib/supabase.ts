import { createClient } from '@supabase/supabase-js';
import { forget, fromMemoryNow, keep, recall, writeCount } from './memory';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example)');

/** A save that starts while the page is closing still reaches the server. Browsers allow this for small requests only. */
const send: typeof fetch = (input, init) =>
  fetch(input, document.visibilityState === 'hidden' && typeof init?.body === 'string' && init.body.length < 20_000 ? { ...init, keepalive: true } : init);

/** Database functions that only read. */
const READS = /\/rpc\/(inbox|stall_history|fair_participants)$/;
const PATIENCE = [5000, 8000]; // ms
/** On a weak connection a phone may lose a request and never notice. One that only reads is asked again, the last time without a limit. */
const ask: typeof fetch = async (input, init) => {
  const reads = (init?.method ?? 'GET') === 'GET' || READS.test(String(input));
  if (!reads || init?.signal || typeof input !== 'string') return send(input, init);
  for (const ms of PATIENCE) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try {
      return await send(input, { ...init, signal: stop.signal });
    } catch (error) {
      if (!stop.signal.aborted) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  return send(input, init);
};

/** The one Supabase client. The key is public; what each person may see is enforced in supabase/migrations. */
export const supabase = createClient(url, key, { db: { schema: 'app' }, global: { fetch: ask } });

/** Who the sign-in that is kept on this phone belongs to, without asking anybody. */
export function signedInHere(): string | null {
  try {
    return (JSON.parse(localStorage.getItem(`sb-${new URL(url).hostname.split('.')[0]}-auth-token`) ?? 'null') as { user?: { id: string } } | null)?.user?.id ?? null;
  } catch {
    return null;
  }
}

export const PHOTO_BUCKET = 'stall-photos';

/** An error whose message can be shown to the user as it is. */
export class UserError extends Error {}

/** Our own database functions said no, and their message says why. */
export class Refused extends UserError {}
/** The action no longer fits, because somebody changed something meanwhile. The screen is drawn again when this is shown. */
export class Outdated extends UserError {}

type Query = PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;

/** Changes that leave every list as it was. */
const QUIET = /\/(profiles|rpc\/(touch_visit|mark_read|mark_notices_read|send_message))$/;

/** What a query asks, as a name for its answer. Null when it changes something. supabase-js knows this about a query but does not publish it. */
function nameOf(query: Query): { key: string | null; quiet: boolean } {
  const { method, url, body } = query as { method?: string; url?: URL; body?: unknown };
  if (!url || !method) return { key: null, quiet: false };
  const reads = method === 'GET' || READS.test(url.pathname);
  return { key: reads ? `${url.pathname}${url.search} ${body ? JSON.stringify(body) : ''}` : null, quiet: reads || QUIET.test(url.pathname) };
}
/** Writes down an answer that arrived as part of another one, for example one fair out of the list. */
export const keepAs = (query: Query, answer: unknown): void => keep(nameOf(query).key!, answer);

/** Unwraps a Supabase answer. Messages raised by our own database functions are Hebrew and shown as they are. */
// Rows arrive untyped (the schema has no generated types); fromRow() in src/api gives them their type
export async function take<T = any>(query: Query): Promise<T> {
  const { key, quiet } = nameOf(query);
  if (fromMemoryNow()) return recall(key) as T;
  if (!quiet) forget();
  const then = writeCount();
  const { data, error } = await query;
  if (!quiet) forget(); // whatever was read while the change was on its way may be from before it
  else if (key && !error && then === writeCount()) keep(key, data);
  if (error) {
    if (error.code === 'P0001') throw new Refused(error.message);
    console.error(error);
    throw new UserError(navigator.onLine === false ? 'אין חיבור לאינטרנט.' : 'משהו השתבש. נסו שוב.');
  }
  return data as T;
}

/** Like take(), for actions whose refusal means that the screen is out of date. */
export const act = <T = any>(query: Query): Promise<T> =>
  take<T>(query).catch((error) => {
    throw error instanceof Refused ? new Outdated(error.message) : error;
  });
