import { powerLabel } from '../data/constants';
import { CLOSE_ICON, esc, html } from '../lib/dom';
import { findVendor, toggleBooking, type AppStore } from '../state/appStore';
import type { Vendor } from '../types';
import type { ShowToast } from './toast';

export interface Gallery {
  open(vendorId: number, photoIndex?: number): void;
  close(): void;
}

/** Full-size photo viewer for one stall, with next/previous, thumbnails and booking. */
export function mountGallery(parent: HTMLElement, store: AppStore, toast: ShowToast): Gallery {
  const el = html(`
    <div class="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center gutter py-6" hidden>
      <div class="w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl bg-slate-900 text-white" role="dialog" aria-modal="true" aria-labelledby="gallery-title">
        <div class="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <h3 id="gallery-title" data-title class="font-extrabold text-base"></h3>
            <span data-count dir="ltr" class="tabnums text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-slate-200"></span>
          </div>
          <button type="button" data-close class="shrink-0 w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" aria-label="סגור">${CLOSE_ICON}</button>
        </div>
        <div class="relative bg-black aspect-[4/3] max-w-full">
          <img data-img src="" alt="" class="w-full h-full object-contain select-none">
          <button type="button" data-prev class="absolute top-1/2 -translate-y-1/2 right-3 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center" aria-label="התמונה הקודמת">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
          </button>
          <button type="button" data-next class="absolute top-1/2 -translate-y-1/2 left-3 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center" aria-label="התמונה הבאה">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 5l-7 7 7 7"/></svg>
          </button>
        </div>
        <div class="px-5 py-4 flex flex-col gap-3">
          <div data-thumbs class="flex gap-2 overflow-x-auto"></div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span data-meta class="text-xs text-slate-300"></span>
            <button type="button" data-book class="px-4 py-2 rounded-xl text-white text-xs font-extrabold"></button>
          </div>
        </div>
      </div>
    </div>`);
  parent.append(el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const title = q('[data-title]');
  const count = q('[data-count]');
  const img = q<HTMLImageElement>('[data-img]');
  const prev = q<HTMLButtonElement>('[data-prev]');
  const next = q<HTMLButtonElement>('[data-next]');
  const thumbs = q('[data-thumbs]');
  const meta = q('[data-meta]');
  const book = q<HTMLButtonElement>('[data-book]');
  const closeBtn = q<HTMLButtonElement>('[data-close]');

  let vendor: Vendor | undefined;
  let index = 0;
  let returnFocus: HTMLElement | null = null;

  const renderPhoto = () => {
    if (!vendor) return;
    const total = vendor.photos.length;
    img.src = vendor.photos[index] ?? '';
    img.alt = `${vendor.name} – תמונה ${index + 1}`;
    count.textContent = `${index + 1} / ${total}`;
    prev.hidden = next.hidden = total < 2;
    thumbs.innerHTML = vendor.photos
      .map(
        (src, i) =>
          `<button type="button" data-thumb="${i}" class="shrink-0 w-16 h-12 rounded-md overflow-hidden border-2 ${i === index ? 'border-brand-coral' : 'border-transparent opacity-60 hover:opacity-100'}" aria-label="תמונה ${i + 1}"><img src="${esc(src)}" alt="" class="w-full h-full object-cover"></button>`,
      )
      .join('');
  };

  const renderBooking = () => {
    if (!vendor) return;
    const booked = store.get().bookedIds.has(vendor.id);
    book.textContent = booked ? '✓ הוזמן ליריד שלי' : 'הזמן ליריד שלי';
    book.className = `px-4 py-2 rounded-xl text-white text-xs font-extrabold ${booked ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-brand-coral hover:bg-brand-coralDark'}`;
  };

  const step = (delta: number) => {
    if (!vendor) return;
    const total = vendor.photos.length;
    index = (index + delta + total) % total;
    renderPhoto();
  };

  const gallery: Gallery = {
    open(vendorId, photoIndex = 0) {
      vendor = findVendor(store.get(), vendorId);
      if (!vendor || vendor.photos.length === 0) return;
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      index = Math.min(Math.max(0, photoIndex), vendor.photos.length - 1);
      title.textContent = vendor.name;
      meta.textContent = `${vendor.city} • ${vendor.category} • ${powerLabel(vendor.power)} • ${vendor.table}`;
      renderPhoto();
      renderBooking();
      el.hidden = false;
      closeBtn.focus();
    },
    close() {
      el.hidden = true;
      vendor = undefined;
      returnFocus?.focus();
    },
  };

  closeBtn.addEventListener('click', gallery.close);
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  thumbs.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-thumb]');
    if (!t) return;
    index = Number(t.dataset.thumb);
    renderPhoto();
  });
  book.addEventListener('click', () => {
    if (!vendor) return;
    const nowBooked = toggleBooking(store, vendor.id);
    toast(nowBooked ? `הזמנה נשלחה אל "${vendor.name}" ליריד "${store.get().activeEvent.title}"` : `ההזמנה של "${vendor.name}" בוטלה`);
  });
  el.addEventListener('click', (e) => {
    if (e.target === el) gallery.close();
  });
  document.addEventListener('keydown', (e) => {
    if (el.hidden) return;
    // Right-to-left: the left arrow moves forward
    if (e.key === 'ArrowLeft') step(1);
    else if (e.key === 'ArrowRight') step(-1);
    else if (e.key === 'Escape') gallery.close();
  });
  store.subscribe((s, p) => {
    if (s.bookedIds !== p.bookedIds) renderBooking();
  });

  return gallery;
}
