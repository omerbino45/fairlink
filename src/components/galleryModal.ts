import { CLOSE_ICON, esc, html } from '../lib/dom';
import { icon } from '../lib/icons';
import { findBusiness, type AppStore } from '../state/appStore';
import type { Business } from '../types';
import { businessCategories, focusOnDesktop, modalShell, productPriceText, sizeText } from './ui';

export interface Gallery {
  open(businessId: number, photoIndex?: number): void;
  close(): void;
}

/** Full-size photo viewer for one stall, with next/previous and thumbnails. */
export function mountGallery(parent: HTMLElement, store: AppStore): Gallery {
  const el = html(`
    <div class="overlay z-50 bg-ink/85 backdrop-blur-sm flex justify-center gutter py-6" hidden>
      <div class="my-auto w-full max-w-4xl rounded-3xl overflow-hidden shadow-pop bg-ink text-paper" role="dialog" aria-modal="true" aria-labelledby="gallery-title">
        <div class="flex items-center justify-between gap-3 ps-5 pe-2 py-2">
          <div class="flex items-center gap-3 min-w-0">
            <h3 id="gallery-title" data-title class="font-semibold text-base text-paper truncate"></h3>
            <span data-count dir="ltr" class="tabnums shrink-0 text-[13px] font-semibold text-paper/60"></span>
          </div>
          <button type="button" data-close class="icon-btn shrink-0 text-paper/70 hover:text-paper hover:bg-white/10" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <div class="relative bg-black aspect-[4/3] max-h-[62vh] w-full">
          <img data-img src="" alt="" class="w-full h-full object-contain select-none">
          <button type="button" data-prev class="absolute top-1/2 -translate-y-1/2 right-3 w-11 h-11 rounded-full bg-white/90 text-ink hover:bg-white shadow-lg flex items-center justify-center transition" aria-label="התמונה הקודמת">${icon('chevronRight', 'w-5 h-5')}</button>
          <button type="button" data-next class="absolute top-1/2 -translate-y-1/2 left-3 w-11 h-11 rounded-full bg-white/90 text-ink hover:bg-white shadow-lg flex items-center justify-center transition" aria-label="התמונה הבאה">${icon('chevronLeft', 'w-5 h-5')}</button>
        </div>
        <div class="p-4 sm:p-5 flex flex-col gap-3">
          <div data-thumbs class="flex gap-2 overflow-x-auto"></div>
          <span data-meta class="text-sm text-paper/70"></span>
        </div>
      </div>
    </div>`);
  parent.append(el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const img = q<HTMLImageElement>('[data-img]');
  const prev = q<HTMLButtonElement>('[data-prev]');
  const next = q<HTMLButtonElement>('[data-next]');
  const thumbs = q('[data-thumbs]');
  const closeBtn = q<HTMLButtonElement>('[data-close]');

  let business: Business | undefined;
  let index = 0;
  let returnFocus: HTMLElement | null = null;

  const render = () => {
    if (!business) return;
    const total = business.photos.length;
    img.src = business.photos[index] ?? '';
    img.alt = `${business.name}, תמונה ${index + 1}`;
    q('[data-count]').textContent = `${index + 1} / ${total}`;
    prev.hidden = next.hidden = total < 2;
    thumbs.innerHTML = business.photos
      .map(
        (src, i) =>
          `<button type="button" data-thumb="${i}" aria-current="${i === index}" class="shrink-0 w-[72px] h-[54px] rounded-lg overflow-hidden transition ${i === index ? 'ring-2 ring-paper ring-offset-2 ring-offset-ink' : 'opacity-50 hover:opacity-100'}" aria-label="תמונה ${i + 1}"><img src="${esc(src)}" alt="" class="w-full h-full object-cover"></button>`,
      )
      .join('');
  };

  const step = (delta: number) => {
    if (!business) return;
    const total = business.photos.length;
    index = (index + delta + total) % total;
    render();
  };

  const gallery: Gallery = {
    open(businessId, photoIndex = 0) {
      business = findBusiness(store.get(), businessId);
      if (!business || business.photos.length === 0) return;
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      index = Math.min(Math.max(0, photoIndex), business.photos.length - 1);
      q('[data-title]').textContent = business.name;
      q('[data-meta]').innerHTML = `${esc(business.city || business.region)} · ${esc(businessCategories(business).join(', '))} · דוכן ${sizeText(business.widthCm, business.depthCm)} · ${productPriceText(business)}`;
      render();
      shell.show();
      focusOnDesktop(closeBtn);
    },
    close() {
      shell.close();
    },
  };
  const shell = modalShell(el, () => {
    business = undefined;
    if (returnFocus) focusOnDesktop(returnFocus);
  });

  closeBtn.addEventListener('click', gallery.close);
  prev.addEventListener('click', () => step(-1));
  // Swipe between photos on touch screens (RTL: finger to the right shows the next photo)
  let touchX: number | null = null;
  let touchY = 0;
  const stage = img.parentElement!;
  stage.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    touchX = e.touches.length === 1 && t ? t.clientX : null;
    touchY = e.touches[0]?.clientY ?? 0;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    if (touchX === null || !t) return;
    const dx = t.clientX - touchX;
    const dy = t.clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? 1 : -1);
  });
  next.addEventListener('click', () => step(1));
  thumbs.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-thumb]');
    if (!t) return;
    index = Number(t.dataset.thumb);
    render();
  });
  document.addEventListener('keydown', (e) => {
    if (el.hidden) return;
    // Right-to-left: the left arrow moves forward
    if (e.key === 'ArrowLeft') step(1);
    else if (e.key === 'ArrowRight') step(-1);
  });
  return gallery;
}
