import { html } from '../lib/dom';
import { resetBookings, type AppStore } from '../state/appStore';
import type { ShowToast } from './toast';

/** Producer-only strip with the active fair and how many stalls were booked for it. */
export function mountBanner(parent: HTMLElement, store: AppStore, toast: ShowToast): void {
  const el = html(`
    <div class="bg-gradient-to-l from-brand-tealDark via-brand-teal to-teal-700 text-white border-b border-teal-800">
      <div class="gutter max-w-7xl mx-auto py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 text-sm min-w-0">
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold">🎪 יריד פעיל:</span>
          <strong data-title class="font-extrabold"></strong>
          <span data-meta class="text-teal-100 text-xs sm:text-sm"></span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 text-sm font-bold">
            <span>דוכנים שהוזמנו:</span>
            <span data-count class="tabnums min-w-[1.5rem] h-6 px-1.5 rounded-full bg-brand-coral text-white text-xs font-extrabold inline-flex items-center justify-center">0</span>
          </div>
          <button type="button" data-reset class="text-xs underline text-teal-100 hover:text-white" hidden>אפס הזמנות</button>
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
    const wanted = activeEvent.categories.length ? ` • מבוקש: ${activeEvent.categories.join(', ')}` : '';
    meta.textContent = `• ${activeEvent.region} • ${activeEvent.when}${wanted}`;
    count.textContent = String(bookedIds.size);
    reset.hidden = bookedIds.size === 0;
  };
  store.subscribe((s, prev) => {
    if (s.role !== prev.role || s.activeEvent !== prev.activeEvent || s.bookedIds !== prev.bookedIds) render();
  });
  render();
}
