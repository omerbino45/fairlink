import {
  CATEGORIES,
  MAX_PHOTOS,
  POWER_NEEDS,
  PRICE_RANGES,
  REGIONS,
  isCategory,
  isPowerNeedId,
  isPriceRangeId,
  isRegion,
  priceLabel,
} from '../data/constants';
import { asOptions, esc, fillSelect, html, idOptions } from '../lib/dom';
import { icon } from '../lib/icons';
import { fitToPhotoLimit, resizeImage } from '../lib/photos';
import { missingVendorFields } from '../lib/validation';
import { findVendor, publishVendor, type AppStore } from '../state/appStore';
import type { VendorDraft } from '../types';
import type { ShowToast } from './toast';

const REASONS = [
  ['5 תמונות מהשטח', 'מפיקים רואים את הדוכן, המוצרים והתצוגה כמו שהם באמת.'],
  ['לוגיסטיקה ברורה מראש', 'מציינים אם צריך חשמל ואיזה שולחן, ומקבלים הזמנות לירידים שמתאימים.'],
  ['פנייה ישירה בוואטסאפ', 'בלי לחפש בפוסטים בפייסבוק ובלי לרדוף אחרי מפיקים.'],
] as const;

/** The stall owner's screen: free sign-up form with up to 5 photos, and the stalls they published. */
export function mountVendorView(parent: HTMLElement, store: AppStore, toast: ShowToast): void {
  const el = html(`
    <section class="gutter max-w-6xl mx-auto pt-10 sm:pt-14 pb-16 flex flex-col gap-10">
      <div class="enter grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div class="flex flex-col gap-4">
          <span class="eyebrow">לבעלי דוכנים ועסקים קטנים</span>
          <h1 class="text-[2rem] leading-[1.15] sm:text-5xl sm:leading-[1.1] font-bold">מראים את הדוכן בתמונות ומקבלים הזמנות לירידים</h1>
          <p class="text-ink-soft text-base sm:text-lg max-w-2xl leading-relaxed">פרופיל ב-FairLink הוא בחינם. מעלים עד 5 תמונות של הדוכן, מיקום ומפרט שולחן וחשמל, והדוכן מופיע מיד אצל מפיקי הירידים.</p>
        </div>
        <dl class="grid grid-cols-2 divide-x divide-x-reverse divide-line border-y border-line py-4">
          <div class="flex flex-col gap-1 pl-3">
            <dt class="order-2 text-[13px] text-ink-muted">פרופיל עסק, בלי מנוי</dt>
            <dd class="order-1 tabnums font-display text-3xl font-bold text-ink">0 ₪</dd>
          </div>
          <div class="flex flex-col gap-1 px-3">
            <dt class="order-2 text-[13px] text-ink-muted">בגלריה של כל דוכן</dt>
            <dd class="order-1 font-display text-3xl font-bold text-ink">5 תמונות</dd>
          </div>
        </dl>
      </div>

      <div class="grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <form class="card p-5 sm:p-7 flex flex-col gap-6" novalidate>
          <div class="flex items-start justify-between gap-3">
            <div class="flex flex-col gap-1">
              <h2 class="text-xl sm:text-2xl font-semibold">פרופיל דוכן חדש</h2>
              <p class="text-sm text-ink-muted">הדוכן יופיע מיד ברשימה של מפיק היריד</p>
            </div>
            <span class="chip bg-accent-light text-accent-dark shrink-0">כדקה למילוי</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
            <label class="field-label" for="v-name">שם העסק או הדוכן *
              <input id="v-name" type="text" class="field" placeholder="למשל: סטודיו תכשיטי גלי" autocomplete="organization">
            </label>
            <div class="field-label">
              <label for="v-region">אזור ויישוב *</label>
              <div class="grid grid-cols-[1.4fr_1fr] gap-2">
                <select id="v-region" class="field"></select>
                <input id="v-city" type="text" class="field" aria-label="עיר" placeholder="עיר" autocomplete="address-level2">
              </div>
            </div>
            <label class="field-label" for="v-category">קטגוריה *
              <select id="v-category" class="field"></select>
            </label>
            <label class="field-label" for="v-price">טווח מחירי מוצרים *
              <select id="v-price" class="field"></select>
            </label>
            <label class="field-label" for="v-table">מפרט שולחן ותצוגה *
              <input id="v-table" type="text" class="field" value="שולחן 2 מ' + מפת פשתן">
            </label>
            <label class="field-label" for="v-power">צורך בחשמל *
              <select id="v-power" class="field"></select>
            </label>
            <label class="field-label" for="v-phone">מספר וואטסאפ, בלי מקף
              <input id="v-phone" type="tel" inputmode="numeric" dir="ltr" class="field text-right tabnums" value="972501234567" autocomplete="tel">
            </label>
            <label class="field-label" for="v-desc">תיאור הדוכן *
              <input id="v-desc" type="text" class="field" placeholder="מה מוכרים ואיך נראית התצוגה?">
            </label>
            <div class="sm:col-span-2 flex flex-col gap-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-semibold text-ink-soft">תמונות הדוכן, עד ${MAX_PHOTOS} *</span>
                <span data-photo-count dir="ltr" class="tabnums chip bg-paper text-ink-muted"></span>
              </div>
              <div data-photo-slots class="grid grid-cols-3 sm:grid-cols-5 gap-2"></div>
              <input id="v-photos" type="file" accept="image/*" multiple class="sr-only" aria-label="בחירת תמונות לדוכן">
              <p class="text-[13px] text-ink-muted">אפשר לבחור כמה תמונות יחד. הראשונה תהיה תמונת השער.</p>
            </div>
          </div>
          <p data-error class="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3" role="alert" hidden></p>
          <div class="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <button type="submit" class="btn btn-accent">פרסום הדוכן בחינם</button>
            <span class="text-[13px] text-ink-muted">אפשר לעדכן אחר כך</span>
          </div>
        </form>

        <div class="flex flex-col gap-6 lg:sticky lg:top-24">
          <div class="card p-5 flex flex-col gap-4">
            <div class="flex items-center justify-between">
              <h2 class="text-base font-semibold">הדוכנים שלי</h2>
              <span data-my-count class="tabnums min-w-[1.75rem] h-7 px-2 rounded-lg bg-paper text-ink text-sm font-bold inline-flex items-center justify-center">0</span>
            </div>
            <p data-my-empty class="text-sm text-ink-muted leading-relaxed">עוד אין כאן דוכנים. אחרי הפרסום הדוכן יופיע כאן, ותוכלו לראות אם הוזמן.</p>
            <ul data-my-list class="flex flex-col gap-2"></ul>
          </div>

          <div class="flex flex-col gap-4 px-1">
            <h2 class="text-base font-semibold">למה בעלי דוכנים בוחרים ב-FairLink</h2>
            <ol class="flex flex-col gap-4">
              ${REASONS.map(
                ([title, text], i) =>
                  `<li class="flex items-start gap-3"><span class="shrink-0 w-7 h-7 rounded-full bg-primary-light text-primary-dark text-sm font-bold flex items-center justify-center tabnums">${i + 1}</span><span class="text-[15px] text-ink-soft leading-relaxed"><strong class="block text-ink font-semibold">${title}</strong>${text}</span></li>`,
              ).join('')}
            </ol>
          </div>
        </div>
      </div>
    </section>`);
  parent.append(el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const form = q<HTMLFormElement>('form');
  const fields = {
    name: q<HTMLInputElement>('#v-name'),
    region: q<HTMLSelectElement>('#v-region'),
    city: q<HTMLInputElement>('#v-city'),
    category: q<HTMLSelectElement>('#v-category'),
    price: q<HTMLSelectElement>('#v-price'),
    table: q<HTMLInputElement>('#v-table'),
    power: q<HTMLSelectElement>('#v-power'),
    phone: q<HTMLInputElement>('#v-phone'),
    desc: q<HTMLInputElement>('#v-desc'),
    photos: q<HTMLInputElement>('#v-photos'),
  };
  const slots = q('[data-photo-slots]');
  const photoCount = q('[data-photo-count]');
  const error = q('[data-error]');

  fillSelect(fields.region, asOptions(REGIONS));
  fillSelect(fields.category, asOptions(CATEGORIES));
  fillSelect(fields.price, idOptions(PRICE_RANGES));
  fields.price.value = 'mid';
  fillSelect(fields.power, idOptions(POWER_NEEDS));

  /* ---------- Photos: local to the form until the stall is published ---------- */
  let photos: string[] = [];

  const renderSlots = () => {
    photoCount.textContent = `${photos.length} / ${MAX_PHOTOS}`;
    const tiles = photos.map(
      (src, i) => `
        <div class="relative aspect-square rounded-xl overflow-hidden bg-line ${i === 0 ? 'ring-2 ring-primary ring-offset-2' : ''}">
          <img src="${esc(src)}" alt="תמונה ${i + 1}${i === 0 ? ' (תמונת שער)' : ''}" class="w-full h-full object-cover">
          <button type="button" data-remove="${i}" class="absolute top-1 left-1 w-9 h-9 rounded-full bg-ink/70 hover:bg-ink text-white flex items-center justify-center transition-colors" aria-label="הסרת תמונה ${i + 1}">${icon('close', 'w-4 h-4')}</button>
        </div>`,
    );
    if (photos.length < MAX_PHOTOS) {
      tiles.push(
        `<label for="v-photos" class="aspect-square rounded-xl border-2 border-dashed border-line-strong hover:border-primary hover:bg-primary-light/60 text-ink-muted hover:text-primary-dark flex flex-col items-center justify-center gap-1.5 text-sm font-semibold transition-colors">${icon('image', 'w-6 h-6')}הוספת תמונה</label>`,
      );
    }
    slots.innerHTML = tiles.join('');
  };

  slots.addEventListener('click', (e) => {
    const remove = (e.target as HTMLElement).closest<HTMLElement>('[data-remove]');
    if (!remove) return;
    photos.splice(Number(remove.dataset.remove), 1);
    renderSlots();
  });

  fields.photos.addEventListener('change', async () => {
    const picked = [...(fields.photos.files ?? [])].filter((f) => f.type.startsWith('image/'));
    fields.photos.value = '';
    const { accepted, skipped } = fitToPhotoLimit(photos.length, picked);
    const results = await Promise.allSettled(accepted.map((file) => resizeImage(file)));
    let failed = 0;
    for (const r of results) {
      if (r.status === 'fulfilled') photos.push(r.value);
      else failed += 1;
    }
    renderSlots();
    if (skipped > 0) toast(`אפשר עד ${MAX_PHOTOS} תמונות לדוכן – נוספו ${accepted.length - failed} הראשונות`);
    else if (failed > 0) toast(`${failed} קבצים לא נפתחו. נסה תמונת JPG או PNG`);
  });

  /* ---------- Submit ---------- */
  const readDraft = (): VendorDraft => ({
    name: fields.name.value,
    region: isRegion(fields.region.value) ? fields.region.value : REGIONS[0],
    city: fields.city.value,
    category: isCategory(fields.category.value) ? fields.category.value : CATEGORIES[0],
    price: isPriceRangeId(fields.price.value) ? fields.price.value : 'mid',
    power: isPowerNeedId(fields.power.value) ? fields.power.value : 'no',
    table: fields.table.value,
    phone: fields.phone.value,
    desc: fields.desc.value,
    photos,
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const draft = readDraft();
    const missing = missingVendorFields(draft);
    if (missing.length) {
      error.textContent = `חסרים שדות חובה: ${missing.join(', ')}`;
      error.hidden = false;
      return;
    }
    error.hidden = true;
    const vendor = publishVendor(store, draft);
    photos = [];
    fields.name.value = '';
    fields.desc.value = '';
    fields.city.value = '';
    renderSlots();
    toast(`"${vendor.name}" פורסם בחינם! הוא מופיע עכשיו ראשון ברשימת מפיק היריד`);
  });

  /* ---------- My stalls ---------- */
  const myCount = q('[data-my-count]');
  const myEmpty = q('[data-my-empty]');
  const myList = q('[data-my-list]');

  const renderMine = () => {
    const state = store.get();
    const mine = state.myVendorIds.map((id) => findVendor(state, id)).filter((v) => v !== undefined);
    myCount.textContent = String(mine.length);
    myEmpty.hidden = mine.length > 0;
    myList.innerHTML = mine
      .map((v) => {
        const booked = state.bookedIds.has(v.id);
        return `
          <li class="rounded-xl border border-line p-2.5 flex items-center gap-3">
            ${v.photos[0] ? `<img src="${esc(v.photos[0])}" alt="" class="w-12 h-12 rounded-lg object-cover shrink-0">` : ''}
            <div class="min-w-0 flex-1 flex flex-col gap-1">
              <div class="font-semibold text-sm text-ink truncate">${esc(v.name)}</div>
              <div class="text-[13px] text-ink-muted truncate">${esc(v.category)} · ${esc(v.city)} · ${priceLabel(v.price)}</div>
              <span class="self-start chip h-6 text-xs ${booked ? 'bg-ok-light text-ok' : 'bg-paper text-ink-muted'}">${booked ? `${icon('check', 'w-3.5 h-3.5')}הוזמן ליריד` : 'ממתין להזמנה'}</span>
            </div>
          </li>`;
      })
      .join('');
  };

  const renderVisibility = () => {
    el.hidden = store.get().role !== 'vendor';
  };

  store.subscribe((s, prev) => {
    if (s.role !== prev.role) renderVisibility();
    if (s.myVendorIds !== prev.myVendorIds || s.bookedIds !== prev.bookedIds || s.vendors !== prev.vendors) renderMine();
  });
  renderVisibility();
  renderSlots();
  renderMine();
}
