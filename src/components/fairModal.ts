import { CATEGORIES, REGIONS, isCategory, isRegion } from '../data/constants';
import { createFair } from '../lib/api';
import { CLOSE_ICON, asOptions, esc, fillSelect, html } from '../lib/dom';
import { isValidLink, missingFairFields } from '../lib/validation';
import { setProducerTab, type AppStore } from '../state/appStore';
import type { FairDraft } from '../types';
import type { ShowToast } from './toast';
import { busy, modalShell } from './ui';

export interface FairModal {
  open(): void;
  close(): void;
}

const numOrNull = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))));
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "פתיחת יריד חדש" form: saves the fair to the database and opens its dashboard. */
export function mountFairModal(parent: HTMLElement, store: AppStore, toast: ShowToast): FairModal {
  const el = html(`
    <div class="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:gutter sm:py-6" hidden>
      <form class="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-t-4xl sm:rounded-3xl shadow-pop p-5 sm:p-7 flex flex-col gap-5" role="dialog" aria-modal="true" aria-labelledby="fair-title" novalidate>
        <div class="flex items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <h3 id="fair-title" class="font-display font-normal text-2xl">פתיחת יריד חדש</h3>
            <p class="text-sm text-ink-muted">היריד יופיע מיד בלוח הירידים של בעלי הדוכנים</p>
          </div>
          <button type="button" data-close class="icon-btn -m-2 text-ink-muted hover:bg-paper hover:text-ink" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <label class="field-label" for="fair-name">שם היריד *
          <input id="fair-name" type="text" class="field" placeholder="למשל: פופ-אפ אביב בגן מאיר">
        </label>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label class="field-label" for="fair-region">אזור *
            <select id="fair-region" class="field"></select>
          </label>
          <label class="field-label" for="fair-city">עיר
            <input id="fair-city" type="text" class="field" autocomplete="address-level2">
          </label>
          <label class="field-label" for="fair-address">כתובת *
            <input id="fair-address" type="text" class="field" placeholder="רחוב, מתחם או פארק" autocomplete="street-address">
          </label>
        </div>
        <div class="grid grid-cols-3 gap-3 sm:gap-4">
          <label class="field-label" for="fair-date">תאריך *
            <input id="fair-date" type="date" class="field tabnums">
          </label>
          <label class="field-label" for="fair-start">פתיחה *
            <input id="fair-start" type="time" class="field tabnums" value="10:00">
          </label>
          <label class="field-label" for="fair-end">סיום
            <input id="fair-end" type="time" class="field tabnums" value="17:00">
          </label>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <label class="field-label" for="fair-stalls">מספר דוכנים
            <input id="fair-stalls" type="number" min="1" inputmode="numeric" class="field tabnums" placeholder="20">
          </label>
          <label class="field-label" for="fair-price">מחיר לדוכן (₪)
            <input id="fair-price" type="number" min="0" inputmode="numeric" class="field tabnums" placeholder="0 = ללא עלות">
          </label>
        </div>
        <fieldset class="flex flex-col gap-2.5">
          <legend class="text-sm font-semibold text-ink-soft mb-2.5">קטגוריות מבוקשות</legend>
          <div data-cats class="flex flex-wrap gap-2"></div>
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
          <button type="submit" class="btn btn-accent">פתיחת היריד</button>
          <button type="button" data-cancel class="btn btn-quiet">ביטול</button>
        </div>
      </form>
    </div>`);
  parent.append(el);

  const form = el.querySelector('form')!;
  const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => el.querySelector<T>(`#${id}`)!;
  const cats = el.querySelector<HTMLElement>('[data-cats]')!;
  const error = el.querySelector<HTMLElement>('[data-error]')!;
  fillSelect($<HTMLSelectElement>('fair-region'), asOptions(REGIONS));
  cats.innerHTML = CATEGORIES.map(
    (c, i) => `
      <label for="fair-cat-${i}" class="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border text-[15px] font-bold transition-colors border-line-strong bg-white text-ink-soft hover:border-ink-muted has-[:checked]:bg-primary-light has-[:checked]:border-primary has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
        <input id="fair-cat-${i}" type="checkbox" value="${esc(c)}" class="accent-primary w-4 h-4">${esc(c)}
      </label>`,
  ).join('');

  const val = (id: string) => $<HTMLInputElement>(id).value;
  const readDraft = (): FairDraft => {
    const region = val('fair-region');
    return {
      title: val('fair-name'),
      region: isRegion(region) ? region : REGIONS[0],
      city: val('fair-city'),
      address: val('fair-address'),
      date: val('fair-date'),
      startTime: val('fair-start'),
      endTime: val('fair-end'),
      categories: [...cats.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value).filter(isCategory),
      stallCount: numOrNull(val('fair-stalls')),
      stallPrice: numOrNull(val('fair-price')),
      description: val('fair-desc'),
      contactPhone: val('fair-phone'),
      paymentLink: val('fair-pay'),
    };
  };

  const modal: FairModal = {
    open() {
      form.reset();
      error.hidden = true;
      const today = new Date();
      const friday = new Date(today);
      friday.setDate(today.getDate() + ((5 - today.getDay() + 7) % 7 || 7));
      $('fair-date').value = isoDay(friday);
      $('fair-date').min = isoDay(today);
      shell.show();
      $('fair-name').focus();
    },
    close() {
      el.hidden = true;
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
    try {
      const fair = await busy(form.querySelector<HTMLButtonElement>('[type=submit]'), () => createFair(store, draft));
      modal.close();
      setProducerTab(store, 'fairs');
      document.getElementById('producer-panel')?.scrollIntoView({ behavior: 'smooth' });
      toast(`היריד "${fair.title}" נפתח. עכשיו אפשר להזמין דוכנים מהקטלוג.`);
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'השמירה נכשלה';
      error.hidden = false;
    }
  });
  el.querySelector('[data-close]')!.addEventListener('click', modal.close);
  el.querySelector('[data-cancel]')!.addEventListener('click', modal.close);
  return modal;
}
