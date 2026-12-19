/** Who is signed in, which roles they have, and their own two profiles. */
import type { Producer, Profile, Role, Stall } from '../domain/types';
import { isAuthApiError } from '@supabase/supabase-js';
import { restore, store } from '../lib/memory';
import { signedInHere, supabase, take, UserError } from '../lib/supabase';
import { fromRow, toRow } from './rows';

export interface Session {
  userId: string;
  email: string;
  profile: Profile | null;
  stall: Stall | null;
  producer: Producer | null;
  /** Fairs and stalls added after this moment are marked "חדש". */
  newSince: string;
}

let current: Session | null = null;

/** The signed-in user. Screens run only after sign-in, so a missing session here is a bug. */
export function session(): Session {
  if (!current) throw new Error('No session');
  return current;
}
export const maybeSession = (): Session | null => current;
/** The required part of a profile is there. The phone is saved apart from the rest, so it is checked by itself. */
export const isComplete = (side: Role): boolean => !!(side === 'stall' ? current?.stall : current?.producer)?.contact?.whatsapp;
export const role = (): Role => session().profile?.activeRole ?? 'stall';
export const hasBoth = (): boolean => !!current?.profile?.isStall && !!current.profile.isProducer;

/** The sign-in that is kept on the phone may belong to an account that was deleted, or that the server no longer accepts. */
async function isRefused(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  return isAuthApiError(error) && [401, 403].includes(error.status);
}

export async function loadSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user || user.is_anonymous) return (current = null);
  const rows = await Promise.all([
    take(supabase.from('profiles').select().eq('id', user.id).maybeSingle()),
    take(supabase.from('stalls').select('*, contact:stall_private(whatsapp)').eq('owner_id', user.id).maybeSingle()),
    take(supabase.from('producers').select('*, contact:producer_private(whatsapp)').eq('owner_id', user.id).maybeSingle()),
    take<string | null>(supabase.rpc('touch_visit')), // changes nothing for somebody who has no profile yet
  ]).catch(async (error) => {
    if (await isRefused()) return null;
    throw error;
  });
  if (!rows || (!rows[0] && (await isRefused()))) {
    await signOut();
    return null;
  }
  const [profile, stall, producer, visit] = rows;
  const newSince = visit ?? new Date().toISOString();
  current = { userId: user.id, email: user.email ?? '', profile: fromRow(profile), stall: fromRow(stall), producer: fromRow(producer), newSince };
  return current;
}

/** Everything that was read, and whose it is, for the next time the app opens on this phone. */
export const storeSession = (): void => void (current?.profile && store(current));
/** Opens with what this phone stored, before the server is asked. True when there was something of the person who is signed in. */
export function restoreSession(): boolean {
  const was = restore<Session>();
  if (!was || was.userId !== signedInHere()) return false;
  current = was;
  return true;
}
/** What the screens take from the session, as text that is easy to compare. */
export function sessionText(): string {
  if (!current) return '';
  const { profile, stall, producer, newSince } = current;
  return JSON.stringify([profile?.isStall, profile?.isProducer, profile?.activeRole, stall, producer, newSince]);
}

/** Sends the user to Google and back to the address they asked for, so a shared fair link survives the sign-in. */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw new UserError('ההתחברות עם גוגל לא זמינה כרגע. נסו שוב עוד מעט.');
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
  current = null;
}

export async function saveProfile(roles: Pick<Profile, 'isStall' | 'isProducer' | 'activeRole'>): Promise<void> {
  const s = session();
  const { isStall, isProducer, activeRole } = roles; // only these: the visit times on the row are newer than ours
  s.profile = fromRow(await take(supabase.from('profiles').upsert(toRow({ id: s.userId, isStall, isProducer, activeRole })).select().single()));
}

let saving: Promise<unknown> = Promise.resolve();
/** The other side of the same person, at once. The server only keeps it for the next visit, so nobody waits for it. */
export function actAs(side: Role): void {
  const s = session();
  s.profile = { ...s.profile!, activeRole: side };
  const { isStall, isProducer } = s.profile;
  setTimeout(() => {
    saving = saving.then(() => take(supabase.from('profiles').upsert(toRow({ id: s.userId, isStall, isProducer, activeRole: side })).select())).catch(() => {}); // take() has written down why
  });
}

export type StallDraft = Pick<
  Stall,
  'name' | 'categories' | 'categoryOther' | 'regions' | 'description' | 'instagram' | 'priceMin' | 'priceMax' | 'widthCm' | 'depthCm' | 'logo' | 'photos'
>;

export async function saveStall(draft: Partial<StallDraft>, whatsapp: string): Promise<void> {
  const s = session();
  const row = await (s.stall
    ? take(supabase.from('stalls').update(toRow(draft)).eq('id', s.stall.id).select().single())
    : take(supabase.from('stalls').insert(toRow(draft)).select().single()));
  s.stall = { ...fromRow<Stall>(row), contact: s.stall?.contact ?? null }; // known even if the next line fails, so a retry updates it
  await take(supabase.from('stall_private').upsert({ stall_id: row.id, whatsapp }).select());
  s.stall.contact = { whatsapp };
}

export type ProducerDraft = Pick<Producer, 'name' | 'description' | 'instagram' | 'logo'>;

export async function saveProducer(draft: Partial<ProducerDraft>, whatsapp: string): Promise<void> {
  const s = session();
  const row = await (s.producer
    ? take(supabase.from('producers').update(toRow(draft)).eq('id', s.producer.id).select().single())
    : take(supabase.from('producers').insert(toRow(draft)).select().single()));
  s.producer = { ...fromRow<Producer>(row), contact: s.producer?.contact ?? null };
  await take(supabase.from('producer_private').upsert({ producer_id: row.id, whatsapp }).select());
  s.producer.contact = { whatsapp };
}
