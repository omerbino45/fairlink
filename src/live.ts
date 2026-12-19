/** Unread counts and live updates while the app is open. There are no push notifications or emails. */
import { inbox } from './api/participations';
import { maybeSession, role } from './api/session';
import type { InboxRow } from './domain/types';
import { fromMemory } from './lib/memory';
import { supabase } from './lib/supabase';

let rows: InboxRow[] = [];
let channel: ReturnType<typeof supabase.channel> | null = null;
const listeners = new Set<() => void>();

export const inboxRows = (): readonly InboxRow[] => rows;
export const unreadTotal = (): number => rows.reduce((sum, r) => sum + r.unread, 0);
export const unreadIn = (participationId: number): number => rows.find((r) => r.participationId === participationId)?.unread ?? 0;

/** The newest message of every conversation, as the screens last saw it. */
let seen: string | null = null;
const newest = (): string => rows.map((r) => `${r.participationId} ${r.kind} ${r.createdAt}`).join();

let latest = 0;
let running: Promise<void> = Promise.resolve();
export function refreshInbox(): Promise<void> {
  startLive();
  const mine = ++latest;
  const load = async () => {
    const fresh = maybeSession()?.profile ? await inbox(role()) : [];
    if (mine !== latest) return running; // a later request knows better, and whoever asked for this one waits for it
    rows = fresh;
    seen ??= newest();
    listeners.forEach((f) => f());
  };
  return (running = load());
}

/** The other side of the same person has messages of its own: first what is already known, then what is new. */
export async function switchInbox(): Promise<void> {
  rows = [];
  await fromMemory(refreshInbox);
  refreshInbox().catch(console.error);
}

/** Called after every refresh of the inbox. Returns how to stop listening. */
export function onInbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const changeListeners = new Set<() => void>();
/** Called when something may have changed in the user's conversations, by either side. */
export function onLive(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

const freedListeners = new Set<(fairId: number, spotId: string) => void>();
/** Called when a spot on any map is freed. The reading rules cannot check a row that is gone, so everybody hears its key, and nothing else. */
export function onSpotFreed(listener: (fairId: number, spotId: string) => void): () => void {
  freedListeners.add(listener);
  return () => freedListeners.delete(listener);
}

function startLive(): void {
  if (channel || !maybeSession()?.profile) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(tell, 150);
  };
  channel = supabase
    .channel('conversations')
    .on('postgres_changes', { event: 'INSERT', schema: 'app', table: 'messages' }, changed)
    .on('postgres_changes', { event: 'INSERT', schema: 'app', table: 'notices' }, changed)
    .on('postgres_changes', { event: 'INSERT', schema: 'app', table: 'map_assignments' }, changed) // a spot on the map has no message
    .on('postgres_changes', { event: 'DELETE', schema: 'app', table: 'map_assignments' }, ({ old }) => freedListeners.forEach((f) => f(Number(old.fair_id), String(old.spot_id))))
    // The line is open, for the first time or again after it was lost. Nobody tells us what was sent until now, so we look.
    .on('system', {}, (said: { extension?: string; status?: string }) => {
      if (said.extension === 'postgres_changes' && said.status === 'ok') void refreshInbox().then(() => newest() !== seen && tellScreens(), () => {});
    })
    .subscribe();
}

/** When it fails, the screen stays as it is until the next news. take() has already logged why. */
const tell = (): void => void refreshInbox().then(tellScreens, () => {});
function tellScreens(): void {
  seen = newest();
  changeListeners.forEach((f) => f());
}

// Phones close the connection in the background; catch up when the app is back in front
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && maybeSession()?.profile) tell();
  });

export function stopLive(): void {
  if (channel) void supabase.removeChannel(channel);
  channel = null;
  latest += 1; // an answer that is still on its way belongs to whoever left
  running = Promise.resolve();
  rows = [];
  seen = null;
}
