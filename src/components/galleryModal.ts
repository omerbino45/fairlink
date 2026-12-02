import { powerLabel } from '../data/constants';
import { CLOSE_ICON, esc, html } from '../lib/dom';
import { icon } from '../lib/icons';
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
    <div class="fixed inset-0 z-50 bg-ink/80 backdrop-blur-sm flex items-center justify-center gutter py-6" hidden>
      <div class="w-full max-w-3xl rounded-2xl overflow-hidden shadow-pop bg-[#121413] text-paper" role="dialog" aria-modal="true" aria-labelledby="gallery-title">
        <div class="flex items-center justify-between gap-3 ps-5 pe-2 py-2">
          <div class="flex items-center gap-3 min-w-0">
            <h3 id="gallery-title" data-title class="font-semibold text-base text-paper truncate"></h3>
            <span data-count dir="ltr" class="tabnums shrink-0 text-[13px] font-semibold text-paper/60"></span>
          </div>
          <button type="button" data-close class="icon-btn shrink-0 text-paper/70 hover:text-paper hover:bg-white/10" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <div class="relative bg-black aspect-[4/3] max-h-[60vh] w-full">
          <img data-img src="" alt="" class="w-full h-full object-contain select-none">
          <button type="button" data-prev class="absolute top-1/2 -translate-y-1/2 right-3 w-11 h-11 rounded-full bg-white/90 text-ink hover:bg-white shadow-lg flex items-center justify-center transition" aria-label="התמונה הקודמת">${icon('chevronRight', 'w-5 h-5')}</button>
          <button type="button" data-next class="absolute top-1/2 -translate-y-1/2 left-3 w-11 h-11 rounded-full bg-white/90 text-ink hover:bg-white shadow-lg flex items-center justify-center transition" aria-label="התמונה הבאה">${icon('chevronLeft', 'w-5 h-5')}</button>
        </div>
        <div class="p-4 sm:p-5 flex flex-col gap-4">
          <div data-thumbs class="flex gap-2 overflow-x-auto"></div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span data-meta class="text-sm text-paper/70"></span>
            <button type="button" data-book class="btn btn-sm"></button>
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
          `<button type="button" data-thumb="${i}" aria-current="${i === index}" class="shrink-0 w-[72px] h-[54px] rounded-lg overflow-hidden transition ${i === index ? 'ring-2 ring-paper ring-offset-2 ring-offset-[#121413]' : 'opacity-50 hover:opacity-100'}" aria-label="תמונה ${i + 1}"><img src="${esc(src)}" alt="" class="w-full h-full object-cover"></button>`,
      )
      .join('');
  };

  const renderBooking = () => {
    if (!vendor) return;
    const booked = store.get().bookedIds.has(vendor.id);
    book.innerHTML = booked ? `${icon('check')}הוזמן ליריד שלי` : 'הזמנה ליריד שלי';
    book.className = `btn btn-sm ${booked ? 'btn-done' : 'btn-accent'}`;
    book.setAttribute('aria-pressed', String(booked));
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
      meta.textContent = `${vendor.city} · ${vendor.category} · ${powerLabel(vendor.power)} · ${vendor.table}`;
      renderPhoto();
      renderBooking();
      el.hidden = false;
      el.classList.remove('dialog-in');
      void el.offsetWidth;
      el.classList.add('dialog-in');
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
