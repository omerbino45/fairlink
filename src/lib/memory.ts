/**
 * What the server already answered while the app is open, so a screen that was read before opens at once.
 * It is then read again, and drawn again only if something is different (see draw() in app.ts).
 * Only take() in supabase.ts writes here. When the app closes it is stored on the phone, so the next visit opens at once too.
 */
const kept = new Map<string, string>(); // as text, so nobody can change it by accident and two answers are easy to compare
const PLACE = 'fairlink-kept';
const DAYS = 7;
let reading = false;
let changes = 0;
let writes = 0;

/** This was never read, so the screen has to wait for the server. */
export class NotKept extends Error {}

/** Grows whenever an answer is different from the one before it. */
export const changeCount = (): number => changes;
/** Grows whenever this phone changes something on the server. */
export const writeCount = (): number => writes;

export function keep(key: string, answer: unknown): void {
  const text = JSON.stringify(answer ?? null);
  const before = kept.get(key);
  if (before === text) return;
  if (before !== undefined) changes += 1;
  kept.set(key, text);
}

/** Something was changed, so nothing that was read before can be trusted. */
export function forget(): void {
  kept.clear();
  localStorage.removeItem(PLACE);
  writes += 1;
}

/** The kept answer. Throws NotKept when there is none, also for anything that is not a read. */
export function recall(key: string | null): unknown {
  const text = key === null ? undefined : kept.get(key);
  if (text === undefined) throw new NotKept();
  return JSON.parse(text);
}

/** True while a screen is being drawn from memory. */
export const fromMemoryNow = (): boolean => reading;

/** Runs `work` with kept answers only, which takes no time. Null when one of them is missing. */
export async function fromMemory<T>(work: () => Promise<T>): Promise<T | null> {
  reading = true;
  const limit = setTimeout(() => (reading = false)); // everything kept is here before the next event, so whatever still runs then is waiting for something else
  try {
    return await work();
  } catch (error) {
    if (error instanceof NotKept) return null;
    throw error;
  } finally {
    clearTimeout(limit);
    reading = false;
  }
}

/** A part that a screen can open without: from memory it is left out when it was never read, and drawn as soon as it is here. */
export const orLater = <T, W>(part: Promise<T>, without: W): Promise<T | W> =>
  reading
    ? part.catch((error) => {
        if (!(error instanceof NotKept)) throw error;
        changes += 1;
        return without;
      })
    : part;

/** Stores everything that was read, together with `who` it belongs to. Signing out, like any other change, removes it. */
export function store(who: unknown): void {
  if (!kept.size) return;
  try {
    localStorage.setItem(PLACE, JSON.stringify({ app: import.meta.url, at: Date.now(), who, kept: [...kept] }));
  } catch {
    localStorage.removeItem(PLACE); // the phone has no room for it
  }
}
/** Takes back what was stored, and says whose it is. Null when there is nothing, when it is old, or when the app was updated since. */
export function restore<T>(): T | null {
  try {
    const was = JSON.parse(localStorage.getItem(PLACE) ?? 'null') as { app: string; at: number; who: T; kept: [string, string][] } | null;
    if (!was || was.app !== import.meta.url || Date.now() - was.at > DAYS * 86_400_000) return null;
    for (const [key, text] of was.kept) kept.set(key, text);
    return was.who;
  } catch {
    return null;
  }
}
