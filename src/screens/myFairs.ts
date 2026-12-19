import { myAssignments, myFairs } from '../api/fairs';
import { myParticipations, participationsOf } from '../api/participations';
import { role } from '../api/session';
import { changeLine, changeText } from '../domain/events';
import { fairState, nextFair } from '../domain/fairs';
import { groupsOf, needsPayment, stallBucket, statusOf, waitsForProducer, type Bucket } from '../domain/participations';
import { stallText } from '../domain/sizes';
import type { Assignment, Fair, Participation } from '../domain/types';
import { daysTo, dayText } from '../lib/dates';
import { html, type Html } from '../lib/html';
import { icon, logo } from '../lib/icons';
import { listed, shekels } from '../lib/text';
import { whatsappLink } from '../lib/whatsapp';
import { inboxRows, onLive, onSpotFreed } from '../live';
import { go, markStale, refresh, type Screen } from '../nav';
import { actions, cover, dayPlace, empty, fairPicture, fairRow, fairStatus, hero, status } from '../ui/kit';
import { inTheMiddle, isTyping } from '../ui/sheet';
import { cancelMine, declineInvite, paySheet } from './apply';
import { look } from './manageView';

const isHistory = () => location.pathname.startsWith('/my/history');

/** When a sheet is open or an action is on its way, it waits until that is over. */
function redraw(): void {
  if (inTheMiddle()) markStale();
  else if (!isTyping()) void refresh();
}
/** Redraws when the other side does something, also when it frees one of the spots that are on the screen. */
export function followLive(spots: readonly Assignment[] = []): () => void {
  const stops = [onLive(redraw), onSpotFreed((fairId, spotId) => spots.some((s) => s.fairId === fairId && s.spotId === spotId) && redraw())];
  return () => stops.forEach((stop) => stop());
}

/* ---------- stall ---------- */
const WEEK = 7 * 86_400_000;

function changeNotice(p: Participation): Html | null {
  const row = inboxRows().find((r) => r.participationId === p.id);
  if (!row?.changes || !row.changedAt || (!row.unread && Date.now() - Date.parse(row.changedAt) > WEEK)) return null;
  return html`${row.changes.map((c) => {
    const { before } = changeText(c);
    return html`<p class="notice small flex flex-wrap justify-between gap-x-3"><span class="strong">${changeLine(c)}</span>${before && html`<span class="muted">במקום ${before}</span>`}</p>`;
  })}`;
}

function stallItem(p: Participation, bucket: Bucket, spot: Assignment | undefined): Html {
  const invited = p.status === 'pending' && p.initiatedBy === 'producer';
  const phone = p.fair.producer.contact?.whatsapp;
  const open = bucket === 'you' || bucket === 'them' || bucket === 'done';
  const asked = p.typeLabel && `${stallText(p.typeLabel)}${p.price ? ` ב-${shekels(p.price)}` : ''}`;
  const line = listed(dayText(p.fair.startDate, p.fair.endDate), asked || p.fair.city);
  const buttons = [
    invited && open && html`<a class="btn btn--main flex-1" href="/fair/${p.fairId}">לפרטים</a><button type="button" class="btn flex-1" data-do="decline" data-id="${p.id}">לא מתאים לי</button>`,
    bucket === 'you' && p.status === 'approved' && needsPayment(p) && html`<button type="button" class="btn btn--main flex-1" data-do="pay" data-id="${p.id}">לתשלום ${shekels(p.price!)}</button>`,
    bucket === 'ended' && fairState(p.fair) === 'open' && html`<a class="btn flex-1" href="/fair/${p.fairId}">להגיש שוב</a>`,
    phone && html`<a class="btn flex-1" href="${whatsappLink(phone, `היי, בקשר ל${p.fair.title}`)}" target="_blank" rel="noopener noreferrer">${logo('whatsapp')}וואטסאפ למפיק</a>`,
  ].filter(Boolean);
  return html`<article class="flex flex-col gap-3 pt-3 pb-2">
    <div class="flex gap-3"><a class="photo w-[5.25rem] h-[4.5rem]" href="/fair/${p.fairId}" tabindex="-1" aria-hidden="true">${fairPicture(p.fair)}</a>
      <div class="flex-1 min-w-0"><h3 class="heading"><a href="/fair/${p.fairId}">${p.fair.title}</a></h3>
        <p class="small muted">${line}${spot && open && html`, <a class="link-in" href="/spot/${p.id}">מקום ${spot.label} במפה</a>`}</p>
        <p class="small">${status(statusOf(p, 'stall'), p.id)}</p></div></div>
    ${p.reason && html`<p class="notice small">הסיבה: ${p.reason}</p>`}
    ${open && changeNotice(p)}
    ${buttons.length > 0 && html`<div class="flex flex-wrap gap-2">${buttons}</div>`}
    <div class="flex items-center justify-between gap-4 -mt-1"><a class="link" href="/chat/${p.id}">שיחה עם המפיק</a>
      ${open && !invited && html`<button type="button" class="link link--danger small" data-do="cancel" data-id="${p.id}">${p.status === 'approved' ? 'ביטול השתתפות' : 'ביטול בקשה'}</button>`}</div>
  </article>`;
}

async function stallFairs(): Promise<Screen> {
  const [all, spots] = await Promise.all([myParticipations(), myAssignments()]);
  const by = (b: Bucket) =>
    all.filter((p) => stallBucket(p, p.fair) === b).sort((a, z) => (a.fair.startDate ?? '').localeCompare(z.fair.startDate ?? '') * (b === 'past' || b === 'ended' ? -1 : 1));
  const section = (title: string, b: Bucket) => {
    const list = by(b);
    return list.length > 0 && html`<section class="group"><h2 class="title-s">${title}</h2><div class="rows">${list.map((p) => stallItem(p, b, spots.find((s) => s.participationId === p.id)))}</div></section>`;
  };
  const now = by('you').length + by('them').length + by('done').length;
  const past = by('past').length + by('ended').length;
  const body = isHistory()
    ? past ? html`${section('ירידים שעברו', 'past')}${section('לא יצא לפועל', 'ended')}` : empty('עוד אין כאן ירידים.', undefined, 'history')
    : now ? html`${section('מחכה לך', 'you')}${section('מחכה למפיק', 'them')}${section('סגור', 'done')}`
      : empty(past ? 'אין לך כרגע ירידים קרובים.' : 'עוד לא ביקשת להצטרף לאף יריד.', html`<a class="btn btn--main" href="/">לירידים שמחפשים דוכנים</a>`, 'no-fairs');
  const get = (el: HTMLElement) => all.find((p) => p.id === Number(el.dataset.id))!;
  return {
    title: 'הירידים שלי',
    tab: 'fairs',
    body: html`${hero({ title: 'הירידים שלי' })}
      <nav class="tabs" aria-label="תצוגה"><a href="/my" aria-current="${String(!isHistory())}">קרובים (${now})</a><a href="/my/history" aria-current="${String(isHistory())}">היסטוריה (${past})</a></nav>${body}`,
    mount(root) {
      actions(root, { decline: (el) => declineInvite(get(el)), cancel: (el) => cancelMine(get(el)), pay: (el) => paySheet(get(el)) });
      return followLive(spots);
    },
  };
}

/* ---------- producer ---------- */
/** "בעוד 20 יום", on the picture of the next fair. */
function countdown(fair: Fair): Html | null {
  const days = fair.startDate ? daysTo(fair.startDate) : null;
  if (days === null) return null;
  return html`<span class="date-tab">${days < 0 ? 'התחיל' : days === 0 ? 'היום' : days === 1 ? 'מחר' : html`בעוד <b>${days}</b> ${days > 10 ? 'יום' : 'ימים'}`}</span>`;
}

async function producerFairs(): Promise<Screen> {
  const fairs = await myFairs();
  const all = await participationsOf(fairs.filter((f) => f.status === 'open' || f.status === 'closed').map((f) => f.id));
  const inState = (...states: string[]) => fairs.filter((f) => states.includes(fairState(f)));
  const manage = (f: Fair) => `/manage/${f.id}`;
  const waiting = (f: Fair) => all.filter((p) => p.fairId === f.id && waitsForProducer(p)).length;
  const unpaid = (f: Fair) => all.filter((p) => p.fairId === f.id && groupsOf(p).includes('unpaid')).length;
  const next = nextFair(fairs);
  const past = inState('ended', 'cancelled').reverse();

  const first = (f: Fair): Html => html`
    <section class="group flex flex-col gap-3"><h2 class="title-s">היריד הבא</h2>
      <a class="flex flex-col" href="${manage(f)}">${cover(f, countdown(f), 'cover--round')}
        <span class="title-l pt-3">${f.title}</span><span class="big muted">${dayPlace(f)}</span><span class="small">${fairStatus(f)}</span></a>
      ${!f.externalUrl && html`<div class="cells cells--soft" style="grid-template-columns:1fr 1fr">${cell(f, '', waiting(f), ['מחכה לך', 'מחכים לך'])}${cell(f, 'unpaid', unpaid(f), ['עוד לא שילם', 'עוד לא שילמו'])}</div>`}</section>`;
  const cell = (f: Fair, group: '' | 'unpaid', n: number, [one, many]: [string, string]) =>
    html`<button type="button" class="go ${!group && n > 0 && 'go--you'}" data-do="look" data-id="${f.id}" data-group="${group}"><b>${n}</b>${n === 1 ? one : many}${icon('chevronLeft', 'icon icon--s')}</button>`;
  const row = (f: Fair, href: string) => {
    const n = waiting(f);
    return fairRow(f, href, n ? html`<span class="status status--you">${n === 1 ? 'אחד מחכה לך' : `${n} מחכים לך`}</span>` : fairState(f) === 'ended' ? null : fairStatus(f));
  };
  const section = (title: string, list: Fair[], href: (f: Fair) => string) =>
    list.length > 0 && html`<section class="group"><h2 class="title-s">${title}</h2><div class="rows">${list.map((f) => row(f, href(f)))}</div></section>`;
  const others = inState('open', 'closed').filter((f) => f !== next);
  return {
    title: 'הירידים שלי',
    tab: 'fairs',
    body: html`${hero({ title: 'הירידים שלי' })}
      ${next && first(next)}${section('עוד ירידים', others, manage)}${section('טיוטות', inState('draft'), (f) => `/fair/${f.id}/edit/details`)}${section('עברו', past, manage)}
      ${!fairs.length && empty('עוד אין לך ירידים.', html`<a class="btn btn--main" href="/fair/new">יריד חדש</a>`, 'no-fairs')}
      ${fairs.length > 0 && html`<a class="fab" href="/fair/new" aria-label="יריד חדש">${icon('plus', 'icon icon--l')}</a>`}`,
    mount(root) {
      actions(root, {
        look(el) {
          look(Number(el.dataset.id), el.dataset.group as '' | 'unpaid');
          return go(`/manage/${el.dataset.id}`);
        },
      });
      return followLive();
    },
  };
}

export const myFairsScreen = (side = role()): Promise<Screen> => (side === 'stall' ? stallFairs() : producerFairs());
