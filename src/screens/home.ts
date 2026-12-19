import { myFairs, openFairs } from '../api/fairs';
import { allStalls, participationsOf } from '../api/participations';
import { hasBoth, role, session } from '../api/session';
import { CATEGORIES, REGIONS, WEEKDAY_OPTIONS } from '../data/constants';
import { categoryList, fairFeed, NO_FAIR_FILTERS, NO_STALL_FILTERS, nextFair, soldOut, stallFeed, whenText, whenWhere } from '../domain/fairs';
import { asksProducer, groupsOf, statusChip, waitsForProducer } from '../domain/participations';
import type { Fair, Participation, Stall } from '../domain/types';
import { ago } from '../lib/dates';
import { find, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { count, dots } from '../lib/text';
import type { Screen } from '../nav';
import { actions, avatar, chip, choices, cover, empty, newChip, pillSelect, priceLine, roleSwitch, sampleChip } from '../ui/kit';
import { inviteSheet } from './invite';
import { followLive } from './myFairs';

const top = (): Html => html`<header class="flex items-center justify-between gap-3 min-h-[2.75rem]"><span class="brand">FairLink</span>${hasBoth() && roleSwitch(role())}</header>`;

/** Keeps the chosen filters while moving between screens, for as long as the same person is signed in. */
const fairFilters = { ...NO_FAIR_FILTERS };
const stallFilters = { ...NO_STALL_FILTERS };
let chosenBy = '';

const searchBox = (value: string, placeholder: string): Html =>
  html`<label class="field flex items-center gap-2"><span class="muted">${icon('search')}</span><input type="search" name="query" class="bare w-full min-w-0" value="${value}" placeholder="${placeholder}" aria-label="${placeholder}"></label>`;

/** Redraws the list on every change of a filter, without loading anything again. */
function mountFilters<F extends object>(root: HTMLElement, filters: F, draw: () => void): void {
  on(root, 'input', '[name=query]', (el) => (Object.assign(filters, { query: (el as HTMLInputElement).value }), draw()));
  on(root, 'change', '.pill-select', (el) => {
    const select = el as HTMLSelectElement;
    Object.assign(filters, { [select.name]: select.value });
    select.classList.toggle('is-set', !!select.value);
    draw();
  });
}

/* ---------- stall ---------- */
export const isNew = (iso: string | null): boolean => !!iso && iso > session().newSince;

const fairCard = (f: Fair): Html => html`
  <a class="card" href="/fair/${f.id}">
    ${cover(f.cover, html`<span class="absolute top-3 inset-x-3 flex gap-1.5">${isNew(f.publishedAt) && newChip}${soldOut(f) ? chip({ text: 'אזל', tone: '' }) : chip({ text: 'מחפשים דוכנים', tone: 'ok' })}${f.isSample && sampleChip}</span>`)}
    <span class="flex flex-col gap-0.5 p-4"><span class="title-s">${f.title}</span><span class="small muted">${whenWhere(f)}</span>${priceLine(f) && html`<span class="strong">${priceLine(f)}</span>`}</span>
  </a>`;

async function stallHome(): Promise<Screen> {
  const fairs = await openFairs();
  const regions = session().stall!.regions;
  const list = (): Html => {
    const feed = fairFeed(fairs, regions, fairFilters);
    if (!feed.length)
      return Object.values(fairFilters).some(Boolean)
        ? empty('אין ירידים שמתאימים לסינון.', html`<button type="button" class="link" data-do="clear">ניקוי הסינון</button>`)
        : empty('אין כרגע ירידים פתוחים להרשמה. שווה לחזור בעוד כמה ימים.');
    const left = feed.filter((f) => !soldOut(f));
    const near = left.filter((f) => regions.includes(f.region));
    const far = left.filter((f) => !regions.includes(f.region));
    const gone = feed.filter(soldOut);
    const part = (title: string, list: Fair[], after: boolean) => html`${after && list.length > 0 && html`<h2 class="over pt-2">${title}</h2>`}${list.map(fairCard)}`;
    return html`<div class="flex flex-col gap-4">${near.map(fairCard)}${part('באזורים אחרים', far, near.length > 0)}${part('הדוכנים אזלו', gone, left.length > 0)}</div>`;
  };
  return {
    title: 'ירידים שמחפשים דוכנים',
    tab: 'home',
    body: html`<div class="flex flex-col gap-4">${top()}
      <h1 class="title">ירידים שמחפשים דוכנים</h1>
      ${searchBox(fairFilters.query, 'שם יריד או עיר')}
      <div class="scroll-x">
        ${pillSelect('region', 'כל האזורים', choices(REGIONS), fairFilters.region)}
        ${pillSelect('category', 'כל הקטגוריות', choices([...CATEGORIES]), fairFilters.category)}
        ${pillSelect('weekday', 'כל הימים', WEEKDAY_OPTIONS.map((label, i) => ({ value: String(i), label: `יום ${label}` })), fairFilters.weekday)}
      </div>
      <div data-list>${list()}</div></div>`,
    mount(root) {
      const draw = () => (find(root, '[data-list]').innerHTML = String(list()));
      mountFilters(root, fairFilters, draw);
      actions(root, {
        clear() {
          Object.assign(fairFilters, NO_FAIR_FILTERS);
          root.querySelectorAll<HTMLSelectElement>('.pill-select').forEach((s) => ((s.value = ''), s.classList.remove('is-set')));
          find<HTMLInputElement>(root, '[name=query]').value = '';
          draw();
        },
      });
    },
  };
}

/* ---------- producer ---------- */
export const requestRow = (p: Participation, showFair = false): Html => html`
  <a class="card row" href="/request/${p.id}">${avatar(p.stall)}
    <span class="flex flex-col min-w-0 flex-1"><span class="heading">${p.stall.name}</span>
      <span class="small muted">${dots(p.payment === 'reported' ? 'דיווחו ששילמו' : `ביקשו ${p.typeLabel || 'להצטרף'}`, showFair && p.fair.title, ago(p.updatedAt))}</span></span>
    <span class="muted">${icon('chevronLeft')}</span></a>`;

const stallCard = (s: Stall, link: Participation | undefined): Html => html`
  <div class="card flex flex-col">
    <a href="/stall/${s.id}" class="block">
      <span class="photo photo--wide">${s.photos[0] ? html`<img src="${s.photos[0]}" alt="" loading="lazy">` : html`<span class="w-full h-full flex items-center justify-center">${avatar(s, 'avatar--l')}</span>`}
        <span class="absolute top-2 inset-x-2 flex gap-1">${isNew(s.createdAt) && newChip}</span></span>
      <span class="flex flex-col p-3 pb-1"><span class="heading">${s.name}</span><span class="tiny muted">${dots(categoryList(s)[0], s.regions[0])}</span></span></a>
    <span class="p-3 pt-1 mt-auto">${
      s.id === session().stall?.id ? chip({ text: 'הדוכן שלך', tone: '' })
      : link && link.status !== 'declined' && link.status !== 'cancelled' ? chip(statusChip(link, 'producer'))
      : html`<button type="button" class="link" data-do="invite" data-id="${s.id}">הזמנה ליריד</button>`
    }</span></div>`;

async function producerHome(): Promise<Screen> {
  const [fairs, stalls] = await Promise.all([myFairs(), allStalls()]);
  const next = nextFair(fairs);
  const live = fairs.filter((f) => f.status === 'open' || f.status === 'closed');
  const all = await participationsOf(live.map((f) => f.id));
  const waiting = all.filter((p) => waitsForProducer(p));
  const ofNext = all.filter((p) => p.fairId === next?.id);
  const n = (group: string) => ofNext.filter((p) => groupsOf(p).includes(group as never)).length;
  const link = new Map(ofNext.map((p) => [p.stallId, p]));
  const nextWaiting = ofNext.filter((p) => waitsForProducer(p));
  const waitText = nextWaiting.every((p) => asksProducer(p)) ? count(nextWaiting.length, 'בקשה אחת מחכה', 'בקשות מחכות') : count(nextWaiting.length, 'אחד מחכה לך', 'מחכים לך');

  const list = (): Html => {
    const feed = stallFeed(stalls, next, stallFilters);
    return feed.length ? html`<div class="grid grid-cols-2 gap-3">${feed.map((s) => stallCard(s, link.get(s.id)))}</div>` : empty('אין דוכנים שמתאימים לסינון.');
  };
  return {
    title: 'בית',
    tab: 'home',
    body: html`<div class="flex flex-col gap-4">${top()}
      <h1 class="title">שלום, ${session().producer!.name}</h1>
      ${next &&
      html`<a class="card card--hero card--pad flex flex-col gap-1" href="/manage/${next.id}"><span class="small">היריד הבא · ${whenText(next)}</span><span class="title-s">${next.title}</span>
        <span class="flex justify-between items-center gap-2"><span class="small nums">${next.externalUrl ? 'הרשמה בקישור שלך' : `${n('approved')} אושרו · ${n('paid')} שילמו`}</span>
          <span class="strong flex items-center gap-1 nums">${nextWaiting.length ? waitText : 'לניהול'}${icon('chevronLeft', 'icon icon--s')}</span></span></a>`}
      ${waiting.length > 0 && html`<section class="flex flex-col gap-2"><h2 class="heading">מחכים לתשובה שלך</h2>${waiting.slice(0, 5).map((p) => requestRow(p, live.length > 1))}
        ${waiting.length > 5 && html`<a class="link" href="/my">עוד ${waiting.length - 5}</a>`}</section>`}
      <a class="card card--dashed" href="/fair/new">+ יריד חדש</a>
      <section class="flex flex-col gap-3"><h2 class="heading">${next ? 'דוכנים שמתאימים לך' : 'דוכנים חדשים'}</h2>
        ${searchBox(stallFilters.query, 'שם דוכן או מה הוא מוכר')}
        <div class="scroll-x">${pillSelect('region', 'כל האזורים', choices(REGIONS), stallFilters.region)}${pillSelect('category', 'כל הקטגוריות', choices([...CATEGORIES, 'אחר']), stallFilters.category)}</div>
        <div data-list>${list()}</div></section></div>`,
    mount(root) {
      mountFilters(root, stallFilters, () => (find(root, '[data-list]').innerHTML = String(list())));
      actions(root, { invite: (el) => inviteSheet(stalls.find((s) => s.id === Number(el.dataset.id))!) });
      return followLive();
    },
  };
}

export function home(): Promise<Screen> {
  const me = session().userId;
  if (chosenBy !== me) {
    Object.assign(fairFilters, NO_FAIR_FILTERS);
    Object.assign(stallFilters, NO_STALL_FILTERS);
    chosenBy = me;
  }
  return role() === 'stall' ? stallHome() : producerHome();
}
