/** A stall's profile and a producer's profile, as the other side sees them. Your own has an edit button. */
import { fairsOf, getProducer } from '../api/fairs';
import { getStall, stallHistory, type PastFair } from '../api/participations';
import { role, session } from '../api/session';
import { categoryList, fairState } from '../domain/fairs';
import type { Producer, Stall } from '../domain/types';
import { html, on, type Html } from '../lib/html';
import { icon, logo } from '../lib/icons';
import { orLater } from '../lib/memory';
import { handle, instagramUrl, listed, ltr, sizeText } from '../lib/text';
import { Redirect, type Params, type Screen } from '../nav';
import { openGallery } from '../ui/gallery';
import { actions, avatar, backLink, dayPlace, empty, fairPicture, fairRow, fairStatus, share } from '../ui/kit';
import { inviteSheet } from './invite';

export const productPrices = (s: Pick<Stall, 'priceMin' | 'priceMax'>): string => {
  const [a, b] = [s.priceMin, s.priceMax];
  if (a === null && b === null) return '';
  if (a === null || b === null || a === b) return a === null ? `עד ${ltr(String(b))} ₪` : b === null ? `מ-${ltr(String(a))} ₪` : `${ltr(String(a))} ₪`;
  return `${ltr(`${a}–${b}`)} ₪`;
};

/** The band with the market, and the picture that lies half over it. Your own has the settings; another's has the way back. */
const head = (who: { name: string; logo: string; isSample: boolean }, own: boolean, lines: Html): Html => html`
  <header class="hero hero--band"><div class="hero-top">${own ? html`<span></span><a class="square" href="/settings" aria-label="הגדרות">${icon('gear', 'icon icon--l')}</a>` : backLink('/')}</div></header>
  <div class="flex gap-3.5 relative">${avatar(who, 'avatar--xl -mt-2 self-start')}
    <div class="min-w-0 py-2 flex-1 self-center"><h1 class="title">${who.name}</h1>${lines}${who.isSample && html`<p class="muted">דוגמה</p>`}</div></div>`;
const ownButtons = html`<div class="flex gap-2"><a class="btn flex-1" href="/profile/edit">עריכת פרופיל</a><button type="button" class="btn btn--square" data-do="share" aria-label="שיתוף">${icon('share')}</button></div>`;
const instagramLink = (name: string): Html => html`<a href="${instagramUrl(name)}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">@${handle(name)}</bdi></a>`;

const history = (list: PastFair[]): Html =>
  list.length
    ? html`<div class="rows">${list.map(
        (f) => html`<a class="row" href="/fair/${f.fairId}"><span class="photo w-[5.25rem] h-[4.5rem]">${fairPicture(f)}</span>
          <span class="flex-1 min-w-0"><span class="heading block">${f.title}</span><span class="small muted">${dayPlace(f)}</span></span><span class="muted">${icon('chevronLeft')}</span></a>`,
      )}</div>`
    : empty('עוד אין ירידים שהסתיימו.', undefined, 'history');

async function stallView(s: Stall, own: boolean): Promise<Screen> {
  const past = await orLater(stallHistory(s.id), null);
  const facts: [Html | string, Html | string][] = [
    [html`<span class="flex items-center gap-2">${logo('instagram')}אינסטגרם</span>`, s.instagram && instagramLink(s.instagram)],
    ['מחירי המוצרים', productPrices(s)],
    ['גודל דוכן רגיל', sizeText(s.widthCm, s.depthCm)],
  ];
  return {
    title: s.name,
    tab: own ? 'me' : 'home',
    body: html`
      ${head(s, own, html`<p class="muted">${categoryList(s).join(', ')}</p><p class="muted">${s.regions.join(', ')}</p>`)}
      <div class="flex flex-col gap-4 pt-3">
        ${s.description && html`<p class="prose big">${s.description}</p>`}
        ${own ? ownButtons : role() === 'producer' && s.id !== session().stall?.id ? html`<button type="button" class="btn btn--main" data-do="invite">הזמנה ליריד</button>` : ''}
        <div><dl class="rows">${facts.filter(([, v]) => v).map(([k, v]) => html`<div class="pair rule"><dt class="muted">${k}</dt><dd>${v}</dd></div>`)}</dl>
          <div class="tabs rule"><button type="button" data-view="photos" aria-pressed="true">תמונות (${s.photos.length})</button><button type="button" data-view="fairs" aria-pressed="false">ירידים${past && ` (${past.length})`}</button></div>
          <div data-pane="photos">${
            s.photos.length
              ? html`<div class="photo-grid pt-0.5">${s.photos.map((p, i) => html`<button type="button" class="photo" data-photo="${i}" aria-label="תמונה ${i + 1}"><img src="${p}" alt="" loading="lazy"></button>`)}</div>`
              : empty('עוד אין תמונות.', own ? html`<a class="link" href="/profile/edit">הוספת תמונות</a>` : undefined, 'no-photos')
          }</div>
          <div data-pane="fairs" hidden>${past && history(past)}</div></div>
      </div>`,
    mount(root) {
      on(root, 'click', '[data-view]', (el) => {
        root.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
        root.querySelectorAll<HTMLElement>('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== el.dataset.view));
      });
      on(root, 'click', '[data-photo]', (el) =>
        openGallery(s.photos, Number(el.dataset.photo), s.name, listed(s.regions.join(', '), categoryList(s).join(', '), sizeText(s.widthCm, s.depthCm), productPrices(s))),
      );
      actions(root, { share: () => share(s.name, `/stall/${s.id}`), invite: () => inviteSheet(s) });
    },
  };
}

async function producerView(p: Producer, own: boolean): Promise<Screen> {
  const fairs = (await fairsOf(p.id)).filter((f) => f.status !== 'draft');
  const coming = fairs.filter((f) => ['open', 'closed'].includes(fairState(f)));
  const past = fairs.filter((f) => fairState(f) === 'ended').reverse();
  return {
    title: p.name,
    tab: own ? 'me' : 'home',
    body: html`
      ${head(p, own, html`${p.instagram && html`<p class="muted">${instagramLink(p.instagram)}</p>`}`)}
      <div class="flex flex-col gap-4 pt-3 pb-4">
        ${p.description && html`<p class="prose big">${p.description}</p>`}
        ${own && ownButtons}</div>
      <div class="band"></div>
      <section class="group"><h2 class="title-s">ירידים קרובים</h2>${coming.length ? html`<div class="rows">${coming.map((f) => fairRow(f, `/fair/${f.id}`, fairStatus(f)))}</div>` : html`<p class="muted py-3">אין כרגע ירידים קרובים.</p>`}</section>
      ${past.length > 0 && html`<section class="group"><h2 class="title-s">ירידים שעברו</h2><div class="rows">${past.map((f) => fairRow(f, `/fair/${f.id}`))}</div></section>`}`,
    mount: (root) => actions(root, { share: () => share(p.name, `/producer/${p.id}`) }),
  };
}

export const myProfile = (): Promise<Screen> => (role() === 'stall' ? stallView(session().stall!, true) : producerView(session().producer!, true));

/** Stalls are not a catalogue for other stalls, but a shared link and "מי משתתף" do open one. */
export async function stallProfile({ id }: Params): Promise<Screen> {
  const s = await getStall(Number(id));
  if (!s) throw new Redirect('/');
  return stallView(s, false);
}
export async function producerProfile({ id }: Params): Promise<Screen> {
  const p = await getProducer(Number(id));
  if (!p) throw new Redirect('/');
  return producerView(p, false);
}
