import { getFair, getMap, participants } from '../api/fairs';
import { myParticipationIn } from '../api/participations';
import { role, saveProfile, session } from '../api/session';
import { fairState, priceRange, soldOut, whenWhere } from '../domain/fairs';
import { needsPayment, stallBucket, statusChip } from '../domain/participations';
import type { Fair, Participation } from '../domain/types';
import { html, on, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { shekels } from '../lib/text';
import { refreshInbox } from '../live';
import { followLive } from './myFairs';
import { Redirect, refresh, type Params, type Screen } from '../nav';
import { fairBlocks } from '../ui/blocks';
import { openGallery } from '../ui/gallery';
import { actions, chip, cover, sampleChip, share } from '../ui/kit';
import { applySheet, declineInvite, paySheet } from './apply';

const shut = (text: string): Html => html`<button type="button" class="btn btn--quiet w-full" disabled>${text}</button>`;

/** The bar at the bottom: what this person can do with this fair right now. */
function bar(fair: Fair, mine: Participation | null): Html | undefined {
  const state = fairState(fair);
  if (fair.producerId === session().producer?.id)
    return html`<div class="flex items-center gap-3"><span class="strong flex-1">היריד שלך</span><a class="btn btn--line" href="/manage/${fair.id}">לניהול</a></div>`;
  if (state === 'cancelled') return shut('היריד בוטל');
  if (state === 'ended') return shut('היריד הסתיים');
  if (role() === 'producer')
    return session().profile!.isStall ? html`<button type="button" class="btn btn--main w-full" data-do="asStall">להצטרף כדוכן</button>` : undefined;

  const chatLink = mine && html`<a class="btn btn--line" href="/chat/${mine.id}">${icon('chat')}שיחה</a>`;
  if (mine?.status === 'pending')
    return mine.initiatedBy === 'stall'
      ? html`<div class="flex items-center gap-3"><span class="flex-1">${chip(statusChip(mine, 'stall'), mine.id)}</span>${chatLink}</div>`
      : html`<div class="flex flex-wrap items-center gap-2">${
          soldOut(fair)
            ? html`<span class="w-full sm:w-auto sm:flex-1 small">הוזמנת, אבל כל סוגי הדוכנים אזלו</span>${chatLink}`
            : html`<button type="button" class="btn btn--main flex-1" data-do="apply">הוזמנת · לבחירת דוכן</button>`
        }<button type="button" class="btn btn--quiet grow sm:grow-0" data-do="decline">לא מתאים לי</button></div>`;
  if (mine?.status === 'approved') {
    const pays = needsPayment(mine) && stallBucket(mine, fair) === 'you';
    // On a phone there is no room for the chip next to two buttons
    return html`<div class="flex flex-wrap items-center gap-2"><span class="${pays ? 'w-full sm:w-auto sm:flex-1' : 'flex-1'}">${chip(statusChip(mine, 'stall'), mine.id)}</span>${chatLink}
      ${pays && html`<button type="button" class="btn btn--main flex-1 sm:flex-none" data-do="pay">לתשלום ${shekels(mine.price!)}</button>`}</div>`;
  }

  if (state === 'closed') return shut('ההרשמה סגורה');
  if (fair.externalUrl) return html`<a class="btn btn--main w-full" href="${webLink(fair.externalUrl)}" target="_blank" rel="noopener noreferrer">בקשה להצטרף</a><p class="hint text-center pt-1">נפתח הטופס של המפיק</p>`;
  if (soldOut(fair)) return shut('כל הדוכנים אזלו');
  const prices = fair.types.filter((t) => !t.soldOut).map((t) => t.price);
  const lowest = Math.min(...prices);
  const from = lowest > 0 && prices.some((p) => p !== lowest) ? `מ-${shekels(lowest)}` : priceRange(fair);
  return html`<div class="flex items-center gap-4"><span class="shrink-0"><span class="tiny muted block">דוכן</span><span class="strong">${from}</span></span><button type="button" class="btn btn--main flex-1" data-do="apply">בקשה להצטרף</button></div>`;
}

async function view(fair: Fair, mine: Participation | null, preview: boolean): Promise<Screen> {
  const shows = (type: string) => fair.blocks.some((b) => b.type === type && !b.hidden);
  const [map, who] = await Promise.all([shows('map') ? getMap(fair.id) : null, shows('participants') ? participants(fair.id) : []]);
  const bottom = preview ? html`<a class="btn btn--line w-full" href="/fair/${fair.id}/edit/page" data-back>חזרה לעריכה</a>` : bar(fair, mine);
  return {
    title: fair.title || 'יריד',
    ...(!bottom && { tab: 'home' as const }),
    body: html`
      <div class="flex flex-col gap-4">
        ${cover(fair.cover, html`<a class="back cover-back" href="/" data-back>${icon('chevronRight')}חזרה</a>`, 'cover--page')}
        ${preview && html`<p class="notice">תצוגה מקדימה. כך דוכנים יראו את העמוד.</p>`}
        <header class="flex items-start justify-between gap-3"><div>
          <h1 class="title">${fair.title || 'יריד בלי שם'}</h1>
          <p class="small muted">${whenWhere(fair)}</p>${fair.address && html`<p class="small muted">${fair.address}</p>`}
          <a class="link" href="/producer/${fair.producerId}">${fair.producer.name}</a> ${fair.isSample && sampleChip}</div>
          ${!preview && html`<button type="button" class="icon-btn icon-btn--box" data-do="share" aria-label="שיתוף">${icon('share')}</button>`}</header>
        ${fairBlocks(fair, { map, participants: who })}
      </div>`,
    ...(bottom && { bar: bottom }),
    mount(root) {
      on(root, 'click', '[data-block-photo]', (el) => openGallery(fair.blocks.find((b) => b.id === el.dataset.block)?.photos ?? [], Number(el.dataset.blockPhoto), fair.title));
      actions(root, {
        share: () => share(fair.title, `/fair/${fair.id}`),
        apply: () => applySheet(fair),
        decline: () => declineInvite(mine!),
        pay: () => paySheet(mine!),
        asStall: () => saveProfile({ ...session().profile!, activeRole: 'stall' }).then(refreshInbox).then(refresh),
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
