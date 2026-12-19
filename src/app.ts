/** The frame around every screen: who may enter, which screen an address opens, and the bottom navigation. */
import { inbox } from './api/participations';
import { actAs, hasBoth, isComplete, loadSession, maybeSession, restoreSession, role, session, sessionText, storeSession } from './api/session';
import type { Role } from './domain/types';
import { findAll, html, on, type Html } from './lib/html';
import { icon, type IconName } from './lib/icons';
import { changeCount, forget, fromMemory, writeCount } from './lib/memory';
import { onInbox, onLive, refreshInbox, switchInbox, unreadTotal } from './live';
import { back, connect, drawn, forgetGuard, go, markStale, Redirect, reload, up, type Screen, type ScreenFn, type Tab } from './nav';
import { actions, badge, empty, showError } from './ui/kit';
import { followStates } from './ui/motion';
import { holdShared, holdPictures, keepSeenPictures, showAtOnce } from './ui/pictures';
import { closeSheets, closeTopSheet, inTheMiddle, isTyping } from './ui/sheet';
import { fingerUp, ignoreStrayTaps } from './ui/taps';
import { chat, chats, readChat } from './screens/chat';
import { editProfile } from './screens/editProfile';
import { fairPage, previewPage } from './screens/fairPage';
import { home, homeOf } from './screens/home';
import { login } from './screens/login';
import { manageMap, manageStalls, managePage } from './screens/manage';
import { mapEditor } from './screens/mapEditor';
import { mySpot } from './screens/mySpot';
import { myFairsScreen } from './screens/myFairs';
import { chooseRole, firstProfile } from './screens/onboarding';
import { myProfile, producerProfile, stallProfile } from './screens/profile';
import { request } from './screens/request';
import { settings } from './screens/settings';
import { wizard } from './screens/wizard';

interface Route {
  screen: ScreenFn;
  /** Only for this role. */
  side?: Role;
  /** A form. It starts from what the server has right now, never from memory. */
  edits?: true;
  /** Reads what the screen needs, when asking the screen itself would change something. */
  ahead?: (params: Record<string, string>) => Promise<unknown>;
}
/** Address → screen. */
const ROUTES: (Route & { path: string })[] = [
  { path: '/', screen: home },
  { path: '/my', screen: () => myFairsScreen() },
  { path: '/my/history', screen: () => myFairsScreen() },
  { path: '/spot/:id', screen: mySpot, side: 'stall' },
  { path: '/chats', screen: chats },
  { path: '/chat/:id', screen: chat, ahead: readChat },
  { path: '/profile', screen: myProfile },
  { path: '/profile/edit', screen: editProfile, edits: true },
  { path: '/settings', screen: settings },
  { path: '/stall/:id', screen: stallProfile },
  { path: '/producer/:id', screen: producerProfile },
  { path: '/fair/new', screen: wizard, side: 'producer', edits: true },
  { path: '/fair/:id', screen: fairPage },
  { path: '/fair/:id/preview', screen: previewPage, side: 'producer' },
  { path: '/fair/:id/edit/:step', screen: wizard, side: 'producer', edits: true },
  { path: '/manage/:id', screen: manageStalls, side: 'producer' },
  { path: '/manage/:id/map', screen: manageMap, side: 'producer' },
  { path: '/manage/:id/map/edit', screen: mapEditor, side: 'producer', edits: true },
  { path: '/manage/:id/page', screen: managePage, side: 'producer' },
  { path: '/request/:id', screen: request, side: 'producer' },
];

const fits = { id: /^\d{1,15}$/, step: /^[a-z]+$/ } as Record<string, RegExp>;
function match(path: string): (Route & { params: Record<string, string> }) | null {
  const parts = path.replace(/\/+$/, '').split('/');
  for (const route of ROUTES) {
    const want = route.path.replace(/\/$/, '').split('/');
    if (want.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (want.every((w, i) => (w.startsWith(':') ? ((params[w.slice(1)] = parts[i]!), fits[w.slice(1)]!.test(parts[i]!)) : w === parts[i])))
      return { ...route, params };
  }
  return null;
}

/** The other side of the same person, when the address belongs to it. */
async function takeSide(): Promise<void> {
  const s = maybeSession();
  const side = match(location.pathname)?.side;
  if (!s?.profile || !side || side === role() || !(side === 'stall' ? s.profile.isStall : s.profile.isProducer)) return;
  actAs(side);
  await switchInbox();
}

/** Whether we already know who is signed in. */
let loaded = false;
/** The app opened with what this phone stored, and the server has not said yet who this is. */
let unchecked = false;
/** Finds out who is signed in, and reads the first screen together with the messages. True when it was just done. */
async function start(): Promise<boolean> {
  if (loaded) return false;
  if (restoreSession()) {
    loaded = unchecked = true;
    await takeSide();
    await fromMemory(refreshInbox);
    return false;
  }
  const signedIn = (await loadSession())?.profile;
  loaded = true;
  if (!signedIn) return false;
  await takeSide();
  await Promise.all([refreshInbox().catch(console.error), readAhead(location.pathname)]); // the screens can do without the messages
  return true;
}

/** Asks the server who this is, after the app opened without waiting for it. The side that was open on this phone stays open. */
async function check(): Promise<void> {
  if (!unchecked) return;
  const side = role();
  await loadSession();
  unchecked = false;
  const now = maybeSession()?.profile;
  if (now && side !== role() && (side === 'stall' ? now.isStall : now.isProducer)) actAs(side);
  void refreshInbox().catch(console.error);
}

/** Sign-in, then role, then the required fields, and only then the address the user asked for. */
async function resolve(): Promise<Screen> {
  if (!maybeSession()) return login();
  if (!session().profile) return chooseRole();
  if (!isComplete(role())) return firstProfile();
  const route = match(location.pathname);
  if (!route || (route.side && route.side !== role())) throw new Redirect('/');
  return route.screen(route.params);
}

/* ---------- reading before it is needed ---------- */
const reading = new Map<string, Promise<void>>();
/** Reads what a screen needs without showing it, so it opens at once. When this fails, the screen itself will say so. */
function readAhead(path: string): Promise<void> {
  const route = match(path);
  if (!route || route.edits || !maybeSession()?.profile || !isComplete(role()) || (route.side && route.side !== role())) return Promise.resolve();
  let now = reading.get(path);
  if (!now) {
    now = (route.ahead ? route.ahead(route.params).then(() => {}) : route.screen(route.params).then((screen) => holdPictures(String(screen.body)))).catch(() => {}).finally(() => reading.delete(path));
    reading.set(path, now);
  }
  return now;
}

/** What was already read ahead, until something changes. */
const ready = new Set<string>();
let readyAt = -1;
let quiet: ReturnType<typeof setTimeout> | undefined;
/** Once the screen is calm: the tabs, the first links on the screen, and the other side of the same person. */
function prepare(root: HTMLElement): void {
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    if (!maybeSession()?.profile || !isComplete(role()) || document.hidden || !navigator.onLine) return;
    if (readyAt !== writeCount()) ready.clear();
    readyAt = writeCount();
    holdShared();
    const other: Role = role() === 'stall' ? 'producer' : 'stall';
    const once = (what: string, read: () => Promise<unknown>) => {
      if (ready.has(what)) return;
      ready.add(what);
      read().catch(() => ready.delete(what));
    };
    for (const a of findAll<HTMLAnchorElement>(root, '.tabbar a, .tabs a')) if (a.pathname !== location.pathname) once(`${role()} ${a.pathname}`, () => readAhead(a.pathname));
    for (const [start, most] of [['/chat/', 6], ['/request/', 4], ['/manage/', 2], ['/fair/', 3]] as const)
      for (const path of [...new Set(findAll<HTMLAnchorElement>(root, `a[href^="${start}"]`).map((a) => a.pathname))].slice(0, most)) once(path, () => readAhead(path));
    if (hasBoth() && isComplete(other)) once(`side ${other}`, () => Promise.all([inbox(other), homeOf(other).then((screen) => holdPictures(String(screen.body))), myFairsScreen(other)]));
  }, 400);
}

const TABS: { id: Tab; href: string; label: string; icon: IconName }[] = [
  { id: 'home', href: '/', label: 'בית', icon: 'home' },
  { id: 'fairs', href: '/my', label: 'הירידים שלי', icon: 'calendar' },
  { id: 'chats', href: '/chats', label: 'הודעות', icon: 'chat' },
  { id: 'me', href: '/profile', label: 'פרופיל', icon: 'user' },
];
const tabbar = (active: Tab): Html => html`<nav class="tabbar" aria-label="ניווט ראשי"><div>
  ${TABS.map((t) => html`<a href="${t.href}" ${t.id === active && html`aria-current="page"`}>${icon(t.icon)}<span>${t.label}</span>${t.id === 'chats' && html`<span data-unread>${badge(unreadTotal())}</span>`}</a>`)}
</div></nav>`;

/** What is shown while the server is slow: the place of the next screen, without its words. */
function waitingFor(path: string): Html {
  const tab = TABS.find((t) => t.href === path)?.id;
  return html`<main class="page ${tab && 'page--tabs'}">${(tab === 'home' || tab === 'fairs') && html`<div class="hero ${tab === 'home' && 'hero--tall'}"></div>`}
    <div class="wait" role="status" aria-label="טוען"><i></i><i></i><i></i></div></main>${tab && tabbar(tab)}`;
}

let ticket = 0;
let cleanup: (() => void) | void;

async function draw(root: HTMLElement, keepScroll: boolean, y = 0): Promise<void> {
  const mine = ++ticket;
  const path = location.pathname;
  const before = changeCount();
  if (!keepScroll && TABS.some((t) => t.href === path)) findAll(root, '.tabbar a').forEach((a) => (a.getAttribute('href') === path ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); // answers the finger before anything is loaded
  const slow = setTimeout(
    () => {
      if (mine !== ticket || keepScroll) return;
      if (!loaded) return root.replaceChildren(stageOf(html`<main class="page flex justify-center pt-32"><span class="spinner" role="status" aria-label="טוען"></span></main>`));
      if (screen) return;
      root.replaceChildren(stageOf(waitingFor(path)));
      scrollToY(0);
    },
    loaded ? 250 : 300,
  );
  let screen: Screen | null = null;
  /** Drawn from memory, so the server still has to be asked. */
  let kept = false;
  try {
    const justRead = await start();
    await takeSide();
    if (!keepScroll && !match(path)?.edits) {
      // A conversation opens without its messages too, but when they are on their way it is nicer to wait for them
      if (match(path)?.ahead && reading.has(path)) await Promise.race([reading.get(path), new Promise((go) => setTimeout(go, 250))]);
      screen = await fromMemory(resolve);
      if (!screen && reading.has(path)) {
        await reading.get(path);
        if (mine === ticket) screen = await fromMemory(resolve);
      }
      kept = !!screen && !screen.fresh && !(justRead && changeCount() === before);
    }
    if (mine === ticket) screen ??= await resolve();
  } catch (error) {
    if (mine !== ticket) return;
    if (error instanceof Redirect) return go(error.path, true);
    showError(error);
    if (keepScroll) return;
    screen = {
      title: 'משהו השתבש',
      ...(maybeSession()?.profile && { tab: 'home' as const }),
      body: empty('לא הצלחנו לטעון את המסך.', html`<button type="button" class="btn" data-do="retry">ניסיון נוסף</button>`, 'error'),
      mount: (el) => actions(el, { retry: reload }),
    };
  } finally {
    clearTimeout(slow);
  }
  if (keepScroll) await fingerUp();
  if (mine !== ticket || !screen) return; // the user already moved on
  put(root, screen, keepScroll ? null : y);
  prepare(root);
  if (kept) void drawIfChanged(root, before);
  else if (unchecked) check().catch(showError);
}

/** The screen opened from memory. This asks the server, and draws it again only when something is different. */
async function drawIfChanged(root: HTMLElement, before: number): Promise<void> {
  const mine = ticket;
  try {
    const who = sessionText();
    const [first] = await Promise.all([resolve(), check()]);
    const same = who === sessionText();
    if (mine !== ticket || (same && changeCount() === before)) return;
    const screen = same ? first : ((await fromMemory(resolve)) ?? (await resolve()));
    if (mine !== ticket) return;
    await fingerUp();
    if (mine !== ticket) return;
    if (inTheMiddle() || isTyping()) return markStale();
    put(root, screen, null);
  } catch (error) {
    if (mine !== ticket) return;
    if (error instanceof Redirect) return go(error.path, true);
    showError(error);
  }
}

/** Listeners sit on a fresh element every time, so nothing from the previous screen is left behind. */
function stageOf(content: Html): HTMLElement {
  const stage = document.createElement('div');
  stage.className = 'stage';
  stage.innerHTML = String(content);
  showAtOnce(stage);
  return stage;
}

/** Only when the page is somewhere else. While an iPhone pulls the page down to reload it, `scrollY` is below zero, and scrolling then leaves the page shifted. */
const scrollToY = (y: number): void => void (Math.max(0, scrollY) !== y && scrollTo(0, y));

/** Puts a screen on the page. `y` is where it starts; null = it takes the place of the same screen, and stays where it was. */
function put(root: HTMLElement, screen: Screen, y: number | null): void {
  const stay = y === null;
  const top = y ?? scrollY;
  cleanup?.();
  drawn();
  if (!stay) closeSheets();
  const settleStates = stay ? followStates(root) : null;
  document.title = screen.title === 'FairLink' ? 'FairLink' : `${screen.title} | FairLink`;
  const stage = stageOf(html`
    <main class="page ${screen.fills ? 'page--fills' : screen.bar ? 'page--bar' : screen.tab ? 'page--tabs' : ''}">${screen.body}</main>
    ${screen.bar ? html`<div class="bar"><div>${screen.bar}</div></div>` : screen.tab ? tabbar(screen.tab) : ''}`);
  document.body.dataset.role = maybeSession()?.profile ? role() : 'stall';
  root.replaceChildren(stage);
  cleanup = screen.mount?.(stage);
  scrollToY(top);
  settleStates?.();
}

export async function startApp(root: HTMLElement): Promise<void> {
  history.scrollRestoration = 'manual';
  connect((keepScroll, y) => draw(root, keepScroll, y), closeTopSheet);
  ignoreStrayTaps(root);
  keepSeenPictures();

  on(document.body, 'click', 'a[href]', (el, event) => {
    const a = el as HTMLAnchorElement;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || a.target || a.origin !== location.origin) return;
    event.preventDefault();
    if (a.hasAttribute('data-back')) back(a.pathname);
    else if (a.hasAttribute('data-up')) up(a.pathname);
    else void go(a.pathname);
  });
  // The time between the finger going down and the click is enough to ask for most of the screen
  let press: ReturnType<typeof setTimeout> | undefined;
  const release = () => clearTimeout(press);
  addEventListener('pointerdown', (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    release();
    if (a && a.origin === location.origin && !a.target) press = setTimeout(() => void readAhead(a.pathname), 40); // a finger that only scrolls is cancelled before that
  });
  addEventListener('pointercancel', release);
  document.addEventListener('touchstart', () => {}, { passive: true }); // an iPhone shows :active only on a page that listens to touches
  on(document.body, 'click', '[data-role-to]', (el) => {
    const to = el.dataset.roleTo as Role;
    if (!hasBoth() || to === role()) return;
    findAll(root, '[data-role-to]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    actAs(to);
    void switchInbox().then(() => go('/'));
  });
  onInbox(() => {
    const spot = root.querySelector('[data-unread]');
    if (spot) spot.innerHTML = String(badge(unreadTotal()) ?? '');
  });

  onLive(() => ready.clear());
  const leaving = () => unchecked || storeSession();
  addEventListener('pagehide', leaving);
  document.addEventListener('visibilitychange', () => document.hidden && leaving());

  await reload();
}

/** Starts again from nothing, whenever somebody signs in or out. */
export async function enter(): Promise<void> {
  loaded = unchecked = false;
  forget();
  forgetGuard();
  await reload();
}
