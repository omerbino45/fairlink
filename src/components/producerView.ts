import { CATEGORIES, POWER_NEEDS, PRICE_RANGES, REGIONS, isCategory, isPowerNeedId, isPriceRangeId, isRegion } from '../data/constants';
import { asOptions, fillSelect, html, idOptions } from '../lib/dom';
import { filterVendors } from '../lib/filters';
import { clearFilters, findVendor, setFilter, toggleBooking, type AppStore } from '../state/appStore';
import type { Filters } from '../types';
import type { ShowToast } from './toast';
import { vendorCardHTML } from './vendorCard';

interface ProducerViewOptions {
  toast: ShowToast;
  onOpenGallery: (vendorId: number, photoIndex: number) => void;
}

const FILTER_FIELDS = [
  { key: 'region', label: 'אזור גיאוגרפי', options: asOptions(REGIONS), parse: (v: string) => (isRegion(v) ? v : 'all') },
  { key: 'category', label: 'קטגוריית דוכן', options: asOptions(CATEGORIES), parse: (v: string) => (isCategory(v) ? v : 'all') },
  { key: 'price', label: 'טווח מחירי מוצרים', options: idOptions(PRICE_RANGES), parse: (v: string) => (isPriceRangeId(v) ? v : 'all') },
  { key: 'power', label: 'צרכי חשמל', options: idOptions(POWER_NEEDS), parse: (v: string) => (isPowerNeedId(v) ? v : 'all') },
] as const;

/** The fair producer's screen: summary, smart filters and the stall list. */
export function mountProducerView(parent: HTMLElement, store: AppStore, { toast, onOpenGallery }: ProducerViewOptions): void {
  const el = html(`
    <section class="gutter max-w-7xl mx-auto py-6 flex flex-col gap-6">
      <div class="card p-5 sm:p-7 flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">איתור דוכנים מאומתים ליריד שלך</h1>
          <p class="text-slate-600 text-sm sm:text-base max-w-3xl leading-relaxed">סנן עסקים קטנים לפי אזור, קטגוריה, טווח מחירים וצרכי חשמל/שולחן. עיין בעד 5 תמונות מכל דוכן והזמן בלחיצה.</p>
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div class="rounded-2xl bg-amber-50/60 border border-amber-100 p-3 sm:p-4 text-center">
            <div data-stat-available class="tabnums text-xl sm:text-2xl font-extrabold text-brand-teal">0</div>
            <div class="text-[11px] sm:text-xs text-slate-500 font-medium">דוכנים זמינים</div>
          </div>
          <div class="rounded-2xl bg-amber-50/60 border border-amber-100 p-3 sm:p-4 text-center">
            <div class="text-xl sm:text-2xl font-extrabold text-brand-coral">עד 5</div>
            <div class="text-[11px] sm:text-xs text-slate-500 font-medium">תמונות מכל דוכן</div>
          </div>
          <div class="rounded-2xl bg-amber-50/60 border border-amber-100 p-3 sm:p-4 text-center">
            <div class="text-xl sm:text-2xl font-extrabold text-brand-teal">75%~</div>
            <div class="text-[11px] sm:text-xs text-slate-500 font-medium">חיסכון בזמן גיוס</div>
          </div>
        </div>
      </div>

      <div class="card p-5 sm:p-6 flex flex-col gap-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="flex items-center gap-2 font-extrabold text-slate-900">
            <svg class="w-4 h-4 text-brand-teal" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z"/></svg>
            סינון דוכנים חכם
          </h2>
          <button type="button" data-clear class="text-xs font-bold text-brand-teal underline hover:text-brand-tealDark">נקה סינונים</button>
        </div>
        <div data-filters class="grid grid-cols-1 sm:grid-cols-2 gap-4"></div>
        <p data-results class="text-xs text-slate-500"></p>
      </div>

      <div data-grid class="grid grid-cols-1 md:grid-cols-2 gap-5"></div>
      <div data-empty class="bg-white rounded-3xl border border-dashed border-slate-300 p-8 text-center flex flex-col items-center gap-3" hidden>
        <div class="text-4xl" aria-hidden="true">🔍</div>
        <p class="font-bold text-slate-800">לא נמצאו דוכנים שמתאימים לכל הסינונים</p>
        <p class="text-sm text-slate-500">נסה להרחיב את האזור או את טווח המחירים.</p>
        <button type="button" data-clear class="px-4 py-2 rounded-xl bg-brand-teal text-white text-sm font-bold hover:bg-brand-tealDark">נקה סינונים</button>
      </div>
    </section>`);
  parent.append(el);

  const filtersBox = el.querySelector<HTMLElement>('[data-filters]')!;
  const grid = el.querySelector<HTMLElement>('[data-grid]')!;
  const empty = el.querySelector<HTMLElement>('[data-empty]')!;
  const results = el.querySelector<HTMLElement>('[data-results]')!;
  const available = el.querySelector<HTMLElement>('[data-stat-available]')!;

  const selects = new Map<keyof Filters, HTMLSelectElement>();
  for (const field of FILTER_FIELDS) {
    const id = `filter-${field.key}`;
    const label = html<HTMLLabelElement>(`<label class="field-label" for="${id}">${field.label}<select id="${id}" class="field"></select></label>`);
    const select = label.querySelector('select')!;
    fillSelect(select, field.options, true);
    select.addEventListener('change', () => setFilter(store, field.key, field.parse(select.value)));
    selects.set(field.key, select);
    filtersBox.append(label);
  }

  el.querySelectorAll('[data-clear]').forEach((btn) => btn.addEventListener('click', () => clearFilters(store)));

  grid.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const book = target.closest<HTMLElement>('[data-book]');
    if (book) {
      const id = Number(book.dataset.book);
      const vendor = findVendor(store.get(), id);
      if (!vendor) return;
      const nowBooked = toggleBooking(store, id);
      const { activeEvent } = store.get();
      toast(nowBooked ? `הזמנה נשלחה אל "${vendor.name}" ליריד "${activeEvent.title}"` : `ההזמנה של "${vendor.name}" בוטלה`);
      return;
    }
    const photo = target.closest<HTMLElement>('[data-photo]');
    if (photo) onOpenGallery(Number(photo.dataset.photo), Number(photo.dataset.idx));
  });

  const render = () => {
    const { role, vendors, filters, bookedIds, activeEvent } = store.get();
    el.hidden = role !== 'producer';
    for (const [key, select] of selects) select.value = filters[key];
    const list = filterVendors(vendors, filters);
    grid.innerHTML = list.map((v) => vendorCardHTML(v, bookedIds.has(v.id), activeEvent)).join('');
    empty.hidden = list.length > 0;
    available.textContent = String(vendors.length);
    results.textContent = `מוצגים ${list.length} מתוך ${vendors.length} דוכנים`;
  };
  store.subscribe((s, prev) => {
    if (
      s.role !== prev.role ||
      s.vendors !== prev.vendors ||
      s.filters !== prev.filters ||
      s.bookedIds !== prev.bookedIds ||
      s.activeEvent !== prev.activeEvent
    ) {
      render();
    }
  });
  render();
}
