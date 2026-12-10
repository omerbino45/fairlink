import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example)');
}

/** The one Supabase client. The publishable key is public; access is enforced by RLS in supabase/schema.sql. */
export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** Bucket holding stall photos, one folder per user id. */
export const PHOTO_BUCKET = 'stall-photos';

/** Signs the visitor in without email or password (the session stays on this device). Returns the user id. */
export async function ensureSession(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signedIn, error } = await supabase.auth.signInAnonymously();
  if (error || !signedIn.user) throw error ?? new Error('Anonymous sign-in failed');
  return signedIn.user.id;
}
