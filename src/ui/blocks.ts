/** The pieces a fair page is built from: their names, and how each looks to a stall. */
import type { Participant } from '../api/fairs';
import type { Block, BlockType, Fair, MapLayout } from '../domain/types';
import { html, linkify, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { ltr, shekels, sizeText } from '../lib/text';
import { categoryList } from '../domain/fairs';
import { sizeOf, typeName } from '../domain/sizes';
import { avatar, sizeDrawing } from './kit';
import { mapView } from './mapView';

export const BLOCKS: Record<BlockType, { name: string; title: string; hint: string }> = {
  text: { name: 'טקסט', title: 'על היריד', hint: 'טקסט חופשי' },
  photos: { name: 'תמונות', title: 'תמונות', hint: 'המקום, או ירידים קודמים' },
  types: { name: 'גודלי דוכנים', title: 'גודל הדוכן', hint: 'גודל, מידות ומחיר' },
  provides: { name: 'מה ההפקה מספקת', title: 'מה יש במקום', hint: 'חשמל, שולחנות, חניה…' },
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

/** Every size with its drawing, dimensions and price. `mine` is the size this stall asked for. */
export const typeRows = (fair: Fair, mine?: number | null): Html => html`
  <div class="rows">${fair.types.map(
    (t) => html`<div class="size-row ${t.soldOut && 'is-off'} ${mine === t.id && 'is-on'}">
      <span class="w-[5.25rem] min-[370px]:w-[6.5rem] shrink-0 flex justify-center">${sizeDrawing(t)}</span>
      <span class="size-letter ${!sizeOf(t) && 'size-letter--word'}">${typeName(t)}</span>
      <span class="flex-1 min-w-0 whitespace-nowrap big muted">${sizeText(t.widthCm, t.depthCm)}</span>
      <span class="size-price">${t.soldOut ? 'אזל' : shekels(t.price)}</span></div>`,
  )}</div>`;

function content(b: Block, fair: Fair, data: BlockData, mine?: number | null): Html | null {
  switch (b.type) {
    case 'text':
    case 'logistics':
    case 'terms':
      return b.text?.trim() ? html`<p class="prose big">${linkify(b.text)}</p>` : null;
    case 'photos':
      return b.photos?.length
        ? html`<div class="grid grid-cols-3 gap-1.5">${b.photos.map((p, i) => html`<button type="button" class="photo" data-block-photo="${i}" data-block="${b.id}" aria-label="תמונה ${i + 1}"><img src="${p}" alt="" loading="lazy"></button>`)}</div>`
        : null;
    case 'types':
      return fair.types.length ? typeRows(fair, mine) : null;
    case 'provides':
      return b.items?.length
        ? html`<ul class="rows">${b.items.map((x) => html`<li class="pair"><span class="strong">${x.name}</span><span class="muted">${x.note}</span></li>`)}</ul>`
        : null;
    case 'map':
      return data.map && (data.map.spots.length || data.map.areas.length) ? mapView(data.map, { types: fair.types }) : null;
    case 'link': {
      const url = webLink(b.url ?? '');
      return url ? html`<a class="link" href="${url}" target="_blank" rel="noopener noreferrer">${b.text?.trim() || html`<bdi>${ltr(new URL(url).hostname)}</bdi>`}</a>` : null;
    }
    case 'participants':
      return data.participants.length
        ? html`<ul class="rows">${data.participants.map((p) => html`<li><a class="row" href="/stall/${p.stallId}">${avatar(p)}<span class="flex-1 min-w-0"><span class="heading block">${p.name}</span><span class="small muted">${categoryList(p).join(', ')}</span></span><span class="muted">${icon('chevronLeft')}</span></a></li>`)}</ul>`
        : null;
  }
}

/** Empty and hidden blocks are left out. */
export const fairBlocks = (fair: Fair, data: BlockData, mine?: number | null): Html => html`${fair.blocks
  .filter((b) => !b.hidden && BLOCKS[b.type])
  .map((b) => {
    const inner = content(b, fair, data, mine);
    const title = b.title?.trim() || (b.type === 'text' ? '' : BLOCKS[b.type].title);
    return inner && html`<section class="flex flex-col gap-1.5">${title && html`<h2 class="title-m">${title}</h2>`}${inner}</section>`;
  })}`;
