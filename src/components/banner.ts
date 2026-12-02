import { html } from '../lib/dom';
import { icon } from '../lib/icons';
import { resetBookings, type AppStore } from '../state/appStore';
import type { ShowToast } from './toast';

/** Producer-only strip with the active fair and how many stalls were booked for it. */
export function mountBanner(parent: HTMLElement, store: AppStore, toast: ShowToast): void {
  const el = html(`
    <div class="bg-ink text-paper">
      <div class="gutter max-w-6xl mx-auto py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm min-w-0">
          <span class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-paper/70">
            <span class="w-2 h-2 rounded-full bg-whatsapp" aria-hidden="true"></span>יריד פעיל
          </span>
          <strong data-title class="font-bold"></strong>
          <span data-meta class="text-paper/70"></span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="inline-flex items-center gap-2 text-sm font-semibold">
            דוכנים שהוזמנו
            <span data-count class="tabnums min-w-[1.75rem] h-7 px-2 rounded-lg bg-accent text-white text-sm font-bold inline-flex items-center justify-center">0</span>
          </span>
          <button type="button" data-reset class="icon-btn text-paper/70 hover:text-paper hover:bg-white/10" aria-label="איפוס כל ההזמנות" title="איפוס הזמנות" hidden>${icon('reset')}</button>
        </div>
      </div>
    </div>`);
  parent.append(el);

  const title = el.querySelector<HTMLElement>('[data-title]')!;
  const meta = el.querySelector<HTMLElement>('[data-meta]')!;
  const count = el.querySelector<HTMLElement>('[data-count]')!;
  const reset = el.querySelector<HTMLButtonElement>('[data-reset]')!;

  reset.addEventListener('click', () => {
    resetBookings(store);
    toast('כל ההזמנות אופסו');
  });

  const render = () => {
    const { role, activeEvent, bookedIds } = store.get();
    el.hidden = role !== 'producer';
    title.textContent = activeEvent.title;
    const wanted = activeEvent.categories.length ? ` · מבוקש: ${activeEvent.categories.join(', ')}` : '';
    meta.textContent = `${activeEvent.region} · ${activeEvent.when}${wanted}`;
    count.textContent = String(bookedIds.size);
    reset.hidden = bookedIds.size === 0;
  };
  store.subscribe((s, prev) => {
    if (s.role !== prev.role || s.activeEvent !== prev.activeEvent || s.bookedIds !== prev.bookedIds) render();
  });
  render();
}
