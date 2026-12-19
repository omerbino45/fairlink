/** A stall's profile and a producer's profile, as the other side sees them. Your own has an edit button. */
import { fairsOf, getProducer } from '../api/fairs';
import { getStall, stallHistory, type PastFair } from '../api/participations';
import { role, session } from '../api/session';
import { categoryList, fairState } from '../domain/fairs';
import type { Producer, Stall } from '../domain/types';
import { dayText } from '../lib/dates';
import { html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { dots, handle, instagramUrl, ltr, sizeText } from '../lib/text';
import { Redirect, type Params, type Screen } from '../nav';
import { openGallery } from '../ui/gallery';
import { actions, avatar, backLink, coverArt, empty, fairChip, fairRow, sampleChip, share } from '../ui/kit';
import { inviteSheet } from './invite';

export const productPrices = (s: Pick<Stall, 'priceMin' | 'priceMax'>): string => {
  const [a, b] = [s.priceMin, s.priceMax];
  if (a === null && b === null) return '';
  if (a === null || b === null || a === b) return a === null ? `עד ${ltr(String(b))} ₪` : b === null ? `מ-${ltr(String(a))} ₪` : `${ltr(String(a))} ₪`;
  return `${ltr(`${a}–${b}`)} ₪`;
};

const ownHead = html`<div class="flex items-center justify-between"><h1 class="title">הפרופיל שלי</h1><a class="icon-btn" href="/settings" aria-label="הגדרות">${icon('gear')}</a></div>`;
const ownButtons = html`<div class="flex gap-2"><a class="btn btn--line flex-1" href="/profile/edit">עריכת פרופיל</a><button type="button" class="btn btn--quiet" data-do="share" aria-label="שיתוף">${icon('share')}</button></div>`;
const instagramLink = (name: string): Html => html`<a class="link" href="${instagramUrl(name)}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">@${handle(name)}</bdi></a>`;

const history = (list: PastFair[]): Html =>
  list.length
    ? html`<div class="flex flex-col gap-2">${list.map(
        (f) => html`<a class="card row" href="/fair/${f.fairId}"><span class="photo w-14 shrink-0">${f.cover ? html`<img src="${f.cover}" alt="" loading="lazy">` : coverArt}</span>
          <span><span class="heading block">${f.title}</span><span class="small muted">${dots(dayText(f.startDate, f.endDate), f.city)}</span></span></a>`,
      )}</div>`
    : empty('עוד אין ירידים שהסתיימו.');

async function stallView(s: Stall, own: boolean): Promise<Screen> {
  const past = await stallHistory(s.id);
  const facts: [string, Html | string][] = [
    ['אינסטגרם', s.instagram && instagramLink(s.instagram)],
    ['מחירי המוצרים', productPrices(s)],
    ['גודל דוכן רגיל', sizeText(s.widthCm, s.depthCm)],
  ];
  const shown = facts.filter(([, v]) => v);
  return {
    title: s.name,
    tab: own ? 'me' : 'home',
    body: html`
      <div class="flex flex-col gap-4">
        ${own ? ownHead : backLink('/')}
        <div class="flex items-center gap-4">${avatar(s, 'avatar--l')}
          <div class="min-w-0"><h2 class="title-s">${s.name} ${s.isSample && sampleChip}</h2><p class="small muted">${categoryList(s).join(' · ')}</p><p class="small muted">${s.regions.join(' · ')}</p></div></div>
        ${s.description && html`<p class="prose">${s.description}</p>`}
        ${own ? ownButtons : role() === 'producer' && s.id !== session().stall?.id ? html`<button type="button" class="btn btn--main" data-do="invite">הזמנה ליריד</button>` : ''}
        ${shown.length > 0 && html`<div class="card rows">${shown.map(([k, v]) => html`<div class="row justify-between"><span class="muted">${k}</span><span class="strong">${v}</span></div>`)}</div>`}
        <div class="seg"><button type="button" data-view="photos" aria-pressed="true">תמונות · ${s.photos.length}</button><button type="button" data-view="fairs" aria-pressed="false">ירידים · ${past.length}</button></div>
        <div data-pane="photos">${
          s.photos.length
            ? html`<div class="grid grid-cols-3 gap-1">${s.photos.map((p, i) => html`<button type="button" class="photo" data-photo="${i}" aria-label="תמונה ${i + 1}"><img src="${p}" alt="" loading="lazy"></button>`)}</div>`
            : empty('עוד אין תמונות.', own ? html`<a class="link" href="/profile/edit">הוספת תמונות</a>` : undefined)
        }</div>
        <div data-pane="fairs" hidden>${history(past)}</div>
      </div>`,
    mount(root) {
      on(root, 'click', '[data-view]', (el) => {
        root.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
        root.querySelectorAll<HTMLElement>('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== el.dataset.view));
      });
      on(root, 'click', '[data-photo]', (el) =>
        openGallery(s.photos, Number(el.dataset.photo), s.name, dots(s.regions.join(', '), categoryList(s).join(', '), sizeText(s.widthCm, s.depthCm), productPrices(s))),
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
      <div class="flex flex-col gap-4">
        ${own ? ownHead : backLink('/')}
        <div class="flex items-center gap-4">${avatar(p, 'avatar--l avatar--producer')}
          <div class="min-w-0"><h2 class="title-s">${p.name} ${p.isSample && sampleChip}</h2>${p.instagram && instagramLink(p.instagram)}</div></div>
        ${p.description && html`<p class="prose">${p.description}</p>`}
        ${own && ownButtons}
        <section class="flex flex-col gap-2"><h3 class="over">ירידים קרובים</h3>${coming.length ? coming.map((f) => fairRow(f, `/fair/${f.id}`, fairChip(f))) : html`<p class="muted">אין כרגע ירידים קרובים.</p>`}</section>
        ${past.length > 0 && html`<section class="flex flex-col gap-2"><h3 class="over">ירידים שעברו</h3>${past.map((f) => fairRow(f, `/fair/${f.id}`))}</section>`}
      </div>`,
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
