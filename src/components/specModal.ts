import { CLOSE_ICON, esc, html } from '../lib/dom';
import type { StallSpec } from '../types';
import { busy, modalShell } from './ui';

export interface SpecRequest {
  title: string;
  subtitle: string;
  submitLabel: string;
  initial: StallSpec;
  /** Saves the spec; throw to show the error in the dialog */
  onSubmit: (spec: StallSpec) => Promise<void>;
}

export interface SpecModal {
  open(req: SpecRequest): void;
  close(): void;
}

/** Asks for the stall a business brings to one fair: width, depth and power. */
export function mountSpecModal(parent: HTMLElement): SpecModal {
  const el = html(`
    <div class="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:gutter sm:py-6" hidden>
      <form class="w-full sm:max-w-md bg-white rounded-t-4xl sm:rounded-3xl shadow-pop p-5 sm:p-7 flex flex-col gap-5" role="dialog" aria-modal="true" aria-labelledby="spec-title" novalidate>
        <div class="flex items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <h3 id="spec-title" data-title class="font-display font-normal text-2xl"></h3>
            <p data-subtitle class="text-sm text-ink-muted"></p>
          </div>
          <button type="button" data-close class="icon-btn -m-2 text-ink-muted hover:bg-paper hover:text-ink" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <p class="text-[15px] text-ink-soft">גודל הדוכן ליריד הזה. אפשר לשנות אותו בלי לשנות את הפרופיל.</p>
        <div class="grid grid-cols-2 gap-4">
          <label class="field-label" for="spec-w">רוחב (מטר)
            <input id="spec-w" type="number" min="0.5" max="10" step="0.1" inputmode="decimal" class="field tabnums">
          </label>
          <label class="field-label" for="spec-d">עומק (מטר)
            <input id="spec-d" type="number" min="0.5" max="10" step="0.1" inputmode="decimal" class="field tabnums">
          </label>
        </div>
        <label class="flex items-center gap-3 min-h-[44px] text-[15px] font-bold text-ink cursor-pointer">
          <input id="spec-power" type="checkbox" class="accent-primary w-5 h-5">צריך חיבור לחשמל ביריד הזה
        </label>
        <p data-error class="text-sm font-semibold text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3" role="alert" hidden></p>
        <div class="flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:gap-3 border-t border-line pt-5">
          <button type="submit" data-submit class="btn btn-accent"></button>
          <button type="button" data-cancel class="btn btn-quiet">ביטול</button>
        </div>
      </form>
    </div>`);
  parent.append(el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const form = q<HTMLFormElement>('form');
  const width = q<HTMLInputElement>('#spec-w');
  const depth = q<HTMLInputElement>('#spec-d');
  const power = q<HTMLInputElement>('#spec-power');
  const error = q('[data-error]');
  const submit = q<HTMLButtonElement>('[data-submit]');
  let current: SpecRequest | undefined;

  const modal: SpecModal = {
    open(req) {
      current = req;
      q('[data-title]').textContent = req.title;
      q('[data-subtitle]').textContent = req.subtitle;
      submit.innerHTML = esc(req.submitLabel);
      width.value = String(req.initial.width);
      depth.value = String(req.initial.depth);
      power.checked = req.initial.needsPower;
      error.hidden = true;
      shell.show();
      width.focus();
    },
    close() {
      el.hidden = true;
      current = undefined;
    },
  };
  const shell = modalShell(el, modal.close);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!current) return;
    const spec = { width: Number(width.value), depth: Number(depth.value), needsPower: power.checked };
    if (!(spec.width > 0 && spec.width <= 10 && spec.depth > 0 && spec.depth <= 10)) {
      error.textContent = 'רוחב ועומק בין 0.5 ל-10 מטר';
      error.hidden = false;
      return;
    }
    try {
      await busy(submit, () => current!.onSubmit(spec));
      modal.close();
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'השמירה נכשלה';
      error.hidden = false;
    }
  });
  q('[data-close]').addEventListener('click', modal.close);
  q('[data-cancel]').addEventListener('click', modal.close);
  return modal;
}
