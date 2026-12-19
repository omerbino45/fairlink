/** The pieces a fair page is built from: their names, and how each looks to a stall. */
import type { Participant } from '../api/fairs';
import type { Block, BlockType, Fair, MapLayout } from '../domain/types';
import { html, linkify, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { dots, iso, ltr, shekels, sizeText } from '../lib/text';
import { categoryList } from '../domain/fairs';
import { toneOf } from '../domain/map';
import { avatar } from './kit';
import { mapView } from './mapView';

export const BLOCKS: Record<BlockType, { name: string; title: string; hint: string }> = {
  text: { name: 'טקסט', title: 'על היריד', hint: 'טקסט חופשי' },
  photos: { name: 'תמונות', title: 'תמונות', hint: 'המקום, או ירידים קודמים' },
  types: { name: 'סוגי דוכנים', title: 'איזה דוכן מתאים לך?', hint: 'שם, מחיר ומידות' },
  provides: { name: 'מה ההפקה מספקת', title: 'מה מחכה לכם במקום', hint: 'חשמל, שולחנות, חניה…' },
  map: { name: 'מפה', title: 'מפת היריד', hint: 'המקומות, בלי מי עומד איפה' },
  logistics: { name: 'לוגיסטיקה', title: 'לפני שמגיעים', hint: 'חניה ופריקה, אחסון בלילה, גשם' },
  terms: { name: 'תנאים וביטולים', title: 'תנאים וביטולים', hint: 'מדיניות ביטול ותנאי השתתפות' },
  link: { name: 'קישור', title: 'קישור', hint: 'אתר היריד או אינסטגרם' },
  participants: { name: 'מי משתתף', title: 'מי משתתף', hint: 'הדוכנים שאושרו באפליקציה' },
};
/** One of each is enough for these; the others can repeat. */
export const SINGLE: readonly BlockType[] = ['types', 'map', 'provides', 'participants'];
export const PROVIDED = ['חשמל', 'שולחנות', 'כיסאות', 'תאי מדידה', 'הצללה', 'חניה', 'שירותים'] as const;

export interface BlockData {
  map: MapLayout | null;
  participants: Participant[];
}

export const typeRows = (fair: Fair): Html => html`
  <div class="rows">${fair.types.map(
    (t) => html`<div class="flex items-start gap-3 py-3 ${t.soldOut && 'is-off'} ${toneOf(t.id, fair.types)}">
      <span class="type-code">${t.code || [...t.name][0]}</span>
      <span class="flex-1 min-w-0 small"><span class="strong">${dots(t.name, sizeText(t.widthCm, t.depthCm))}</span>
        ${t.fits && html`<span class="block muted">נכנס: ${t.fits}</span>`}${t.suits && html`<span class="block muted">מתאים ל: ${t.suits}</span>`}</span>
      <span class="strong shrink-0">${shekels(t.price)}${t.soldOut && html`<span class="block">אזל</span>`}</span></div>`,
  )}</div>`;

function content(b: Block, fair: Fair, data: BlockData): Html | null {
  switch (b.type) {
    case 'text':
    case 'logistics':
    case 'terms':
      return b.text?.trim() ? html`<p class="prose">${linkify(b.text)}</p>` : null;
    case 'photos':
      return b.photos?.length
        ? html`<div class="grid grid-cols-3 gap-1.5">${b.photos.map((p, i) => html`<button type="button" class="photo" data-block-photo="${i}" data-block="${b.id}" aria-label="תמונה ${i + 1}"><img src="${p}" alt="" loading="lazy"></button>`)}</div>`
        : null;
    case 'types':
      return fair.types.length ? typeRows(fair) : null;
    case 'provides':
      return b.items?.length
        ? html`<ul class="flex flex-col gap-1.5">${b.items.map((x) => html`<li class="flex items-start gap-2"><span class="ok-text pt-0.5">${icon('check')}</span><span><span class="strong">${x.name}</span>${x.note && ` · ${iso(x.note)}`}</span></li>`)}</ul>`
        : null;
    case 'map':
      return data.map && (data.map.spots.length || data.map.areas.length) ? mapView(data.map, { types: fair.types }) : null;
    case 'link': {
      const url = webLink(b.url ?? '');
      return url ? html`<a class="link" href="${url}" target="_blank" rel="noopener noreferrer">${b.text?.trim() || html`<bdi>${ltr(new URL(url).hostname)}</bdi>`}</a>` : null;
    }
    case 'participants':
      return data.participants.length
        ? html`<ul class="flex flex-col gap-2">${data.participants.map((p) => html`<li><a class="flex items-center gap-3" href="/stall/${p.stallId}">${avatar(p)}<span><span class="strong block">${p.name}</span><span class="small muted">${categoryList(p).join(' · ')}</span></span></a></li>`)}</ul>`
        : null;
  }
}

/** Empty and hidden blocks are left out. */
export const fairBlocks = (fair: Fair, data: BlockData): Html => html`${fair.blocks
  .filter((b) => !b.hidden && BLOCKS[b.type])
  .map((b) => {
    const inner = content(b, fair, data);
    return inner && html`<section class="card card--pad flex flex-col gap-2"><h2 class="heading">${b.title?.trim() || BLOCKS[b.type].title}</h2>${inner}</section>`;
  })}`;
