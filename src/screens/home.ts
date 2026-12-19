import { myFairs, openFairs } from '../api/fairs';
import { allStalls, participationsOf } from '../api/participations';
import { hasBoth, role, session } from '../api/session';
import { CATEGORIES, categoryArt, isCategory, OTHER_CATEGORY, REGIONS, WEEKDAY_OPTIONS } from '../data/constants';
import { categoryList, fairFeed, NO_FAIR_FILTERS, NO_STALL_FILTERS, nextFair, priceRange, soldOut, stallFeed } from '../domain/fairs';
import { statusOf } from '../domain/participations';
import { sizesText } from '../domain/sizes';
import type { Fair, Participation, Role, Stall } from '../domain/types';
import { dayParts, hoursText } from '../lib/dates';
import { find, html, type Html } from '../lib/html';
import { listed } from '../lib/text';
import type { Screen } from '../nav';
import { actions, avatar, choices, cover, empty, finder, mountFinder, newMark, roleSwitch, status, WORDMARK } from '../ui/kit';
import { holdPictures } from '../ui/pictures';
import { inviteSheet } from './invite';
import { followLive } from './myFairs';

const top = (lines: readonly string[]): Html => html`
  <header class="hero hero--tall"><div class="hero-top">${WORDMARK}${hasBoth() && roleSwitch(role())}</div>
    <h1 class="hero-title">${lines.map((line, i) => html`${i > 0 && html`<br>`}${line}`)}</h1></header>`;

/** Keeps the chosen filters while moving between screens, for as long as the same person is signed in. */
const fairFilters = { ...NO_FAIR_FILTERS };
const stallFilters = { ...NO_STALL_FILTERS };
let chosenBy = '';

/* ---------- stall ---------- */
const isNew = (iso: string | null): boolean => !!iso && iso > session().newSince;
const sample = html`<span class="muted flex-none">דוגמה</span>`;

function fairCard(f: Fair): Html {
  const day = f.startDate ? dayParts(f.startDate, f.endDate) : null;
  const gone = soldOut(f);
  const facts = [[priceRange(f), 'לדוכן'], [sizesText(f), 'גדלים'], [f.visitors?.toLocaleString('en-US'), 'מבקרים']].filter(([value]) => value);
  return html`
    <a class="card card--fair ${gone && 'is-gone'}" href="/fair/${f.id}">
      ${cover(f, day && html`<span class="date-tab">${day.label} <b>${day.value}</b></span>`)}
      <span class="block px-3.5 pt-2.5 pb-2"><span class="flex items-baseline justify-between gap-3"><span class="title-m">${f.title}</span>${gone ? status({ text: 'אזל', tone: 'off' }) : isNew(f.publishedAt) ? newMark : f.isSample && sample}</span>
        <span class="muted">${listed(f.city, hoursText(f.startTime, f.endTime))}</span></span>
      ${facts.length > 0 && html`<span class="fair-facts">${facts.map(([value, label]) => html`<span><b>${value}</b>${label}</span>`)}</span>`}
    </a>`;
}

async function stallHome(): Promise<Screen> {
  const fairs = await openFairs();
  const regions = session().stall!.regions;
  const list = (): Html => {
    const feed = fairFeed(fairs, regions, fairFilters);
    if (!feed.length)
      return Object.values(fairFilters).some(Boolean)
        ? empty('אין ירידים שמתאימים לסינון.', html`<button type="button" class="link" data-do="clear">ניקוי הסינון</button>`, 'no-results')
        : empty('אין כרגע ירידים פתוחים להרשמה.', undefined, 'no-fairs');
    const left = feed.filter((f) => !soldOut(f));
    const near = left.filter((f) => regions.includes(f.region));
    const far = left.filter((f) => !regions.includes(f.region));
    const gone = feed.filter(soldOut);
    const part = (title: string, list: Fair[], after: boolean) => html`${after && list.length > 0 && html`<h2 class="title-s pt-2">${title}</h2>`}${list.map(fairCard)}`;
    return html`<div class="flex flex-col gap-3.5">${near.map(fairCard)}${part('באזורים אחרים', far, near.length > 0)}${part('הדוכנים אזלו', gone, left.length > 0)}</div>`;
  };
  return {
    title: 'ירידים שמחפשים דוכנים',
    tab: 'home',
    body: html`${top(['ירידים', 'שמחפשים', 'דוכנים'])}
      ${finder(fairFilters.query, 'שם יריד או עיר', [
        { name: 'region', label: 'אזור', options: choices(REGIONS), value: fairFilters.region },
        { name: 'weekday', label: 'מתי', options: WEEKDAY_OPTIONS.map((label, i) => ({ value: String(i), label: `יום ${label}` })), value: fairFilters.weekday },
        { name: 'category', label: 'תחום', options: choices(CATEGORIES), value: fairFilters.category },
      ])}
      <div class="pt-5" data-list>${list()}</div>`,
    mount(root) {
      const box = mountFinder(root, fairFilters, () => (find(root, '[data-list]').innerHTML = String(list())));
      actions(root, { clear: () => box.set(NO_FAIR_FILTERS) });
    },
  };
}

/* ---------- producer ---------- */
/** What the stall sells, in its own photos. Without any: the drawing of its category. */
function stallPictures(s: Stall): Html {
  const photos = s.photos.slice(0, 3);
  if (photos.length) return html`<span class="mosaic ${photos.length < 3 && `mosaic--${photos.length === 1 ? 'one' : 'two'}`}">${photos.map((p) => html`<img src="${p}" alt="" loading="lazy">`)}</span>`;
  const category = s.categories.find(isCategory);
  return html`<span class="mosaic mosaic--one"><span class="flex items-center justify-center">${category ? html`<img class="h-full" src="${categoryArt(category)}" alt="" loading="lazy">` : avatar(s, 'avatar--l')}</span></span>`;
}

function stallCard(s: Stall, link: Participation | undefined): Html {
  const linked = link && link.status !== 'declined' && link.status !== 'cancelled';
  return html`
  <article class="card">
    <a href="/stall/${s.id}" class="block" tabindex="-1" aria-hidden="true">${stallPictures(s)}</a>
    <div class="flex items-center gap-3 px-3.5 pt-2.5 pb-3">
      <a href="/stall/${s.id}" class="flex-1 min-w-0"><span class="title-m block">${s.name}</span><span class="muted">${listed(categoryList(s)[0], s.regions[0])}${isNew(s.createdAt) && html` ${newMark}`}</span></a>
      ${s.id === session().stall?.id ? status({ text: 'הדוכן שלך', tone: 'off' })
        : linked ? status(statusOf(link, 'producer'))
        : html`<button type="button" class="btn btn--main px-5" data-do="invite" data-id="${s.id}" aria-label="הזמנה ליריד">הזמנה</button>`}</div>
  </article>`;
}

async function producerHome(): Promise<Screen> {
  const [fairs, stalls] = await Promise.all([myFairs(), allStalls()]);
  const next = nextFair(fairs);
  const link = new Map((next ? await participationsOf([next.id]) : []).map((p) => [p.stallId, p]));
  const list = (): Html => {
    const feed = stallFeed(stalls, next, stallFilters);
    return feed.length
      ? html`<div class="flex flex-col gap-3.5">${feed.map((s) => stallCard(s, link.get(s.id)))}</div>`
      : empty('אין דוכנים שמתאימים לסינון.', html`<button type="button" class="link" data-do="clear">ניקוי הסינון</button>`, 'no-results');
  };
  return {
    title: 'דוכנים ליריד שלך',
    tab: 'home',
    body: html`${top(['דוכנים', 'ליריד', 'שלך'])}
      ${finder(stallFilters.query, 'שם דוכן או מוצר', [
        { name: 'region', label: 'אזור', options: choices(REGIONS), value: stallFilters.region },
        { name: 'category', label: 'תחום', options: choices([...CATEGORIES, OTHER_CATEGORY]), value: stallFilters.category },
      ])}
      <div class="scroll-x pt-[1.125rem]" role="group" aria-label="תחום">${CATEGORIES.map(
        (c) => html`<button type="button" class="strip-item" data-do="category" data-id="${c}" aria-pressed="${String(c === stallFilters.category)}"><img src="${categoryArt(c)}" alt="" loading="lazy">${c}</button>`,
      )}</div>
      <div class="pt-[1.125rem]" data-list>${list()}</div>`,
    mount(root) {
      const box = mountFinder(root, stallFilters, () => {
        root.querySelectorAll<HTMLElement>('.strip-item').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === stallFilters.category)));
        find(root, '[data-list]').innerHTML = String(list());
      });
      actions(root, {
        clear: () => box.set(NO_STALL_FILTERS),
        category: (el) => box.set({ category: stallFilters.category === el.dataset.id ? '' : el.dataset.id! }),
        invite: (el) => inviteSheet(stalls.find((s) => s.id === Number(el.dataset.id))!),
      });
      /* the pictures of a category are asked for when the finger touches it, and those of the first categories already before */
      const holdFirst = (category: string) => holdPictures(stallFeed(stalls, next, { ...stallFilters, category }).slice(0, 1).map((s) => String(stallPictures(s))).join(''));
      find(root, '.scroll-x').addEventListener('pointerdown', (e) => {
        const category = (e.target as Element).closest<HTMLElement>('.strip-item')?.dataset.id;
        if (category) holdFirst(category);
      });
      const calm = setTimeout(() => CATEGORIES.slice(0, 4).forEach(holdFirst), 800);
      const stopLive = followLive();
      return () => (clearTimeout(calm), stopLive());
    },
  };
}

export function homeOf(side: Role): Promise<Screen> {
  const me = session().userId;
  if (chosenBy !== me) {
    Object.assign(fairFilters, NO_FAIR_FILTERS);
    Object.assign(stallFilters, NO_STALL_FILTERS);
    chosenBy = me;
  }
  return side === 'stall' ? stallHome() : producerHome();
}
export const home = (): Promise<Screen> => homeOf(role());
