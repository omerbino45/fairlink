/** The frame around every screen: who may enter, which screen an address opens, and the bottom navigation. */
import { hasBoth, isComplete, loadSession, maybeSession, role, saveProfile, session } from './api/session';
import type { Role } from './domain/types';
import { html, on, type Html } from './lib/html';
import { icon, type IconName } from './lib/icons';
import { onInbox, refreshInbox, unreadTotal } from './live';
import { back, connect, drawn, forgetGuard, go, Redirect, reload, up, type Screen, type ScreenFn, type Tab } from './nav';
import { actions, badge, empty, showError } from './ui/kit';
import { followStates } from './ui/motion';
import { closeSheets, closeTopSheet } from './ui/sheet';
import { fingerUp, ignoreStrayTaps } from './ui/taps';
import { chat, chats } from './screens/chat';
import { editProfile } from './screens/editProfile';
import { fairPage, previewPage } from './screens/fairPage';
import { home } from './screens/home';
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

/** Address → screen. `side` limits a screen to one role. */
const ROUTES: { path: string; screen: ScreenFn; side?: Role }[] = [
  { path: '/', screen: home },
  { path: '/my', screen: myFairsScreen },
  { path: '/my/history', screen: myFairsScreen },
  { path: '/spot/:id', screen: mySpot, side: 'stall' },
  { path: '/chats', screen: chats },
  { path: '/chat/:id', screen: chat },
  { path: '/profile', screen: myProfile },
  { path: '/profile/edit', screen: editProfile },
  { path: '/settings', screen: settings },
  { path: '/stall/:id', screen: stallProfile },
  { path: '/producer/:id', screen: producerProfile },
  { path: '/fair/new', screen: wizard, side: 'producer' },
  { path: '/fair/:id', screen: fairPage },
  { path: '/fair/:id/preview', screen: previewPage, side: 'producer' },
  { path: '/fair/:id/edit/:step', screen: wizard, side: 'producer' },
  { path: '/manage/:id', screen: manageStalls, side: 'producer' },
  { path: '/manage/:id/map', screen: manageMap, side: 'producer' },
  { path: '/manage/:id/map/edit', screen: mapEditor, side: 'producer' },
  { path: '/manage/:id/page', screen: managePage, side: 'producer' },
  { path: '/request/:id', screen: request, side: 'producer' },
];

const fits = { id: /^\d{1,15}$/, step: /^[a-z]+$/ } as Record<string, RegExp>;
function match(path: string): { screen: ScreenFn; params: Record<string, string>; side?: Role } | null {
  const parts = path.replace(/\/+$/, '').split('/');
  for (const route of ROUTES) {
    const want = route.path.replace(/\/$/, '').split('/');
    if (want.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (want.every((w, i) => (w.startsWith(':') ? ((params[w.slice(1)] = parts[i]!), fits[w.slice(1)]!.test(parts[i]!)) : w === parts[i])))
      return { screen: route.screen, params, ...(route.side && { side: route.side }) };
  }
  return null;
}

/** Whether we already know who is signed in. */
let loaded = false;

/** Sign-in, then role, then the required fields, and only then the address the user asked for. */
async function resolve(): Promise<Screen> {
  if (!loaded) {
    if ((await loadSession())?.profile) await refreshInbox().catch(console.error); // the screens can do without it
    loaded = true;
  }
  if (!maybeSession()) return login();
  const s = session();
  if (!s.profile) return chooseRole();
  const route = match(location.pathname);
  if (route?.side && route.side !== role()) {
    const has = route.side === 'stall' ? s.profile.isStall : s.profile.isProducer;
    if (!has) throw new Redirect('/');
    await saveProfile({ ...s.profile, activeRole: route.side }); // a link to the other side of the same person
    await refreshInbox();
  }
  if (!isComplete(role())) return firstProfile();
  if (!route) throw new Redirect('/');
  return route.screen(route.params);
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

let ticket = 0;
let cleanup: (() => void) | void;

async function draw(root: HTMLElement, keepScroll: boolean): Promise<void> {
  const mine = ++ticket;
  const slow = setTimeout(() => {
    if (mine === ticket && !keepScroll) root.innerHTML = String(html`<main class="page flex justify-center pt-32"><span class="spinner" role="status" aria-label="טוען"></span></main>`);
  }, 300);
  let screen: Screen;
  try {
    screen = await resolve();
  } catch (error) {
    if (mine !== ticket) return;
    if (error instanceof Redirect) return go(error.path, true);
    showError(error);
    if (keepScroll) return;
    screen = {
      title: 'משהו השתבש',
      ...(maybeSession()?.profile && { tab: 'home' as const }),
      body: empty('לא הצלחנו לטעון את המסך.', html`<button type="button" class="btn btn--line" data-do="retry">ניסיון נוסף</button>`),
      mount: (el) => actions(el, { retry: reload }),
    };
  } finally {
    clearTimeout(slow);
  }
  if (keepScroll) await fingerUp();
  if (mine !== ticket) return; // the user already moved on
  const y = keepScroll ? scrollY : 0;
  cleanup?.();
  drawn();
  if (!keepScroll) closeSheets();
  const settleStates = keepScroll ? followStates(root) : null;
  document.title = screen.title === 'FairLink' ? 'FairLink' : `${screen.title} · FairLink`;
  document.body.dataset.role = maybeSession()?.profile ? role() : 'stall';
  root.innerHTML = String(html`
    <main class="page ${screen.bar ? 'page--bar' : screen.tab ? 'page--tabs' : ''}">${screen.body}</main>
    ${screen.bar ? html`<div class="bar"><div>${screen.bar}</div></div>` : screen.tab ? tabbar(screen.tab) : ''}`);
  // Listeners sit on a fresh element every time, so nothing from the previous screen is left behind
  const stage = document.createElement('div');
  stage.append(...root.childNodes);
  root.append(stage);
  cleanup = screen.mount?.(stage);
  scrollTo(0, y);
  settleStates?.();
}

export async function startApp(root: HTMLElement): Promise<void> {
  history.scrollRestoration = 'manual';
  connect((keepScroll) => draw(root, keepScroll), closeTopSheet);
  ignoreStrayTaps(root);

  on(document.body, 'click', 'a[href]', (el, event) => {
    const a = el as HTMLAnchorElement;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || a.target || a.origin !== location.origin) return;
    event.preventDefault();
    if (a.hasAttribute('data-back')) back(a.pathname);
    else if (a.hasAttribute('data-up')) up(a.pathname);
    else void go(a.pathname);
  });
  on(document.body, 'click', '[data-role-to]', (el) => {
    const to = el.dataset.roleTo as Role;
    if (!hasBoth() || to === role()) return;
    saveProfile({ ...session().profile!, activeRole: to }).then(refreshInbox).then(() => go('/')).catch(showError);
  });
  onInbox(() => {
    const spot = root.querySelector('[data-unread]');
    if (spot) spot.innerHTML = String(badge(unreadTotal()) ?? '');
  });

  await enter();
}

/** Finds out who is signed in and draws the current address. Runs at the start, and whenever somebody signs in or out. */
export async function enter(): Promise<void> {
  loaded = false;
  forgetGuard();
  await reload();
}
