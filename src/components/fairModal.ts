import { CATEGORIES, REGIONS, isCategory } from '../data/constants';
import { deleteFair, saveFair, type FormPhoto } from '../lib/api';
import { israelDate, israelTime, isMultiDay } from '../lib/dates';
import { CLOSE_ICON, esc, html } from '../lib/dom';
import { icon } from '../lib/icons';
import { resizeImage } from '../lib/photos';
import { isValidLink, missingFairFields } from '../lib/validation';
import { setProducerTab, type AppStore } from '../state/appStore';
import type { Fair, FairDraft } from '../types';
import type { ShowToast } from './toast';
import { busy, cityFieldHTML, modalShell, readCity, wireCityField, writeCity } from './ui';

export interface FairModal {
  /** Opens the form empty, or filled for editing one of the user's fairs. */
  open(fair?: Fair): void;
  close(): void;
}

const numOrNull = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))));
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pill =
  'inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border text-[15px] font-bold transition-colors border-line-strong bg-white text-ink-soft hover:border-ink-muted has-[:checked]:bg-primary-light has-[:checked]:border-primary has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary';

/** Form for opening a new fair or editing one: saves it to the database and opens its dashboard. */
export function mountFairModal(parent: HTMLElement, store: AppStore, toast: ShowToast): FairModal {
  const el = html(`
    <div class="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:gutter sm:py-6" hidden>
      <form class="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-t-4xl sm:rounded-3xl shadow-pop flex flex-col" role="dialog" aria-modal="true" aria-labelledby="fair-title" novalidate>
        <div class="awning-edge shrink-0" aria-hidden="true"></div>
        <div class="p-5 sm:p-7 flex flex-col gap-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <h3 id="fair-title" data-heading class="font-display font-normal text-2xl"></h3>
            <p data-sub class="text-sm text-ink-muted"></p>
          </div>
          <button type="button" data-close class="icon-btn -m-2 text-ink-muted hover:bg-paper hover:text-ink" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <label class="field-label" for="fair-name">שם היריד *
          <input id="fair-name" type="text" class="field" placeholder="למשל: פופ-אפ אביב בגן מאיר">
        </label>
        <div class="flex flex-col gap-2">
          <span class="text-sm font-semibold text-ink-soft">תמונת שער <span class="font-normal text-ink-muted">(לא חובה)</span></span>
          <div class="flex items-center gap-3">
            <div data-cover-preview class="w-28 aspect-[4/3] rounded-xl overflow-hidden bg-sand flex items-center justify-center text-ink-muted shrink-0"></div>
            <div class="flex flex-wrap gap-2">
              <label for="fair-cover" class="btn btn-quiet cursor-pointer">${icon('image')}<span data-cover-label>בחירת תמונה</span></label>
              <button type="button" data-cover-clear class="btn btn-quiet" hidden>הסרה</button>
            </div>
            <input id="fair-cover" type="file" accept="image/*" class="sr-only" aria-label="בחירת תמונת שער ליריד">
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${cityFieldHTML('fair')}
          <label class="field-label" for="fair-address">כתובת *
            <input id="fair-address" type="text" class="field" placeholder="רחוב, מתחם או פארק" autocomplete="street-address">
          </label>
        </div>
        <div class="flex flex-col gap-3">
          <div class="grid grid-cols-2 gap-3 sm:gap-4">
            <label class="field-label" for="fair-date">תאריך *
              <input id="fair-date" type="date" class="field tabnums">
            </label>
            <label data-end-date class="field-label" for="fair-date-end" hidden>עד תאריך
              <input id="fair-date-end" type="date" class="field tabnums">
            </label>
          </div>
          <label class="flex items-center gap-3 min-h-[44px] text-[15px] font-bold text-ink cursor-pointer w-fit"><input id="fair-multi" type="checkbox" class="accent-primary w-5 h-5">יריד של כמה ימים</label>
          <div class="grid grid-cols-2 gap-3 sm:gap-4">
            <label class="field-label" for="fair-start">שעת פתיחה *
              <input id="fair-start" type="time" class="field tabnums" value="10:00">
            </label>
            <label class="field-label" for="fair-end">שעת סיום
              <input id="fair-end" type="time" class="field tabnums" value="17:00">
            </label>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <label class="field-label" for="fair-stalls">מספר דוכנים
            <input id="fair-stalls" type="number" min="1" inputmode="numeric" class="field tabnums" placeholder="20">
          </label>
          <label class="field-label" for="fair-price">מחיר לדוכן (₪)
            <input id="fair-price" type="number" min="0" inputmode="numeric" class="field tabnums" placeholder="0 = ללא עלות">
          </label>
          <label class="field-label col-span-2" for="fair-price-note"><span>הערה על המחיר <span class="font-normal text-ink-muted">(לא חובה)</span></span>
            <input id="fair-price-note" type="text" class="field" placeholder="למשל: כולל שולחן, דוכן כפול 250 ₪">
          </label>
        </div>
        <fieldset class="flex flex-col gap-2.5">
          <legend class="text-sm font-semibold text-ink-soft mb-2.5">קטגוריות מבוקשות <span class="font-normal text-ink-muted">(בלי סימון = כולן)</span></legend>
          <div data-cats class="flex flex-wrap gap-2">
            ${CATEGORIES.map((c, i) => `<label for="fair-cat-${i}" class="${pill}"><input id="fair-cat-${i}" type="checkbox" value="${esc(c)}" class="accent-primary w-4 h-4">${esc(c)}</label>`).join('')}
          </div>
        </fieldset>
        <label class="field-label" for="fair-desc">כמה מילים על היריד
          <textarea id="fair-desc" rows="2" class="field py-3 h-auto" placeholder="קהל, אווירה, מה מספקים לדוכנים"></textarea>
        </label>
        <div class="rounded-2xl bg-paper ring-1 ring-inset ring-line p-4 flex flex-col gap-4">
          <p class="text-sm text-ink-soft">מוצג רק לדוכנים שאישרתם:</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="field-label" for="fair-phone">טלפון ליצירת קשר
              <input id="fair-phone" type="tel" dir="ltr" class="field text-right tabnums" placeholder="050-1234567" autocomplete="tel">
            </label>
            <label class="field-label" for="fair-pay">קישור לתשלום (ביט, פייבוקס)
              <input id="fair-pay" type="url" dir="ltr" class="field text-right" placeholder="https://">
            </label>
          </div>
        </div>
        <p data-error class="text-sm font-semibold text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3" role="alert" hidden></p>
        <div class="flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:gap-3 border-t border-line pt-5">
          <button type="submit" data-submit class="btn btn-accent"></button>
          <button type="button" data-cancel class="btn btn-quiet">ביטול</button>
          <button type="button" data-delete class="btn btn-quiet text-red-800 sm:ms-auto" hidden>${icon('close')}מחיקת היריד</button>
        </div>
        </div>
      </form>
    </div>`);
  parent.append(el);

  const form = el.querySelector('form')!;
  const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => el.querySelector<T>(`#${id}`)!;
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const cats = q('[data-cats]');
  const error = q('[data-error]');
  const multi = $('fair-multi');
  wireCityField(form, 'fair');

  let editing: Fair | undefined;
  /** New cover photo to upload (url '' removes it); null keeps the current one. */
  let cover: FormPhoto | null = null;
  let coverUrl = '';

  const renderCover = () => {
    q('[data-cover-preview]').innerHTML = coverUrl ? `<img src="${esc(coverUrl)}" alt="תמונת השער" class="w-full h-full object-cover">` : icon('image', 'w-7 h-7');
    q('[data-cover-label]').textContent = coverUrl ? 'החלפה' : 'בחירת תמונה';
    q('[data-cover-clear]').hidden = !coverUrl;
  };
  $('fair-cover').addEventListener('change', async () => {
    const file = $('fair-cover').files?.[0];
    $('fair-cover').value = '';
    if (!file) return;
    try {
      const url = await resizeImage(file);
      cover = { url, blob: await (await fetch(url)).blob() };
      coverUrl = url;
      renderCover();
    } catch {
      toast('הקובץ לא נפתח. נסו תמונת JPG או PNG');
    }
  });
  q('[data-cover-clear]').addEventListener('click', () => {
    cover = { url: '' };
    coverUrl = '';
    renderCover();
  });

  const syncMulti = () => {
    q('[data-end-date]').hidden = !multi.checked;
    if (multi.checked && !$('fair-date-end').value) $('fair-date-end').value = $('fair-date').value;
  };
  multi.addEventListener('change', syncMulti);
  $('fair-date').addEventListener('change', () => {
    $('fair-date-end').min = $('fair-date').value;
    if ($('fair-date-end').value < $('fair-date').value) $('fair-date-end').value = $('fair-date').value;
  });

  const val = (id: string) => $<HTMLInputElement>(id).value;
  const readDraft = (): FairDraft => {
    const place = readCity(form, 'fair');
    return {
      title: val('fair-name'),
      city: place.city,
      region: place.region,
      address: val('fair-address'),
      startDate: val('fair-date'),
      endDate: multi.checked ? val('fair-date-end') : val('fair-date'),
      startTime: val('fair-start'),
      endTime: val('fair-end'),
      categories: [...cats.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value).filter(isCategory),
      stallCount: numOrNull(val('fair-stalls')),
      stallPrice: numOrNull(val('fair-price')),
      priceNote: val('fair-price-note'),
      description: val('fair-desc'),
      contactPhone: val('fair-phone'),
      paymentLink: val('fair-pay'),
    };
  };

  const fill = (fair: Fair | undefined) => {
    form.reset();
    error.hidden = true;
    const today = new Date();
    $('fair-date').min = isoDay(today);
    if (fair) {
      const priv = store.get().fairPrivate[fair.id];
      $('fair-name').value = fair.title;
      writeCity(form, 'fair', fair.city, fair.region);
      $('fair-address').value = fair.address;
      $('fair-date').value = israelDate(fair.startsAt);
      $('fair-date').min = '';
      multi.checked = isMultiDay(fair.startsAt, fair.endsAt);
      $('fair-date-end').value = fair.endsAt ? israelDate(fair.endsAt) : '';
      $('fair-start').value = israelTime(fair.startsAt);
      $('fair-end').value = fair.endsAt ? israelTime(fair.endsAt) : '';
      $('fair-stalls').value = fair.stallCount === null ? '' : String(fair.stallCount);
      $('fair-price').value = fair.stallPrice === null ? '' : String(fair.stallPrice);
      $('fair-price-note').value = fair.priceNote;
      cats.querySelectorAll<HTMLInputElement>('input').forEach((i) => (i.checked = fair.categories.includes(i.value as never)));
      $<HTMLTextAreaElement>('fair-desc').value = fair.description;
      $('fair-phone').value = priv?.contactPhone ? `+${priv.contactPhone}` : '';
      $('fair-pay').value = priv?.paymentLink ?? '';
    } else {
      writeCity(form, 'fair', '', REGIONS[0]);
      const friday = new Date(today);
      friday.setDate(today.getDate() + ((5 - today.getDay() + 7) % 7 || 7));
      $('fair-date').value = isoDay(friday);
    }
    syncMulti();
    cover = null;
    coverUrl = fair?.coverPhoto ?? '';
    renderCover();
    q('[data-heading]').textContent = fair ? 'עריכת היריד' : 'פתיחת יריד חדש';
    q('[data-sub]').textContent = fair ? 'השינויים מופיעים מיד לכל בעלי הדוכנים' : 'היריד יופיע מיד בלוח הירידים של בעלי הדוכנים';
    q('[data-submit]').textContent = fair ? 'שמירת השינויים' : 'פתיחת היריד';
    q('[data-delete]').hidden = !fair;
  };

  const modal: FairModal = {
    open(fair) {
      editing = fair;
      fill(fair);
      shell.show();
      $('fair-name').focus();
    },
    close() {
      el.hidden = true;
      editing = undefined;
    },
  };
  const shell = modalShell(el, modal.close);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const draft = readDraft();
    const missing = missingFairFields(draft);
    if (!isValidLink(draft.paymentLink)) missing.push('קישור תשלום תקין (מתחיל ב-https)');
    if (missing.length) {
      error.textContent = `חסר: ${missing.join(', ')}`;
      error.hidden = false;
      return;
    }
    const wasEditing = editing;
    try {
      const fair = await busy(q<HTMLButtonElement>('[data-submit]'), () => saveFair(store, draft, cover, wasEditing));
      modal.close();
      setProducerTab(store, 'fairs');
      document.getElementById('producer-panel')?.scrollIntoView({ behavior: 'smooth' });
      toast(wasEditing ? 'היריד עודכן' : `היריד "${fair.title}" נפתח. עכשיו אפשר להזמין דוכנים מהקטלוג.`);
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'השמירה נכשלה';
      error.hidden = false;
    }
  });
  q('[data-delete]').addEventListener('click', async () => {
    const fair = editing;
    if (!fair) return;
    const people = store.get().participations.filter((p) => p.fairId === fair.id && p.status !== 'cancelled').length;
    const warn = people ? `\n${people} בקשות והזמנות של היריד יימחקו גם הן.` : '';
    if (!confirm(`למחוק את "${fair.title}"? אי אפשר לבטל את זה.${warn}`)) return;
    try {
      await busy(q<HTMLButtonElement>('[data-delete]'), () => deleteFair(store, fair.id));
      modal.close();
      toast('היריד נמחק');
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'המחיקה נכשלה';
      error.hidden = false;
    }
  });
  q('[data-close]').addEventListener('click', modal.close);
  q('[data-cancel]').addEventListener('click', modal.close);
  return modal;
}
