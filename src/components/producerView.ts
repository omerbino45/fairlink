import { CATEGORIES, POWER_NEEDS, PRICE_RANGES, REGIONS, isCategory, isPowerNeedId, isPriceRangeId, isRegion } from '../data/constants';
import { asOptions, fillSelect, html, idOptions } from '../lib/dom';
import { filterVendors } from '../lib/filters';
import { icon } from '../lib/icons';
import { clearFilters, findVendor, setFilter, toggleBooking, type AppStore } from '../state/appStore';
import type { Filters } from '../types';
import type { ShowToast } from './toast';
import { vendorCardHTML } from './vendorCard';

interface ProducerViewOptions {
  toast: ShowToast;
  onOpenGallery: (vendorId: number, photoIndex: number) => void;
}

const FILTER_FIELDS = [
  { key: 'region', label: 'אזור', options: asOptions(REGIONS), parse: (v: string) => (isRegion(v) ? v : 'all') },
  { key: 'category', label: 'קטגוריה', options: asOptions(CATEGORIES), parse: (v: string) => (isCategory(v) ? v : 'all') },
  { key: 'price', label: 'טווח מחירים', options: idOptions(PRICE_RANGES), parse: (v: string) => (isPriceRangeId(v) ? v : 'all') },
  { key: 'power', label: 'חשמל', options: idOptions(POWER_NEEDS), parse: (v: string) => (isPowerNeedId(v) ? v : 'all') },
] as const;

/** The fair producer's screen: summary, smart filters and the stall list. */
export function mountProducerView(parent: HTMLElement, store: AppStore, { toast, onOpenGallery }: ProducerViewOptions): void {
  const el = html(`
    <section class="gutter max-w-6xl mx-auto pt-10 sm:pt-14 pb-16 flex flex-col gap-8">
      <div class="enter grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div class="flex flex-col gap-4">
          <span class="eyebrow">למפיקי ירידים</span>
          <h1 class="text-[2rem] leading-[1.15] sm:text-5xl sm:leading-[1.1] font-bold">דוכנים מאומתים ליריד שלך, עם תמונות מהשטח</h1>
          <p class="text-ink-soft text-base sm:text-lg max-w-2xl leading-relaxed">מסננים לפי אזור, קטגוריה, מחיר וחשמל, רואים עד 5 תמונות מכל דוכן ומזמינים בלחיצה אחת.</p>
        </div>
        <dl class="grid grid-cols-3 divide-x divide-x-reverse divide-line border-y border-line py-4">
          <div class="flex flex-col gap-1 px-3 first:pr-0">
            <dt class="order-2 text-[13px] text-ink-muted">דוכנים זמינים</dt>
            <dd data-stat-available class="order-1 tabnums font-display text-3xl font-bold text-ink">0</dd>
          </div>
          <div class="flex flex-col gap-1 px-3">
            <dt class="order-2 text-[13px] text-ink-muted">תמונות מכל דוכן</dt>
            <dd class="order-1 font-display text-3xl font-bold text-ink">עד 5</dd>
          </div>
          <div class="flex flex-col gap-1 px-3">
            <dt class="order-2 text-[13px] text-ink-muted">חיסכון בזמן גיוס</dt>
            <dd class="order-1 tabnums font-display text-3xl font-bold text-ink" dir="ltr">~75%</dd>
          </div>
        </dl>
      </div>

      <div class="card p-4 sm:p-5 flex flex-col gap-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="flex items-center gap-2 text-base font-semibold">${icon('filter', 'icon text-primary')}סינון דוכנים</h2>
          <button type="button" data-clear class="link">ניקוי סינונים</button>
        </div>
        <div data-filters class="grid grid-cols-2 lg:grid-cols-4 gap-3"></div>
      </div>

      <div class="flex flex-col gap-4">
        <p data-results class="text-sm text-ink-muted" aria-live="polite"></p>
        <div data-grid class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"></div>
        <div data-empty class="card border-dashed p-10 text-center flex flex-col items-center gap-3" hidden>
          <span class="w-12 h-12 rounded-full bg-paper text-ink-muted flex items-center justify-center">${icon('search', 'w-6 h-6')}</span>
          <p class="font-display text-lg font-semibold">אין דוכנים שמתאימים לכל הסינונים</p>
          <p class="text-ink-muted">אפשר להרחיב את האזור או את טווח המחירים.</p>
          <button type="button" data-clear class="btn btn-primary mt-2">ניקוי סינונים</button>
        </div>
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
    grid.hidden = list.length === 0;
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
