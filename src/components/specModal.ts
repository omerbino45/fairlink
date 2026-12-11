import { CLOSE_ICON, esc, html } from '../lib/dom';
import type { StallSpec } from '../types';
import { busy, focusOnDesktop, modalShell, readSize, sizeFieldsHTML, writeSize } from './ui';

export interface SpecRequest {
  title: string;
  subtitle: string;
  submitLabel: string;
  initial: StallSpec;
  /** Show a message-to-the-organizer field, prefilled with this text; undefined hides it */
  note?: string;
  /** Saves the spec; throw to show the error in the dialog */
  onSubmit: (spec: StallSpec, note: string) => Promise<void>;
}

export interface SpecModal {
  open(req: SpecRequest): void;
  close(): void;
}

/** Asks for the stall a business brings to one fair (size, power) and, when applying, a note to the organizer. */
export function mountSpecModal(parent: HTMLElement): SpecModal {
  const el = html(`
    <div class="overlay z-50 bg-ink/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:gutter sm:py-6" hidden>
      <form data-sheet class="sheet w-full sm:max-w-md bg-white rounded-t-4xl sm:rounded-3xl shadow-pop p-5 sm:p-7 flex flex-col gap-5" role="dialog" aria-modal="true" aria-labelledby="spec-title" novalidate>
        <div class="sheet-head flex items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <h3 id="spec-title" data-title class="font-display font-normal text-2xl"></h3>
            <p data-subtitle class="text-sm text-ink-muted"></p>
          </div>
          <button type="button" data-close class="icon-btn -m-2 text-ink-muted hover:bg-paper hover:text-ink" aria-label="סגירה">${CLOSE_ICON}</button>
        </div>
        <p class="text-[15px] text-ink-soft">גודל הדוכן ליריד הזה. אפשר לשנות אותו בלי לשנות את הפרופיל.</p>
        ${sizeFieldsHTML('spec')}
        <label class="flex items-center gap-3 min-h-[44px] text-[15px] font-bold text-ink cursor-pointer">
          <input id="spec-power" type="checkbox" class="accent-primary w-5 h-5">צריך חיבור לחשמל ביריד הזה
        </label>
        <label data-note-wrap class="field-label" for="spec-note"><span>הודעה למפיק/ה <span class="font-normal text-ink-muted">(לא חובה)</span></span>
          <textarea id="spec-note" rows="2" maxlength="500" class="field py-3 h-auto" placeholder="למשל: אפשר מקום ליד הכניסה? אגיע עם גזיבו משלי"></textarea>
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
  const note = q<HTMLTextAreaElement>('#spec-note');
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
      writeSize(el, 'spec', req.initial.widthCm, req.initial.depthCm);
      power.checked = req.initial.needsPower;
      q('[data-note-wrap]').hidden = req.note === undefined;
      note.value = req.note ?? '';
      error.hidden = true;
      shell.show();
      focusOnDesktop(q<HTMLInputElement>('#spec-w'));
    },
    close() {
      shell.close();
    },
  };
  const shell = modalShell(el, () => {
    current = undefined;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!current) return;
    const spec = { ...readSize(el, 'spec'), needsPower: power.checked };
    if (!(spec.widthCm >= 20 && spec.widthCm <= 2000 && spec.depthCm >= 20 && spec.depthCm <= 2000)) {
      error.textContent = 'רוחב ועומק בין 20 ס״מ ל-20 מטר';
      error.hidden = false;
      return;
    }
    try {
      await busy(submit, () => current!.onSubmit(spec, note.value));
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
