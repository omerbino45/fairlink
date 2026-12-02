import { CATEGORIES, REGIONS, isCategory, isRegion } from '../data/constants';
import { CLOSE_ICON, asOptions, esc, fillSelect, html } from '../lib/dom';
import { missingFairFields } from '../lib/validation';
import { DEFAULT_EVENT, openFair, type AppStore } from '../state/appStore';
import type { FairDraft } from '../types';
import type { ShowToast } from './toast';

export interface FairModal {
  open(): void;
  close(): void;
}

/** "פתיחת יריד חדש" form. Saving makes it the active fair. */
export function mountFairModal(parent: HTMLElement, store: AppStore, toast: ShowToast): FairModal {
  const el = html(`
    <div class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center gutter py-6" hidden>
      <form class="w-full max-w-md bg-white rounded-2xl shadow-2xl p-5 sm:p-6 flex flex-col gap-4" role="dialog" aria-modal="true" aria-labelledby="fair-title" novalidate>
        <div class="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 id="fair-title" class="flex items-center gap-2 font-extrabold text-lg text-slate-900"><span class="w-8 h-8 rounded-lg bg-brand-coralLight flex items-center justify-center text-base" aria-hidden="true">🎪</span> פתיחת יריד חדש</h3>
          <button type="button" data-close class="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center" aria-label="סגור">${CLOSE_ICON}</button>
        </div>
        <label class="field-label" for="fair-name">שם היריד / האירוע *
          <input id="fair-name" type="text" class="field" placeholder="למשל: פופ-אפ אביב בגן מאיר">
        </label>
        <div class="grid grid-cols-2 gap-3">
          <label class="field-label" for="fair-region">אזור / עיר *
            <select id="fair-region" class="field"></select>
          </label>
          <label class="field-label" for="fair-when">תאריך ושעות *
            <input id="fair-when" type="text" class="field" placeholder="שבת 19.12 • 10:00–17:00">
          </label>
        </div>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-xs font-bold text-slate-700 mb-1.5">קטגוריות מבוקשות ליריד</legend>
          <div data-cats class="flex flex-wrap gap-2"></div>
        </fieldset>
        <p data-error class="text-sm font-bold text-rose-600" role="alert" hidden></p>
        <div class="flex items-center gap-3 pt-1">
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-brand-coral hover:bg-brand-coralDark text-white text-sm font-extrabold shadow-sm">שמור והפעל יריד</button>
          <button type="button" data-cancel class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold hover:bg-slate-50">ביטול</button>
        </div>
      </form>
    </div>`);
  parent.append(el);

  const form = el.querySelector('form')!;
  const name = el.querySelector<HTMLInputElement>('#fair-name')!;
  const region = el.querySelector<HTMLSelectElement>('#fair-region')!;
  const when = el.querySelector<HTMLInputElement>('#fair-when')!;
  const cats = el.querySelector<HTMLElement>('[data-cats]')!;
  const error = el.querySelector<HTMLElement>('[data-error]')!;
  fillSelect(region, asOptions(REGIONS));

  const renderCategories = (selected: readonly string[]) => {
    cats.innerHTML = CATEGORIES.map(
      (c, i) => `
        <label for="fair-cat-${i}" class="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm font-bold transition border-slate-200 bg-slate-50 text-slate-700 has-[:checked]:bg-brand-tealLight has-[:checked]:border-brand-teal has-[:checked]:text-brand-tealDark">
          <input id="fair-cat-${i}" type="checkbox" value="${esc(c)}" class="accent-brand-teal w-4 h-4" ${selected.includes(c) ? 'checked' : ''}>${esc(c)}
        </label>`,
    ).join('');
  };

  const readDraft = (): FairDraft => ({
    title: name.value,
    region: isRegion(region.value) ? region.value : DEFAULT_EVENT.region,
    when: when.value,
    categories: [...cats.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value).filter(isCategory),
  });

  const modal: FairModal = {
    open() {
      form.reset();
      region.value = DEFAULT_EVENT.region;
      renderCategories(DEFAULT_EVENT.categories);
      error.hidden = true;
      el.hidden = false;
      name.focus();
    },
    close() {
      el.hidden = true;
    },
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const draft = readDraft();
    const missing = missingFairFields(draft);
    if (missing.length) {
      error.textContent = `חסרים שדות חובה: ${missing.join(', ')}`;
      error.hidden = false;
      return;
    }
    openFair(store, draft);
    modal.close();
    window.scrollTo({ top: 0 });
    toast(`היריד "${draft.title.trim()}" נפתח! הדוכנים סוננו לפי ${draft.region}`);
  });
  el.querySelector('[data-close]')!.addEventListener('click', modal.close);
  el.querySelector('[data-cancel]')!.addEventListener('click', modal.close);
  el.addEventListener('click', (e) => {
    if (e.target === el) modal.close();
  });
  document.addEventListener('keydown', (e) => {
    if (!el.hidden && e.key === 'Escape') modal.close();
  });

  return modal;
}
