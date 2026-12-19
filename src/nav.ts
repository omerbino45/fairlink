/** Addresses and moving between screens. app.ts connects `show` to the real thing. */
import type { Html } from './lib/html';

export type Tab = 'home' | 'fairs' | 'chats' | 'me';

export interface Screen {
  title: string;
  body: Html;
  /** Shows the bottom navigation with this tab marked. */
  tab?: Tab;
  /** A fixed bar with the screen's main action. */
  bar?: Html;
  /** As tall as the phone, and it scrolls inside itself. */
  fills?: boolean;
  /** It looks for news by itself, so it is not drawn again after it opened from memory. */
  fresh?: boolean;
  /** Connects events after the screen is on the page. May return a clean-up function. */
  mount?: (root: HTMLElement) => void | (() => void);
}
export type Params = Record<string, string>;
export type ScreenFn = (params: Params) => Promise<Screen>;

/** Thrown by a screen that should not be shown; the app goes to `path` instead. */
export class Redirect extends Error {
  constructor(readonly path: string) {
    super(`Redirect to ${path}`);
  }
}

let show: (keepScroll: boolean, y?: number) => Promise<void> = async () => {};
/** Closes the top sheet or picture viewer, if there is one. */
let closeTop: () => boolean = () => false;
export function connect(draw: typeof show, close: typeof closeTop): void {
  show = draw;
  closeTop = close;
  addEventListener('popstate', (e) => void moved(e.state as Entry | null));
}

/** What is kept with every history entry: its place in the list, the address before it, and how far it was scrolled. */
interface Entry {
  n: number;
  from?: string;
  y?: number;
}
const entry = (): Entry | null => history.state as Entry | null;
/** The place in the history of the screen that is drawn now. */
let at = (typeof history === 'undefined' ? null : entry())?.n ?? 0;

/* ---------- leaving a screen that has something unsaved ---------- */
interface Guard {
  /** Nothing to save: leaving is immediate. */
  idle(): boolean;
  /** Saves, or asks the user. False = stay here. */
  leave(): Promise<boolean>;
}
let guard: Guard | null = null;
let asking = false;
/** Asked before the next move to another screen, until somebody is allowed to leave. */
export const beforeLeave = (g: Guard): void => void (guard = g);
export const forgetGuard = (): void => void (guard = null);

async function mayLeave(): Promise<boolean> {
  if (asking) return false; // one move at a time
  asking = true;
  try {
    if (guard && !(await guard.leave())) return false;
    guard = null;
    return true;
  } finally {
    asking = false;
  }
}

/* ---------- moving ---------- */
export async function go(path: string, replace = false): Promise<void> {
  if (!(await mayLeave())) return;
  const here = entry();
  history.replaceState({ ...here, n: at, y: scrollY }, '');
  if (replace || path === location.pathname) history.replaceState({ n: at, ...(here?.from && { from: here.from }) } satisfies Entry, '', path);
  else history.pushState({ n: (at += 1), from: location.pathname } satisfies Entry, '', path);
  await show(false);
}

/** Back was used to close a panel, so the address is on its way back to the screen that stays. */
let returning: Promise<void> = Promise.resolve();
let returned = (): void => {};
/** Draws the current screen again with fresh data and stays at the same scroll position. */
export async function refresh(): Promise<void> {
  await null; // closing a panel can ask for this a moment before `returning` is set
  await returning; // until then the address is of another screen
  await show(true);
}
/** Draws the current address from the start, for example after signing in or when loading failed. */
export const reload = (): Promise<void> => show(false);

let leaving = 0;
/** Back to where the user came from, or to `fallback` when they landed here from a link. A second tap does nothing. */
export function back(fallback: string): void {
  if (Date.now() - leaving < 3000) return;
  if (at === 0) return void go(fallback, true);
  leaving = Date.now();
  history.back();
}
/** To the screen that is named on the link. When it is also the previous one, this is simply "back". */
export function up(path: string): void {
  if (at > 0 && entry()?.from === path) back(path);
  else void go(path);
}

let undoing = false;
/** The browser's own back and forward. The address has already changed when this runs. */
async function moved(to: Entry | null): Promise<void> {
  if (undoing) {
    undoing = false;
    return returned();
  }
  const by = (to?.n ?? 0) - at;
  const stay = () => {
    leaving = 0;
    if (!by) return;
    undoing = true;
    returning = new Promise((go) => (returned = go));
    setTimeout(returned, 1000); // in case the browser never says that it is back
    history.go(-by);
  };
  if (closeTop()) return stay();
  if (guard && !guard.idle()) {
    stay();
    if (await mayLeave()) history.go(by);
    return;
  }
  guard = null;
  at += by;
  try {
    await show(false, to?.y);
  } finally {
    leaving = 0;
  }
}

/* ---------- old data on the screen ---------- */
let stale = false;
/** Something changed while the user was in the middle of something: draw again as soon as they are done. */
export const markStale = (): void => void (stale = true);
export const drawn = (): void => void (stale = false);
export const catchUp = (): void => void (stale && refresh());
