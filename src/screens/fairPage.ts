import { getFair, getMap, participants } from '../api/fairs';
import { myParticipationIn } from '../api/participations';
import { actAs, role, session } from '../api/session';
import { fairState, soldOut } from '../domain/fairs';
import { needsPayment, stallBucket, statusOf } from '../domain/participations';
import type { Fair, Participation } from '../domain/types';
import { dayParts, hoursText } from '../lib/dates';
import { html, on, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { shekels } from '../lib/text';
import { orLater } from '../lib/memory';
import { switchInbox } from '../live';
import { followLive } from './myFairs';
import { Redirect, refresh, type Params, type Screen } from '../nav';
import { fairBlocks } from '../ui/blocks';
import { openGallery } from '../ui/gallery';
import { actions, backSquare, cover, share, status } from '../ui/kit';
import { applySheet, declineInvite, paySheet } from './apply';

const shut = (text: string): Html => html`<button type="button" class="btn w-full" disabled>${text}</button>`;

/** The bar at the bottom: what this person can do with this fair right now. */
function bar(fair: Fair, mine: Participation | null): Html | undefined {
  const state = fairState(fair);
  if (fair.producerId === session().producer?.id)
    return html`<div class="flex items-center gap-3"><span class="strong flex-1">היריד שלך</span><a class="btn px-6" href="/manage/${fair.id}">לניהול</a></div>`;
  if (state === 'cancelled') return shut('היריד בוטל');
  if (state === 'ended') return shut('היריד הסתיים');
  if (role() === 'producer')
    return session().profile!.isStall ? html`<button type="button" class="btn btn--main w-full" data-do="asStall">להצטרף כדוכן</button>` : undefined;

  const chatLink = mine && html`<a class="btn px-5" href="/chat/${mine.id}">שיחה</a>`;
  if (mine?.status === 'pending')
    return mine.initiatedBy === 'stall'
      ? html`<div class="flex items-center gap-3"><span class="flex-1">${status(statusOf(mine, 'stall'), mine.id)}</span>${chatLink}</div>`
      : html`<div class="flex flex-wrap items-center gap-2">${
          soldOut(fair)
            ? html`<span class="w-full sm:w-auto sm:flex-1 small">הוזמנת, אבל כל הדוכנים אזלו</span>${chatLink}`
            : html`<button type="button" class="btn btn--main flex-1" data-do="apply">הוזמנת, לבחירת דוכן</button>`
        }<button type="button" class="btn grow sm:grow-0" data-do="decline">לא מתאים לי</button></div>`;
  if (mine?.status === 'approved') {
    const pays = needsPayment(mine) && stallBucket(mine, fair) === 'you';
    // On a phone there is no room for the status next to two buttons
    return html`<div class="flex flex-wrap items-center gap-2"><span class="${pays ? 'w-full sm:w-auto sm:flex-1' : 'flex-1'}">${status(statusOf(mine, 'stall'), mine.id)}</span>${chatLink}
      ${pays && html`<button type="button" class="btn btn--main flex-1 sm:flex-none" data-do="pay">לתשלום ${shekels(mine.price!)}</button>`}</div>`;
  }

  if (state === 'closed') return shut('ההרשמה סגורה');
  if (fair.externalUrl) return html`<a class="btn btn--main w-full" href="${webLink(fair.externalUrl)}" target="_blank" rel="noopener noreferrer">בקשה להצטרף</a><p class="hint text-center pt-1">נפתח הטופס של המפיק</p>`;
  if (soldOut(fair)) return shut('כל הדוכנים אזלו');
  return html`<button type="button" class="btn btn--main w-full" data-do="apply">בקשה להצטרף</button>`;
}

const fact = (label: string, value: string): Html => html`<div class="fact"><span class="fact-label">${label}</span><span class="fact-value">${value}</span></div>`;
/** Day, hours and city in one joined block. */
function facts(fair: Fair): Html {
  const day = fair.startDate ? dayParts(fair.startDate, fair.endDate) : { label: 'תאריך', value: 'עוד לא נקבע' };
  const hours = hoursText(fair.startTime, fair.endTime);
  return html`<div class="cells cells--soft" style="grid-template-columns:${hours ? '1fr 1.5fr 1fr' : '1fr 1fr'}">${fact(day.label, day.value)}${hours && fact('שעות', hours)}${fair.city && fact('עיר', fair.city)}</div>`;
}

async function view(fair: Fair, mine: Participation | null, preview: boolean): Promise<Screen> {
  const shows = (type: string) => fair.blocks.some((b) => b.type === type && !b.hidden);
  const [map, who] = await Promise.all([shows('map') ? orLater(getMap(fair.id), null) : null, shows('participants') ? orLater(participants(fair.id), []) : []]);
  const bottom = preview ? html`<a class="btn w-full" href="/fair/${fair.id}/edit/page" data-back>חזרה לעריכה</a>` : bar(fair, mine);
  return {
    title: fair.title || 'יריד',
    ...(!bottom && { tab: 'home' as const }),
    body: html`
      ${cover(fair, html`${backSquare('/')}${!preview && html`<button type="button" class="square" data-do="share" aria-label="שיתוף">${icon('share')}</button>`}`, 'cover--page')}
      <div class="flex flex-col gap-5 pt-4">
        ${preview && html`<p class="notice">כך דוכנים יראו את העמוד</p>`}
        <header class="flex flex-col gap-3">
          <h1 class="title-l">${fair.title || 'יריד בלי שם'}</h1>
          ${facts(fair)}
          <div class="big"><p><span class="muted">ההפקה:</span> <a class="link-in" href="/producer/${fair.producerId}">${fair.producer.name}</a>${fair.isSample && html`<span class="muted">, דוגמה</span>`}</p>
            ${fair.address && html`<p class="muted">${fair.address}</p>`}</div></header>
        ${fairBlocks(fair, { map, participants: who }, mine && ['pending', 'approved'].includes(mine.status) ? mine.typeId : null)}
      </div>`,
    ...(bottom && { bar: bottom }),
    mount(root) {
      on(root, 'click', '[data-block-photo]', (el) => openGallery(fair.blocks.find((b) => b.id === el.dataset.block)?.photos ?? [], Number(el.dataset.blockPhoto), fair.title));
      actions(root, {
        share: () => share(fair.title, `/fair/${fair.id}`),
        apply: () => applySheet(fair),
        decline: () => declineInvite(mine!),
        pay: () => paySheet(mine!),
        asStall() {
          actAs('stall');
          return switchInbox().then(refresh);
        },
      });
      return preview ? undefined : followLive();
    },
  };
}

export async function fairPage({ id }: Params): Promise<Screen> {
  const [fair, mine] = await Promise.all([getFair(Number(id)), myParticipationIn(Number(id))]);
  if (!fair) throw new Redirect('/');
  if (fair.status === 'draft') throw new Redirect(`/fair/${fair.id}/edit/details`);
  return view(fair, mine, false);
}

export async function previewPage({ id }: Params): Promise<Screen> {
  const fair = await getFair(Number(id));
  if (!fair || fair.producerId !== session().producer?.id) throw new Redirect('/');
  return view(fair, null, true);
}
