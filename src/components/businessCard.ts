import { esc } from '../lib/dom';
import { WHATSAPP_ICON, icon } from '../lib/icons';
import { whatsappLink } from '../lib/whatsapp';
import type { Business, Fair, Participation } from '../types';
import { businessCategories, productPriceText, sizeText, statusChip } from './ui';

export interface CardContext {
  /** The producer's fair invitations go to; undefined when they have none */
  fair: Fair | undefined;
  participation: Participation | undefined;
  /** Shown only after approval */
  whatsapp: string | undefined;
  isMine: boolean;
}

/** One stall in the producer's catalog. Clicks are handled by the list through data-* attributes. */
export function businessCardHTML(b: Business, ctx: CardContext): string {
  const total = b.photos.length;
  const cats = businessCategories(b);
  const catChip = `<span class="absolute top-6 start-3 end-3 flex flex-wrap gap-1.5">${cats.map((c) => `<span class="chip bg-white/95 text-ink shadow-sm">${esc(c)}</span>`).join('')}</span>`;
  const cover = b.photos[0]
    ? `<button type="button" data-photo="${b.id}" data-idx="0" class="zoom relative block w-full aspect-[4/3] overflow-hidden bg-sand" aria-label="פתיחת הגלריה של ${esc(b.name)} (${total} תמונות)">
         <img src="${esc(b.photos[0])}" alt="" loading="lazy" class="w-full h-full object-cover">
         ${catChip}
         <span class="tabnums absolute bottom-3 end-3 chip bg-ink/80 text-white backdrop-blur-sm">${icon('camera', 'w-4 h-4')}${total}</span>
       </button>`
    : `<div class="relative aspect-[4/3] bg-sand flex items-center justify-center text-ink-muted">${icon('image', 'w-10 h-10')}${catChip}</div>`;

  const thumbs =
    total > 1
      ? `<div class="grid grid-cols-4 gap-2">${b.photos
          .slice(1, 5)
          .map(
            (src, i) =>
              `<button type="button" data-photo="${b.id}" data-idx="${i + 1}" class="zoom aspect-square rounded-xl overflow-hidden bg-sand" aria-label="תמונה ${i + 2} מתוך ${total}"><img src="${esc(src)}" alt="" loading="lazy" class="w-full h-full object-cover"></button>`,
          )
          .join('')}</div>`
      : '';

  const power = b.needsPower
    ? `<span class="inline-flex items-center gap-1.5 text-accent-dark">${icon('bolt', 'w-4 h-4')}צריך חשמל</span>${b.powerNote ? `<span class="block text-[13px] font-normal text-ink-muted">${esc(b.powerNote)}</span>` : ''}`
    : `<span class="inline-flex items-center gap-1.5 text-ink-soft">${icon('plug', 'w-4 h-4 text-ink-muted')}בלי חשמל</span>`;

  let action: string;
  if (ctx.isMine) action = '<span class="chip bg-sun-light text-ink">הדוכן שלך</span>';
  else if (ctx.participation) action = `<span class="flex-1 flex items-center gap-2 min-h-[44px]">${statusChip(ctx.participation, 'producer')}</span>`;
  else
    action = `<button type="button" data-invite="${b.id}" class="btn btn-accent flex-1">${icon('plus')}הזמנה ליריד</button>`;

  const wa =
    ctx.whatsapp && ctx.fair
      ? `<a href="${esc(whatsappLink(ctx.whatsapp, `היי ${b.name}, כאן המפיק/ה של "${ctx.fair.title}" (דרך FairLink).`))}" target="_blank" rel="noopener" class="btn btn-quiet btn-square" aria-label="וואטסאפ אל ${esc(b.name)}" title="וואטסאפ">${WHATSAPP_ICON}</a>`
      : '';
  const insta = b.instagram
    ? `<a href="https://instagram.com/${encodeURIComponent(b.instagram)}" target="_blank" rel="noopener" class="link text-[15px]" dir="ltr">@${esc(b.instagram)}</a>`
    : '';

  return `
    <article class="stall card overflow-hidden flex flex-col awning-top">
      <div class="awning-edge awning-edge-sm" aria-hidden="true"></div>
      ${cover}
      <div class="p-5 flex flex-col gap-4 flex-1">
        ${thumbs}
        <div class="flex flex-col gap-1.5">
          <h3 class="text-lg leading-snug">${esc(b.name)}</h3>
          <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink-muted"><span class="inline-flex items-center gap-1.5">${icon('pin', 'w-4 h-4')}${esc(b.city || b.region)} · ${esc(b.region)}</span>${insta}</p>
        </div>
        <p class="text-[15px] text-ink-soft leading-relaxed line-clamp-2">${esc(b.description)}</p>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-[15px] rounded-2xl bg-paper p-3.5">
          <div class="flex flex-col gap-0.5">
            <dt class="text-[13px] text-ink-muted">גודל דוכן</dt>
            <dd class="font-bold text-ink">${sizeText(b.widthCm, b.depthCm)}</dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-[13px] text-ink-muted">חשמל</dt>
            <dd class="font-bold">${power}</dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-[13px] text-ink-muted">מחירי המוצרים</dt>
            <dd class="font-bold text-ink tabnums">${productPriceText(b)}</dd>
          </div>
          ${
            b.hasFittingRoom === null
              ? ''
              : `<div class="flex flex-col gap-0.5"><dt class="text-[13px] text-ink-muted">תא מדידה</dt><dd class="font-bold text-ink">${b.hasFittingRoom ? 'יש' : 'אין'}</dd></div>`
          }
          ${b.tableNotes ? `<div class="col-span-2 flex flex-col gap-0.5"><dt class="text-[13px] text-ink-muted">תצוגה</dt><dd class="font-semibold text-ink">${esc(b.tableNotes)}</dd></div>` : ''}
        </dl>
        <div class="mt-auto flex items-center gap-2 pt-1">${action}${wa}</div>
      </div>
    </article>`;
}
