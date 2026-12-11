/** Small pieces of markup and behaviour that several screens share. */
import { ALL_CITIES, REGIONS, dayLabel, lookupCity, type Region } from '../data/constants';
import { fairDays, formatFairDates, formatHours, isMultiDay } from '../lib/dates';
import { esc } from '../lib/dom';
import { icon, type IconName } from '../lib/icons';
import type { Business, Fair, Participation, StallSpec } from '../types';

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

/** "2×0.8 מ'" when both sides are a metre or more, otherwise "80×60 ס״מ". */
export function sizeText(widthCm: number, depthCm: number): string {
  const metres = widthCm >= 100 && depthCm >= 100;
  const n = (cm: number) => (metres ? String(Number((cm / 100).toFixed(2))) : String(cm));
  return `<span class="tabnums" dir="ltr">${n(widthCm)}×${n(depthCm)}</span> ${metres ? "מ'" : 'ס״מ'}`;
}

export function stallSpecText(spec: StallSpec): string {
  return `${sizeText(spec.widthCm, spec.depthCm)}${spec.needsPower ? ' · עם חשמל' : ''}`;
}

/** "50–200 ₪" or "80 ₪" */
export function productPriceText(b: Pick<Business, 'priceMin' | 'priceMax'>): string {
  return b.priceMin === b.priceMax ? `${b.priceMin} ₪` : `${b.priceMin}–${b.priceMax} ₪`;
}

/** The stall's categories, with the free "other" one last. */
export function businessCategories(b: Pick<Business, 'categories' | 'categoryOther'>): string[] {
  return [...b.categories, ...(b.categoryOther.trim() ? [b.categoryOther.trim()] : [])];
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
    ${row('calendar', `<span class="tabnums">${esc(formatFairDates(fair.startsAt, fair.endsAt))}</span> · <span class="tabnums" dir="ltr">${esc(formatHours(fair.startsAt, fair.endsAt))}</span>${isMultiDay(fair.startsAt, fair.endsAt) ? ' בכל יום' : ''}`)}
    ${row('pin', place || esc(fair.region))}
    ${row('tag', esc(priceText(fair)) + (fair.priceNote ? ` <span class="opacity-75">· ${esc(fair.priceNote)}</span>` : ''))}
  </ul>`;
}

/** "שישי", or "שישי–שבת" for a fair of several days. */
export function dayChip(fair: Fair): string {
  const days = fairDays(fair.startsAt, fair.endsAt);
  const text = days.length > 1 ? `${dayLabel(days[0]!)}–${dayLabel(days[days.length - 1]!)}` : dayLabel(days[0]!);
  return `<span class="chip bg-white/95 text-ink shadow-sm">${esc(text)}</span>`;
}

/* ---------- Form fields shared by the profile, fair and stall-size forms ---------- */

/** Width and depth inputs with one unit picker (metres or centimetres). Read with readSize(). */
export function sizeFieldsHTML(prefix: string): string {
  return `<div class="flex flex-col gap-2">
    <div class="grid grid-cols-[1fr_1fr_auto] gap-3 items-end">
      <label class="field-label" for="${prefix}-w">רוחב
        <input id="${prefix}-w" type="number" min="0" step="any" inputmode="decimal" class="field tabnums">
      </label>
      <label class="field-label" for="${prefix}-d">עומק
        <input id="${prefix}-d" type="number" min="0" step="any" inputmode="decimal" class="field tabnums">
      </label>
      <label class="field-label" for="${prefix}-unit">יחידה
        <select id="${prefix}-unit" class="field"><option value="m">מטר</option><option value="cm">ס״מ</option></select>
      </label>
    </div>
  </div>`;
}

export function writeSize(root: ParentNode, prefix: string, widthCm: number, depthCm: number): void {
  const metres = widthCm >= 100 && depthCm >= 100;
  root.querySelector<HTMLSelectElement>(`#${prefix}-unit`)!.value = metres ? 'm' : 'cm';
  root.querySelector<HTMLInputElement>(`#${prefix}-w`)!.value = String(metres ? widthCm / 100 : widthCm);
  root.querySelector<HTMLInputElement>(`#${prefix}-d`)!.value = String(metres ? depthCm / 100 : depthCm);
}

/** Size in whole centimetres; NaN when a side is empty. */
export function readSize(root: ParentNode, prefix: string): { widthCm: number; depthCm: number } {
  const factor = root.querySelector<HTMLSelectElement>(`#${prefix}-unit`)!.value === 'm' ? 100 : 1;
  const read = (side: string) => {
    const raw = root.querySelector<HTMLInputElement>(`#${prefix}-${side}`)!.value;
    return raw.trim() === '' ? NaN : Math.round(Number(raw) * factor);
  };
  return { widthCm: read('w'), depthCm: read('d') };
}

/** One shared <datalist> of every Israeli locality, added to the page once. */
function ensureCityList(): void {
  if (document.getElementById('city-options')) return;
  const list = document.createElement('datalist');
  list.id = 'city-options';
  list.innerHTML = ALL_CITIES.map((c) => `<option value="${esc(c)}"></option>`).join('');
  document.body.append(list);
}

/** City input with autocomplete. The region fills itself from the city; a region picker shows only for an unknown city. */
export function cityFieldHTML(prefix: string, required = false): string {
  return `<div class="flex flex-col gap-1.5">
    <label class="field-label" for="${prefix}-city">עיר / יישוב${required ? ' *' : ''}
      <input id="${prefix}-city" list="city-options" autocomplete="off" class="field" placeholder="התחילו להקליד, למשל רעננה">
    </label>
    <p data-region-hint class="text-[13px] text-ink-muted min-h-[1.2em]"></p>
    <label data-region-pick class="field-label" for="${prefix}-region" hidden>אזור
      <select id="${prefix}-region" class="field">${REGIONS.map((r) => `<option>${esc(r)}</option>`).join('')}</select>
    </label>
  </div>`;
}

export function wireCityField(root: HTMLElement, prefix: string): void {
  ensureCityList();
  const input = root.querySelector<HTMLInputElement>(`#${prefix}-city`)!;
  const update = () => {
    const known = lookupCity(input.value);
    const hint = root.querySelector<HTMLElement>('[data-region-hint]')!;
    const pick = root.querySelector<HTMLElement>('[data-region-pick]')!;
    if (known) {
      hint.innerHTML = `${icon('pin', 'w-3.5 h-3.5 inline -mt-0.5')} אזור: <b class="text-ink-soft">${esc(known.region)}</b>`;
      root.querySelector<HTMLSelectElement>(`#${prefix}-region`)!.value = known.region;
    } else hint.textContent = input.value.trim() ? 'יישוב שלא ברשימה. בחרו אזור:' : '';
    pick.hidden = !!known || !input.value.trim();
  };
  input.addEventListener('input', update);
  input.addEventListener('change', update);
  (input as HTMLInputElement & { refreshRegion?: () => void }).refreshRegion = update;
}

export function writeCity(root: HTMLElement, prefix: string, city: string, region: Region): void {
  const input = root.querySelector<HTMLInputElement>(`#${prefix}-city`)!;
  input.value = city;
  root.querySelector<HTMLSelectElement>(`#${prefix}-region`)!.value = region;
  input.dispatchEvent(new Event('input'));
}

export function readCity(root: HTMLElement, prefix: string): { city: string; region: Region } {
  return {
    city: root.querySelector<HTMLInputElement>(`#${prefix}-city`)!.value,
    region: root.querySelector<HTMLSelectElement>(`#${prefix}-region`)!.value as Region,
  };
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

let openModals = 0;
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Stops the page behind an open dialog from scrolling (on phones too). */
function lockPageScroll(lock: boolean): void {
  openModals = Math.max(0, openModals + (lock ? 1 : -1));
  document.documentElement.classList.toggle('modal-open', openModals > 0);
}

/** Focuses a field only with a mouse: on phones it would pop the keyboard over the dialog. */
export function focusOnDesktop(target: HTMLElement | null): void {
  if (target && finePointer()) target.focus({ preventScroll: true });
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/**
 * Shows and hides a dialog overlay: Escape, backdrop tap and the phone's back button close it,
 * and the page behind it stays put while it is open. `onClose` runs after it hides.
 */
export function modalShell(el: HTMLElement, onClose: () => void = () => {}): { show(): void; close(): void } {
  let inHistory = false;
  const toTop = () => {
    el.scrollTop = 0;
    el.querySelector<HTMLElement>('[data-sheet]')?.scrollTo(0, 0);
  };
  const hide = () => {
    if (el.hidden) return false;
    toTop(); // Safari keeps a hidden box's scroll position, so reset it before hiding
    el.hidden = true;
    lockPageScroll(false);
    onClose();
    return true;
  };
  const close = () => {
    if (!hide()) return;
    if (inHistory) {
      inHistory = false;
      history.back();
    }
  };
  el.addEventListener('click', (e) => {
    if (e.target === el || (e.target as HTMLElement).hasAttribute('data-backdrop')) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!el.hidden && e.key === 'Escape') close();
  });
  window.addEventListener('popstate', () => {
    if (!inHistory) return;
    inHistory = false;
    hide();
  });
  return {
    show() {
      if (el.hidden) {
        el.hidden = false;
        lockPageScroll(true);
        if (!inHistory) {
          history.pushState({ modal: true }, '');
          inHistory = true;
        }
      }
      toTop();
      el.classList.remove('dialog-in');
      void el.offsetWidth;
      el.classList.add('dialog-in');
    },
    close,
  };
}

/** Disables a button and shows a spinner while `work` runs. */
export async function busy<T>(button: HTMLButtonElement | null, work: () => Promise<T>): Promise<T> {
  if (!button) return work();
  const before = button.innerHTML;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${before}`;
  const whileBusy = button.innerHTML;
  try {
    return await work();
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      // Keep a new label the screen set meanwhile (e.g. "publish" became "save changes")
      if (button.innerHTML === whileBusy) button.innerHTML = before;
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
