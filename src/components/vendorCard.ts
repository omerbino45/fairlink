import { TINT_CLASSES, powerLabel, priceLabel } from '../data/constants';
import { esc } from '../lib/dom';
import { whatsappLink } from '../lib/whatsapp';
import type { FairEvent, Vendor } from '../types';

/** One stall in the producer's list. Clicks are handled by the list through data-* attributes. */
export function vendorCardHTML(v: Vendor, booked: boolean, event: FairEvent): string {
  const powerClass = v.power === 'yes' ? 'text-brand-coralDark' : 'text-emerald-700';
  const rating =
    v.isNew || v.rating === null
      ? '<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-brand-coralLight text-brand-coralDark border border-orange-200">חדש במאגר</span>'
      : `<span class="tabnums inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-white border border-amber-200 text-slate-800"><span class="text-amber-500">★</span>${v.rating.toFixed(1)} <span class="text-slate-400 font-medium">(${v.reviews})</span></span>`;

  const thumbs = v.photos
    .map(
      (src, i) =>
        `<button type="button" data-photo="${v.id}" data-idx="${i}" class="aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100 hover:ring-2 hover:ring-brand-teal transition" aria-label="תמונה ${i + 1} מתוך ${v.photos.length}"><img src="${esc(src)}" alt="" loading="lazy" class="w-full h-full object-cover"></button>`,
    )
    .join('');

  return `
    <article class="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col hover:shadow-md transition">
      <div class="bg-gradient-to-l ${TINT_CLASSES[v.tint]} px-4 pt-3 pb-4 flex flex-col gap-3 border-b border-slate-100">
        <div class="flex items-center justify-between gap-2">
          <span class="tabnums inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">📷 ${v.photos.length} תמונות</span>
          ${rating}
        </div>
        <div class="flex items-center gap-3 min-w-0">
          <div class="relative shrink-0 w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-sm" aria-hidden="true">
            <span class="absolute top-0.5 right-1 text-2xl leading-none">${v.emoji[0]}</span>
            <span class="absolute bottom-0.5 left-1 text-lg leading-none">${v.emoji[1]}</span>
          </div>
          <div class="flex flex-col gap-1 min-w-0">
            <span class="self-start text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-tealLight text-brand-tealDark">${esc(v.category)}</span>
            <span class="text-xs text-slate-600 truncate">📍 ${esc(v.city)} • ${esc(v.region)}</span>
          </div>
        </div>
      </div>
      <div class="p-4 flex flex-col gap-3 flex-1">
        <h3 class="text-lg font-extrabold text-slate-900 leading-snug">${esc(v.name)}</h3>
        <p class="text-sm text-slate-500 leading-relaxed">${esc(v.desc)}</p>
        <div class="grid grid-cols-5 gap-1.5">${thumbs}</div>
        <div class="grid grid-cols-2 gap-2">
          <div class="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
            <div class="text-[11px] text-slate-400 font-medium">טווח מחירים</div>
            <div class="text-sm font-extrabold text-slate-800">💰 ${priceLabel(v.price)}</div>
          </div>
          <div class="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
            <div class="text-[11px] text-slate-400 font-medium">צרכי חשמל</div>
            <div class="text-sm font-extrabold ${powerClass}">⚡ ${powerLabel(v.power)}</div>
          </div>
        </div>
        <div class="rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-2 text-xs text-slate-700">📐 <strong>מפרט שולחן:</strong> ${esc(v.table)}</div>
        <div class="mt-auto pt-3 border-t border-slate-100 flex items-center gap-2">
          <button type="button" data-book="${v.id}" aria-pressed="${booked}" class="flex-1 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white shadow-sm transition active:scale-95 ${booked ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-brand-coral hover:bg-brand-coralDark'}">${booked ? '✓ הוזמן ליריד שלי' : 'הזמן ליריד שלי'}</button>
          <a href="${esc(whatsappLink(v, event))}" target="_blank" rel="noopener" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-bold hover:bg-emerald-100">💬 וואטסאפ</a>
        </div>
      </div>
    </article>`;
}
