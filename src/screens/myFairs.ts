import { myAssignments, myFairs } from '../api/fairs';
import { myParticipations, participationsOf } from '../api/participations';
import { role } from '../api/session';
import { changeText } from '../domain/events';
import { fairState, whenText } from '../domain/fairs';
import { needsPayment, stallBucket, statusChip, waitsForProducer, type Bucket } from '../domain/participations';
import type { Assignment, Fair, Participation } from '../domain/types';
import { html, type Html } from '../lib/html';
import { icon, WHATSAPP_ICON } from '../lib/icons';
import { dots, shekels } from '../lib/text';
import { whatsappLink } from '../lib/whatsapp';
import { inboxRows, onLive, onSpotFreed } from '../live';
import { markStale, refresh, type Screen } from '../nav';
import { actions, badge, chip, empty, fairChip, fairRow } from '../ui/kit';
import { sheetIsOpen } from '../ui/sheet';
import { cancelMine, declineInvite, paySheet } from './apply';

const isHistory = () => location.pathname.startsWith('/my/history');
const head = (now: number, past: number): Html => html`<h1 class="title">הירידים שלי</h1>
  <nav class="seg" aria-label="תצוגה"><a href="/my" aria-current="${String(!isHistory())}">קרובים (${now})</a><a href="/my/history" aria-current="${String(isHistory())}">היסטוריה (${past})</a></nav>`;

/** When a sheet is open or an action is on its way, it waits until that is over. */
function redraw(): void {
  if (sheetIsOpen() || document.querySelector('[aria-busy=true]')) markStale();
  else if (!document.activeElement?.matches('input:not([type=checkbox]), textarea, select')) void refresh();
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
    const t = changeText(c);
    return html`<p class="notice"><span class="strong">${t.title}: ${t.now}</span>${t.before && html` (היה ${t.before})`}</p>`;
  })}`;
}

function stallCard(p: Participation, bucket: Bucket, spot: Assignment | undefined): Html {
  const invited = p.status === 'pending' && p.initiatedBy === 'producer';
  const phone = p.fair.producer.contact?.whatsapp;
  const open = bucket === 'you' || bucket === 'them' || bucket === 'done';
  const talk = html`<a class="btn btn--quiet btn--s" href="/chat/${p.id}">${icon('chat')}שיחה</a>`;
  const whatsapp = phone && html`<a class="btn btn--soft btn--s" href="${whatsappLink(phone, `היי, בקשר ל${p.fair.title}`)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_ICON}וואטסאפ</a>`;
  return html`<article class="card card--pad flex flex-col gap-3 ${invited && open && 'card--call'}">
    <a class="flex flex-col gap-0.5" href="/fair/${p.fairId}"><span class="flex items-start justify-between gap-2"><span class="heading">${p.fair.title}</span>${chip(statusChip(p, 'stall'), p.id)}</span>
      <span class="small muted">${dots(whenText(p.fair), p.fair.city)}</span>${p.typeLabel && html`<span class="small muted">${dots(p.typeLabel, p.price !== null && shekels(p.price))}</span>`}</a>
    ${p.reason && html`<p class="small">סיבה: ${p.reason}</p>`}
    ${open && changeNotice(p)}
    ${spot && open && html`<a class="link" href="/spot/${p.id}">${icon('pin')}מקום ${spot.label} במפה</a>`}
    ${open &&
    html`<div class="flex flex-wrap gap-2">
      ${invited && html`<a class="btn btn--dark btn--s flex-1" href="/fair/${p.fairId}">לפרטים</a><button type="button" class="btn btn--quiet btn--s flex-1" data-do="decline" data-id="${p.id}">לא מתאים לי</button>`}
      ${bucket === 'you' && p.status === 'approved' && needsPayment(p) && html`<button type="button" class="btn btn--main btn--s flex-1" data-do="pay" data-id="${p.id}">לתשלום ${shekels(p.price!)}</button>`}
      ${talk}${whatsapp}</div>
      ${!invited && html`<button type="button" class="link link--danger self-start small" data-do="cancel" data-id="${p.id}">${p.status === 'approved' ? 'ביטול השתתפות' : 'ביטול בקשה'}</button>`}`}
    ${bucket === 'past' && html`<div class="flex gap-2">${talk}${whatsapp}</div>`}
    ${bucket === 'ended' && html`<div class="flex gap-2">${talk}${fairState(p.fair) === 'open' && html`<a class="btn btn--line btn--s" href="/fair/${p.fairId}">להגיש שוב</a>`}</div>`}
  </article>`;
}

async function stallFairs(): Promise<Screen> {
  const [all, spots] = await Promise.all([myParticipations(), myAssignments()]);
  const by = (b: Bucket) =>
    all.filter((p) => stallBucket(p, p.fair) === b).sort((a, z) => (a.fair.startDate ?? '').localeCompare(z.fair.startDate ?? '') * (b === 'past' || b === 'ended' ? -1 : 1));
  const section = (title: string, b: Bucket) => {
    const list = by(b);
    return list.length > 0 && html`<section class="flex flex-col gap-3"><h2 class="over">${title}</h2>${list.map((p) => stallCard(p, b, spots.find((s) => s.participationId === p.id)))}</section>`;
  };
  const now = by('you').length + by('them').length + by('done').length;
  const past = by('past').length + by('ended').length;
  const body = isHistory()
    ? past ? html`${section('ירידים שעברו', 'past')}${section('לא יצא לפועל', 'ended')}` : empty('עוד אין כאן ירידים.')
    : now ? html`${section('מחכה לך', 'you')}${section('מחכה למפיק', 'them')}${section('סגור', 'done')}`
      : empty(past ? 'אין לך כרגע ירידים קרובים.' : 'עוד לא ביקשת להצטרף לאף יריד.', html`<a class="btn btn--main" href="/">לירידים שמחפשים דוכנים</a>`);
  const get = (el: HTMLElement) => all.find((p) => p.id === Number(el.dataset.id))!;
  return {
    title: 'הירידים שלי',
    tab: 'fairs',
    body: html`<div class="flex flex-col gap-5">${head(now, past)}${body}</div>`,
    mount(root) {
      actions(root, { decline: (el) => declineInvite(get(el)), cancel: (el) => cancelMine(get(el)), pay: (el) => paySheet(get(el)) });
      return followLive(spots);
    },
  };
}

/* ---------- producer ---------- */
async function producerFairs(): Promise<Screen> {
  const fairs = await myFairs();
  const all = await participationsOf(fairs.filter((f) => f.status === 'open' || f.status === 'closed').map((f) => f.id));
  const inState = (...states: string[]) => fairs.filter((f) => states.includes(fairState(f)));
  const waiting = (f: Fair) => all.filter((p) => p.fairId === f.id && waitsForProducer(p)).length;
  const section = (title: string, list: Fair[], href: (f: Fair) => string) =>
    list.length > 0 && html`<section class="flex flex-col gap-2"><h2 class="over">${title}</h2>${list.map((f) => fairRow(f, href(f), html`<span class="flex flex-col items-end gap-1">${fairChip(f)}${badge(waiting(f))}</span>`))}</section>`;
  const manage = (f: Fair) => `/manage/${f.id}`;
  const past = inState('ended', 'cancelled').reverse();
  const now = inState('open', 'draft', 'closed');
  return {
    title: 'הירידים שלי',
    tab: 'fairs',
    body: html`<div class="flex flex-col gap-5">${head(now.length, past.length)}
      ${isHistory()
        ? past.length ? section('ירידים שעברו', past, manage) : empty('עוד אין ירידים שהסתיימו.')
        : html`${section('פתוחים להרשמה', inState('open'), manage)}${section('טיוטות', inState('draft'), (f) => `/fair/${f.id}/edit/details`)}${section('הרשמה סגורה', inState('closed'), manage)}
            ${!now.length && empty(past.length ? 'אין לך כרגע ירידים קרובים.' : 'עוד אין לך ירידים.')}<a class="card card--dashed" href="/fair/new">+ יריד חדש</a>`}</div>`,
    mount: () => followLive(),
  };
}

export const myFairsScreen = (): Promise<Screen> => (role() === 'stall' ? stallFairs() : producerFairs());
