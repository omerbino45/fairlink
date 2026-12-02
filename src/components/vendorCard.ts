import { powerLabel, priceLabel } from '../data/constants';
import { esc } from '../lib/dom';
import { WHATSAPP_ICON, icon } from '../lib/icons';
import { whatsappLink } from '../lib/whatsapp';
import type { FairEvent, Vendor } from '../types';

/** One stall in the producer's list. Clicks are handled by the list through data-* attributes. */
export function vendorCardHTML(v: Vendor, booked: boolean, event: FairEvent): string {
  const total = v.photos.length;
  const rating =
    v.isNew || v.rating === null
      ? '<span class="chip bg-accent-light text-accent-dark">חדש במאגר</span>'
      : `<span class="tabnums inline-flex items-center gap-1 text-sm font-bold text-ink">${icon('star', 'w-4 h-4 fill-amber-400 text-amber-400')}${v.rating.toFixed(1)}<span class="font-medium text-ink-muted">(${v.reviews})</span></span>`;

  const cover = v.photos[0]
    ? `<button type="button" data-photo="${v.id}" data-idx="0" class="zoom relative block w-full aspect-[4/3] overflow-hidden bg-line" aria-label="פתיחת הגלריה של ${esc(v.name)} (${total} תמונות)">
         <img src="${esc(v.photos[0])}" alt="" loading="lazy" class="w-full h-full object-cover">
         <span class="tabnums absolute bottom-3 left-3 chip bg-ink/80 text-white backdrop-blur-sm">${icon('camera', 'w-4 h-4')}${total}</span>
       </button>`
    : '';

  const thumbs =
    total > 1
      ? `<div class="grid grid-cols-4 gap-1.5">${v.photos
          .slice(1)
          .map(
            (src, i) =>
              `<button type="button" data-photo="${v.id}" data-idx="${i + 1}" class="zoom aspect-square rounded-lg overflow-hidden bg-line" aria-label="תמונה ${i + 2} מתוך ${total}"><img src="${esc(src)}" alt="" loading="lazy" class="w-full h-full object-cover"></button>`,
          )
          .join('')}</div>`
      : '';

  const power =
    v.power === 'yes'
      ? `<span class="inline-flex items-center gap-1.5 text-accent-dark">${icon('bolt', 'w-4 h-4')}${powerLabel(v.power)}</span>`
      : `<span class="inline-flex items-center gap-1.5 text-ink-soft">${icon('plug', 'w-4 h-4 text-ink-muted')}${powerLabel(v.power)}</span>`;

  return `
    <article class="stall card overflow-hidden flex flex-col">
      ${cover}
      <div class="p-4 sm:p-5 flex flex-col gap-4 flex-1">
        ${thumbs}
        <div class="flex items-center justify-between gap-2">
          <span class="chip bg-primary-light text-primary-dark">${esc(v.category)}</span>
          ${rating}
        </div>
        <div class="flex flex-col gap-1.5">
          <h3 class="text-lg font-semibold leading-snug">${esc(v.name)}</h3>
          <p class="inline-flex items-center gap-1.5 text-sm text-ink-muted">${icon('pin', 'w-4 h-4')}${esc(v.city)} · ${esc(v.region)}</p>
        </div>
        <p class="text-[15px] text-ink-soft leading-relaxed">${esc(v.desc)}</p>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm border-t border-line pt-4">
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">טווח מחירים</dt>
            <dd class="font-bold text-ink tabnums">${priceLabel(v.price)}</dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">חשמל</dt>
            <dd class="font-bold">${power}</dd>
          </div>
          <div class="col-span-2 flex flex-col gap-0.5">
            <dt class="text-ink-muted">מפרט שולחן</dt>
            <dd class="font-semibold text-ink">${esc(v.table)}</dd>
          </div>
        </dl>
        <div class="mt-auto flex items-center gap-2 pt-1">
          <button type="button" data-book="${v.id}" aria-pressed="${booked}" class="btn flex-1 ${booked ? 'btn-done' : 'btn-accent'}">${booked ? `${icon('check')}הוזמן ליריד שלי` : 'הזמנה ליריד שלי'}</button>
          <a href="${esc(whatsappLink(v, event))}" target="_blank" rel="noopener" class="btn btn-quiet" aria-label="שליחת הודעת וואטסאפ אל ${esc(v.name)}">${WHATSAPP_ICON}<span class="hidden sm:inline">וואטסאפ</span></a>
        </div>
      </div>
    </article>`;
}
