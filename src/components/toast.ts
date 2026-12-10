import { html } from '../lib/dom';
import { icon } from '../lib/icons';

export type ShowToast = (message: string) => void;

/** Short status message in the bottom corner. Returns the function that shows it. */
export function mountToast(parent: HTMLElement, durationMs = 3200): ShowToast {
  const el = html(`
    <div class="fixed z-[60] max-w-sm bg-ink text-paper text-[15px] font-semibold rounded-2xl shadow-pop ps-3 pe-4 py-3 flex items-start gap-3"
         style="bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px)); left: calc(1.25rem + env(safe-area-inset-left, 0px));"
         role="status" aria-live="polite" hidden>
      <span class="w-6 h-6 rounded-full bg-ok flex items-center justify-center shrink-0 text-white">${icon('check', 'w-4 h-4')}</span><span data-text class="pt-0.5 leading-snug"></span>
    </div>`);
  parent.append(el);
  const text = el.querySelector<HTMLElement>('[data-text]')!;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return (message) => {
    text.textContent = message;
    el.hidden = false;
    el.classList.remove('toast-in');
    void el.offsetWidth; // restart the entry animation
    el.classList.add('toast-in');
    clearTimeout(timer);
    timer = setTimeout(() => {
      el.hidden = true;
    }, durationMs);
  };
}
