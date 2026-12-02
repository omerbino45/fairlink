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
    <div class="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:gutter sm:py-6" hidden>
      <form class="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-pop p-5 sm:p-7 flex flex-col gap-5" role="dialog" aria-modal="true" aria-labelledby="fair-title" novalidate>
        <div class="flex items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <h3 id="fair-title" class="text-xl font-semibold">פתיחת יריד חדש</h3>
            <p class="text-sm text-ink-muted">הדוכנים יסוננו לפי האזור שתבחרו</p>
          </div>
          <button type="button" data-close class="icon-btn -m-2 text-ink-muted hover:bg-paper hover:text-ink" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <label class="field-label" for="fair-name">שם היריד או האירוע *
          <input id="fair-name" type="text" class="field" placeholder="למשל: פופ-אפ אביב בגן מאיר">
        </label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label class="field-label" for="fair-region">אזור *
            <select id="fair-region" class="field"></select>
          </label>
          <label class="field-label" for="fair-when">תאריך ושעות *
            <input id="fair-when" type="text" class="field" placeholder="שבת 19.12 · 10:00–17:00">
          </label>
        </div>
        <fieldset class="flex flex-col gap-2.5">
          <legend class="text-sm font-semibold text-ink-soft mb-2.5">קטגוריות מבוקשות</legend>
          <div data-cats class="flex flex-wrap gap-2"></div>
        </fieldset>
        <p data-error class="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3" role="alert" hidden></p>
        <div class="flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:gap-3 border-t border-line pt-5">
          <button type="submit" class="btn btn-accent">שמירה והפעלת היריד</button>
          <button type="button" data-cancel class="btn btn-quiet">ביטול</button>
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
        <label for="fair-cat-${i}" class="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border text-sm font-semibold transition-colors border-line-strong bg-white text-ink-soft hover:border-ink-muted has-[:checked]:bg-primary-light has-[:checked]:border-primary has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
          <input id="fair-cat-${i}" type="checkbox" value="${esc(c)}" class="accent-primary w-4 h-4" ${selected.includes(c) ? 'checked' : ''}>${esc(c)}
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
      el.classList.remove('dialog-in');
      void el.offsetWidth;
      el.classList.add('dialog-in');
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
