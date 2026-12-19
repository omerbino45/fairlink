import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example)');

/** A save that starts while the page is closing still reaches the server. Browsers allow this for small requests only. */
const send: typeof fetch = (input, init) =>
  fetch(input, document.visibilityState === 'hidden' && typeof init?.body === 'string' && init.body.length < 20_000 ? { ...init, keepalive: true } : init);

/** The one Supabase client. The key is public; what each person may see is enforced in supabase/migrations. */
export const supabase = createClient(url, key, { db: { schema: 'app' }, global: { fetch: send } });

export const PHOTO_BUCKET = 'stall-photos';

/** An error whose message can be shown to the user as it is. */
export class UserError extends Error {}

/** Our own database functions said no, and their message says why. */
export class Refused extends UserError {}
/** The action no longer fits, because somebody changed something meanwhile. The screen is drawn again when this is shown. */
export class Outdated extends UserError {}

/** Unwraps a Supabase answer. Messages raised by our own database functions are Hebrew and shown as they are. */
// Rows arrive untyped (the schema has no generated types); fromRow() in src/api gives them their type
export async function take<T = any>(query: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) {
    if (error.code === 'P0001') throw new Refused(error.message);
    console.error(error);
    throw new UserError(navigator.onLine === false ? 'אין חיבור לאינטרנט.' : 'משהו השתבש. נסו שוב.');
  }
  return data as T;
}

/** Like take(), for actions whose refusal means that the screen is out of date. */
export const act = <T = any>(query: Parameters<typeof take>[0]): Promise<T> =>
  take<T>(query).catch((error) => {
    throw error instanceof Refused ? new Outdated(error.message) : error;
  });
