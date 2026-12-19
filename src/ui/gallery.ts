import { element, find, findAll, html, on } from '../lib/html';
import { icon } from '../lib/icons';
import { ltr } from '../lib/text';
import { addLayer } from './sheet';

/** Full-screen pictures, with arrows, swipes, arrow keys and small pictures below. */
export function openGallery(photos: readonly string[], start: number, title: string, details = ''): void {
  if (!photos.length) return;
  let index = start;
  const el = element(html`
    <div class="gallery" role="dialog" aria-modal="true" aria-label="תמונות של ${title}" tabindex="-1">
      <div class="flex items-center justify-between gap-3 px-4 py-2">
        <span class="heading truncate">${title}</span>
        <span class="flex items-center gap-1 shrink-0"><span data-count class="small nums"></span><button type="button" class="icon-btn" data-close aria-label="סגירה">${icon('close')}</button></span>
      </div>
      <div class="gallery-stage flex-1 min-h-0 flex items-center justify-between">
        <button type="button" class="icon-btn" data-step="-1" aria-label="התמונה הקודמת">${icon('chevronRight')}</button>
        <div class="flex-1 min-w-0 h-full flex items-center justify-center"><img alt=""></div>
        <button type="button" class="icon-btn" data-step="1" aria-label="התמונה הבאה">${icon('chevronLeft')}</button>
      </div>
      <div class="p-4 flex flex-col gap-3">
        <div class="flex gap-2 overflow-x-auto">${photos.map((p, i) => html`<button type="button" class="photo w-14 shrink-0" data-to="${i}" aria-label="תמונה ${i + 1}"><img src="${p}" alt=""></button>`)}</div>
        ${details && html`<p class="small">${details}</p>`}
      </div>
    </div>`);
  const img = find<HTMLImageElement>(el, '.gallery-stage img');

  const show = (i: number) => {
    index = (i + photos.length) % photos.length;
    img.src = photos[index]!;
    img.alt = `${title}, תמונה ${index + 1}`;
    find(el, '[data-count]').textContent = ltr(`${index + 1} / ${photos.length}`);
    findAll(el, '[data-to]').forEach((t, j) => t.classList.toggle('is-off', j !== index));
    findAll(el, '[data-step]').forEach((b) => (b.style.visibility = photos.length < 2 ? 'hidden' : ''));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') show(index + 1); // right-to-left: left is forward
    if (e.key === 'ArrowRight') show(index - 1);
  };
  let from: number | null = null;
  img.parentElement!.addEventListener('touchstart', (e) => (from = e.touches.length === 1 ? e.touches[0]!.clientX : null), { passive: true });
  img.parentElement!.addEventListener('touchend', (e) => {
    const moved = from === null ? 0 : e.changedTouches[0]!.clientX - from;
    from = null;
    if (Math.abs(moved) > 40) show(index + (moved > 0 ? 1 : -1));
  });
  on(el, 'click', '[data-step]', (b) => show(index + Number(b.dataset.step)));
  on(el, 'click', '[data-to]', (b) => show(Number(b.dataset.to)));
  on(el, 'click', '[data-close]', () => layer.close());
  el.addEventListener('keydown', onKey);
  let remove: (() => void) | null = null;
  const layer = {
    close() {
      remove?.();
      remove = null;
    },
  };
  show(start);
  remove = addLayer(el, el, layer);
}
