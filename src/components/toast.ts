import { html } from '../lib/dom';

export type ShowToast = (message: string) => void;

/** Short status message in the bottom corner. Returns the function that shows it. */
export function mountToast(parent: HTMLElement, durationMs = 3200): ShowToast {
  const el = html(`
    <div class="fixed z-[60] max-w-xs bg-slate-900 text-white text-sm font-bold rounded-xl shadow-2xl px-4 py-3 flex items-start gap-2"
         style="bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px)); left: calc(1.25rem + env(safe-area-inset-left, 0px));"
         role="status" aria-live="polite" hidden>
      <span aria-hidden="true">🎉</span><span data-text></span>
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
