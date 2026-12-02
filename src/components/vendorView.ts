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
import { fitToPhotoLimit, resizeImage } from '../lib/photos';
import { missingVendorFields } from '../lib/validation';
import { findVendor, publishVendor, type AppStore } from '../state/appStore';
import type { VendorDraft } from '../types';
import type { ShowToast } from './toast';

const REASONS = [
  ['עד 5 תמונות שמדברות בעד עצמן:', 'מפיקים רואים את הדוכן, המוצרים והתצוגה כמו שהם באמת – בתמונות שלך מהשטח.'],
  ['שקיפות לוגיסטית מראש:', 'ציין בדיוק אם אתה צריך חשמל או שולחן, כדי לקבל הזמנות לירידים שמתאימים לך.'],
  ['פנייה ישירה לוואטסאפ:', 'בלי ללכת לאיבוד בפוסטים בפייסבוק ובלי לרדוף אחרי מפיקים.'],
] as const;

/** The stall owner's screen: free sign-up form with up to 5 photos, and the stalls they published. */
export function mountVendorView(parent: HTMLElement, store: AppStore, toast: ShowToast): void {
  const el = html(`
    <section class="gutter max-w-7xl mx-auto py-6 flex flex-col gap-6">
      <div class="rounded-3xl bg-gradient-to-l from-slate-900 via-slate-800 to-teal-800 text-white p-6 sm:p-8 shadow-lg flex flex-col gap-5">
        <span class="self-start inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-xs font-bold">✨ הרשמה חינם לעסקים קטנים • ללא דמי מנוי קבועים</span>
        <h1 class="text-2xl sm:text-3xl font-extrabold leading-snug max-w-2xl">הצג את הדוכן שלך בפעולה וקבל הזמנות לירידים איכותיים</h1>
        <p class="text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed">בהתאם למשוב מעסקים קטנים כמוך, פתיחת פרופיל ב-FairLink היא בחינם לחלוטין. הוסף עד 5 תמונות של הדוכן, מיקום ומפרט שולחן/חשמל – והדוכן שלך יופיע מיד למפיקי ירידים.</p>
        <div class="grid grid-cols-2 gap-3">
          <div class="rounded-2xl bg-white/5 border border-white/10 p-4">
            <div class="text-xl sm:text-2xl font-extrabold text-emerald-300">0 ₪ / חודש</div>
            <div class="text-xs text-slate-300">פרופיל עסק חינמי</div>
          </div>
          <div class="rounded-2xl bg-white/5 border border-white/10 p-4">
            <div class="text-xl sm:text-2xl font-extrabold text-amber-300">עד 5 תמונות</div>
            <div class="text-xs text-slate-300">גלריה לכל דוכן</div>
          </div>
        </div>
      </div>

      <form class="card p-5 sm:p-6 flex flex-col gap-5" novalidate>
        <div class="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 class="text-lg sm:text-xl font-extrabold text-slate-900">הוסף פרופיל דוכן חדש (סימולציה חיה)</h2>
            <p class="text-xs text-slate-500">הדוכן שתוסיף יופיע מיד ברשימת הדוכנים של מפיק היריד</p>
          </div>
          <span class="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full bg-brand-coralLight text-brand-coralDark">מהיר • 60 שנ'</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label class="field-label" for="v-name">שם העסק / הדוכן *
            <input id="v-name" type="text" class="field" placeholder="למשל: סטודיו תכשיטי גלי">
          </label>
          <div class="field-label">
            <label for="v-region">אזור ויישוב *</label>
            <div class="grid grid-cols-2 gap-2">
              <select id="v-region" class="field"></select>
              <input id="v-city" type="text" class="field" aria-label="עיר" placeholder="עיר (למשל: רמת גן)">
            </div>
          </div>
          <label class="field-label" for="v-category">קטגוריה *
            <select id="v-category" class="field"></select>
          </label>
          <label class="field-label" for="v-price">טווח מחירי מוצרים *
            <select id="v-price" class="field"></select>
          </label>
          <label class="field-label" for="v-table">מפרט שולחן / תצוגה *
            <input id="v-table" type="text" class="field" value="שולחן 2 מ' + מפת פשתן">
          </label>
          <label class="field-label" for="v-power">צורך בחשמל *
            <select id="v-power" class="field"></select>
          </label>
          <label class="field-label" for="v-phone">מספר וואטסאפ ישיר (ללא מקף)
            <input id="v-phone" type="tel" inputmode="numeric" dir="ltr" class="field text-right" value="972501234567">
          </label>
          <label class="field-label" for="v-desc">תיאור הדוכן *
            <input id="v-desc" type="text" class="field" placeholder="מה מוכרים ואיך נראית התצוגה?">
          </label>
          <div class="sm:col-span-2 flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-700">תמונות הדוכן (עד ${MAX_PHOTOS}) *</span>
              <span data-photo-count dir="ltr" class="tabnums text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600"></span>
            </div>
            <div data-photo-slots class="grid grid-cols-3 sm:grid-cols-5 gap-2"></div>
            <input id="v-photos" type="file" accept="image/*" multiple class="sr-only" aria-label="בחירת תמונות לדוכן">
            <p class="text-[11px] text-slate-500">אפשר לבחור כמה תמונות יחד. התמונה הראשונה תהיה תמונת השער של הדוכן.</p>
          </div>
        </div>
        <p data-error class="text-sm font-bold text-rose-600" role="alert" hidden></p>
        <div>
          <button type="submit" class="px-5 py-3 rounded-xl bg-brand-teal hover:bg-brand-tealDark text-white text-sm font-extrabold shadow-sm transition active:scale-95">פרסם דוכן בחינם למאגר</button>
        </div>
      </form>

      <div class="card p-5 sm:p-6 flex flex-col gap-4">
        <h2 class="font-extrabold text-slate-900">למה בעלי דוכנים בוחרים ב-FairLink?</h2>
        <ol class="flex flex-col gap-3 text-sm text-slate-600">
          ${REASONS.map(
            ([title, text], i) =>
              `<li class="flex items-start gap-3"><span class="shrink-0 w-6 h-6 rounded-full bg-brand-tealLight text-brand-tealDark text-xs font-extrabold flex items-center justify-center">${i + 1}</span><span><strong class="text-slate-900">${title}</strong> ${text}</span></li>`,
          ).join('')}
        </ol>
      </div>

      <div class="rounded-3xl border border-amber-200 bg-amber-50 p-5 sm:p-6 flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <h2 class="font-extrabold text-amber-900">הדוכנים שלי במערכת</h2>
          <span data-my-count class="tabnums min-w-[1.5rem] h-6 px-1.5 rounded-full bg-amber-200 text-amber-900 text-xs font-extrabold inline-flex items-center justify-center">0</span>
        </div>
        <p data-my-empty class="text-xs text-amber-800">עדיין לא הוספת דוכן חדש בטופס. מלא את הפרטים כדי לבדוק הופעה מיידית.</p>
        <ul data-my-list class="flex flex-col gap-2"></ul>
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
        <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          <img src="${esc(src)}" alt="תמונה ${i + 1}" class="w-full h-full object-cover">
          ${i === 0 ? '<span class="absolute bottom-1 right-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-brand-teal text-white">שער</span>' : ''}
          <button type="button" data-remove="${i}" class="absolute top-1 left-1 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-bold flex items-center justify-center" aria-label="הסר תמונה ${i + 1}">✕</button>
        </div>`,
    );
    if (photos.length < MAX_PHOTOS) {
      tiles.push(
        `<label for="v-photos" class="cursor-pointer aspect-square rounded-xl border-2 border-dashed border-slate-300 hover:border-brand-teal hover:bg-brand-tealLight/40 text-slate-500 hover:text-brand-tealDark flex flex-col items-center justify-center gap-1 text-xs font-bold transition"><span class="text-2xl leading-none" aria-hidden="true">+</span>הוסף תמונה</label>`,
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
          <li class="bg-white rounded-xl border border-amber-200 px-3 py-2.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              ${v.photos[0] ? `<img src="${esc(v.photos[0])}" alt="" class="w-10 h-10 rounded-lg object-cover shrink-0">` : ''}
              <div class="min-w-0">
                <div class="font-bold text-sm text-slate-900 truncate">${esc(v.name)}</div>
                <div class="text-xs text-slate-500">${esc(v.category)} • ${esc(v.city)} • ${priceLabel(v.price)} • ${v.photos.length} תמונות</div>
              </div>
            </div>
            <span class="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${booked ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${booked ? '✓ הוזמן ליריד' : 'פורסם • ממתין להזמנה'}</span>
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
