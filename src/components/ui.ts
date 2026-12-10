/** Small pieces of markup and behaviour that several screens share. */
import { dayLabel } from '../data/constants';
import { dayKeyOf, formatDate, formatHours } from '../lib/dates';
import { esc } from '../lib/dom';
import { icon, type IconName } from '../lib/icons';
import type { Fair, Participation, StallSpec } from '../types';

/** Status chip, in words as well as colour. `side` is who is looking at it. */
export function statusChip(p: Participation, side: 'business' | 'producer'): string {
  if (p.status === 'approved') return `<span class="chip bg-ok-light text-ok">${icon('check', 'w-4 h-4')}מאושר</span>`;
  if (p.status === 'declined') return '<span class="chip bg-sand text-ink-muted">נדחה</span>';
  if (p.status === 'cancelled') return '<span class="chip bg-sand text-ink-muted">בוטל</span>';
  const waitingOnMe = (side === 'business') === (p.initiatedBy === 'producer');
  if (waitingOnMe) return `<span class="chip bg-sun-light text-ink">${p.initiatedBy === 'producer' ? 'הזמנה חדשה' : 'בקשה חדשה'}</span>`;
  return `<span class="chip bg-paper text-ink-soft ring-1 ring-inset ring-line">${p.initiatedBy === 'producer' ? 'הזמנה נשלחה' : 'ממתין לאישור'}</span>`;
}

/** True when this side has to answer the participation. */
export function waitsOn(p: Participation, side: 'business' | 'producer'): boolean {
  return p.status === 'pending' && (side === 'business') === (p.initiatedBy === 'producer');
}

export function paymentChip(p: Participation): string {
  if (p.status !== 'approved') return '';
  return p.payment === 'paid'
    ? `<span class="chip bg-ok-light text-ok">${icon('check', 'w-4 h-4')}שולם</span>`
    : '<span class="chip bg-accent-light text-accent-dark">טרם שולם</span>';
}

export function stallSpecText(spec: StallSpec): string {
  return `<span class="tabnums" dir="ltr">${spec.width}×${spec.depth}</span> מ'${spec.needsPower ? ' · עם חשמל' : ''}`;
}

export function priceText(fair: Fair): string {
  if (fair.stallPrice === null) return 'מחיר בתיאום';
  return fair.stallPrice === 0 ? 'ללא עלות' : `${fair.stallPrice} ₪ לדוכן`;
}

/** Date, hours, address and price of a fair as a list. */
export function fairFactsHTML(fair: Fair, cls = 'text-[15px] text-ink-soft'): string {
  const row = (name: IconName, text: string) =>
    `<li class="flex items-start gap-2">${icon(name, 'icon mt-[3px] opacity-70 shrink-0')}<span>${text}</span></li>`;
  const place = [fair.address, fair.city].filter(Boolean).map(esc).join(', ');
  return `<ul class="flex flex-col gap-1.5 ${cls}">
    ${row('calendar', `${esc(formatDate(fair.startsAt))} · <span class="tabnums" dir="ltr">${esc(formatHours(fair.startsAt, fair.endsAt))}</span>`)}
    ${row('pin', place || esc(fair.region))}
    ${row('tag', esc(priceText(fair)))}
  </ul>`;
}

export function dayChip(fair: Fair): string {
  return `<span class="chip bg-white/95 text-ink shadow-sm">${esc(dayLabel(dayKeyOf(fair.startsAt)))}</span>`;
}

/** Tab bar. Buttons carry data-tab; markTabs() styles the active one. */
export function tabsHTML(label: string, tabs: readonly { id: string; label: string; icon: IconName }[]): string {
  return `<div role="tablist" aria-label="${esc(label)}" class="flex gap-1 bg-sand p-1 rounded-2xl ring-1 ring-inset ring-line w-full sm:w-fit">
    ${tabs
      .map(
        (t) =>
          `<button type="button" role="tab" data-tab="${t.id}" class="flex-1 sm:flex-initial whitespace-nowrap min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 rounded-xl text-[14px] sm:text-[15px] font-bold transition duration-200">${icon(t.icon, 'icon hidden sm:block')}<span>${esc(t.label)}</span><span data-badge class="hidden tabnums min-w-[1.4rem] h-[1.4rem] px-1 rounded-full bg-accent text-paper text-[12px] leading-[1.4rem] text-center"></span></button>`,
      )
      .join('')}
  </div>`;
}

export function markTabs(root: HTMLElement, active: string): void {
  root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === active;
    b.setAttribute('aria-selected', String(on));
    b.classList.toggle('bg-ink', on);
    b.classList.toggle('text-paper', on);
    b.classList.toggle('shadow-card', on);
    b.classList.toggle('text-ink-soft', !on);
    b.classList.toggle('hover:bg-white', !on);
  });
}

export function setBadge(root: HTMLElement, tab: string, count: number): void {
  const badge = root.querySelector<HTMLElement>(`[data-tab="${tab}"] [data-badge]`);
  if (!badge) return;
  badge.textContent = String(count);
  badge.classList.toggle('hidden', count === 0);
  badge.setAttribute('aria-label', `${count} ממתינים`);
}

/** Wires Escape / backdrop click to `close` and returns a show() with the entry animation. */
export function modalShell(el: HTMLElement, close: () => void): { show(): void } {
  el.addEventListener('click', (e) => {
    if (e.target === el) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!el.hidden && e.key === 'Escape') close();
  });
  return {
    show() {
      el.hidden = false;
      el.classList.remove('dialog-in');
      void el.offsetWidth;
      el.classList.add('dialog-in');
    },
  };
}

/** Disables a button and shows a spinner while `work` runs. */
export async function busy<T>(button: HTMLButtonElement | null, work: () => Promise<T>): Promise<T> {
  if (!button) return work();
  const before = button.innerHTML;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${before}`;
  try {
    return await work();
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.innerHTML = before;
    }
  }
}

/** Runs an action from a button, toasting the error if it fails. */
export async function attempt(button: HTMLButtonElement | null, toast: (m: string) => void, work: () => Promise<void>): Promise<void> {
  try {
    await busy(button, work);
  } catch (err) {
    toast(err instanceof Error ? err.message : 'הפעולה נכשלה');
  }
}

export const emptyBox = (title: string, text: string, action = '') => `
  <div class="rounded-3xl border-2 border-dashed border-line-strong bg-paper p-10 sm:p-14 text-center flex flex-col items-center gap-3">
    <p class="font-display text-2xl">${title}</p>
    <p class="text-ink-muted max-w-md">${text}</p>
    ${action}
  </div>`;
