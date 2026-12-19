/** Small building blocks shared by the screens. They only use class names from src/theme/. */
import { coverUrl } from '../domain/covers';
import { FAIR_STATUS, fairState, priceRange } from '../domain/fairs';
import type { Status } from '../domain/participations';
import { looksLike, sizeArt, type Size } from '../domain/sizes';
import type { Fair, Stall, StallType } from '../domain/types';
import { dayText } from '../lib/dates';
import { find, flag, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { Outdated, UserError } from '../lib/supabase';
import { initial, listed } from '../lib/text';
import { catchUp, markStale } from '../nav';
import { showInMiddle } from './motion';
import { closeSheets, sheetIsOpen } from './sheet';
import { clearToast, toast } from './toast';

/* ---------- the top of a screen ---------- */
/** The logo. The theme says which version goes on the header's colour. */
export const WORDMARK = html`<span class="wordmark" role="img" aria-label="FairLink"></span>`;

/** The coloured block with the market, on the main screens. Its colour follows the side the user is on. */
export const hero = (o: { title: string; sub?: string; back?: Html; side?: Html | false }): Html => html`
  <header class="hero">
    ${(o.back || o.side) && html`<div class="hero-top">${o.back ?? html`<span></span>`}${o.side}</div>`}
    <div class="mt-auto"><h1 class="hero-title">${o.title}</h1>${o.sub && html`<p class="hero-sub">${o.sub}</p>`}</div>
  </header>`;

/** "חזרה" goes to wherever the user came from. A link with a name of its own goes to the place it names. */
export const backLink = (path: string, name?: string): Html =>
  name ? html`<a class="back" href="${path}" data-up>${icon('chevronRight')}${name}</a>` : html`<a class="back" href="${path}" data-back>${icon('chevronRight')}חזרה</a>`;
/** The same as a white square on a picture. */
export const backSquare = (path: string): Html => html`<a class="square" href="${path}" data-back aria-label="חזרה">${icon('chevronRight', 'icon icon--l')}</a>`;

export const roleSwitch = (active: 'stall' | 'producer'): Html => html`
  <div class="switch" role="group" aria-label="באיזה צד אני">
    <button type="button" data-role-to="stall" aria-pressed="${String(active === 'stall')}"><span>דוכן</span></button>
    <button type="button" data-role-to="producer" aria-pressed="${String(active === 'producer')}"><span>מפיק</span></button>
  </div>`;

/* ---------- pieces ---------- */
export const avatar = (who: { name: string; logo: string }, cls = ''): Html =>
  html`<span class="avatar ${cls}" aria-hidden="true">${who.logo ? html`<img src="${who.logo}" alt="" loading="lazy">` : initial(who.name)}</span>`;

/** Where something stands, in coloured words. `state` names whose status this is, so a change of status is eased and not swapped. */
export const status = ({ text, tone }: Status | { text: string; tone: string }, state?: number): Html =>
  html`<span class="status ${tone && `status--${tone}`}" ${state !== undefined && html`data-state="${state}"`}>${text}</span>`;
export const newMark = html`<span class="status status--new">חדש</span>`;
export const badge = (n: number): Html | null => (n > 0 ? html`<span class="badge">${n > 99 ? '99+' : n}</span>` : null);

type Art = 'error' | 'no-fairs' | 'no-stalls' | 'no-map' | 'no-messages' | 'no-results' | 'no-spot' | 'history' | 'no-photos';
export const empty = (text: string, action?: Html, art?: Art): Html =>
  html`<div class="empty flex flex-col items-center gap-3">${art && html`<img src="/art/states/${art}.webp" alt="" loading="lazy">`}<p>${text}</p>${action}</div>`;

/** A stall in a list: its first product photo, or its logo, or a letter. */
export const stallPhoto = (s: Pick<Stall, 'name' | 'logo' | 'photos'>, cls = 'w-[3.25rem]'): Html => {
  const url = s.photos[0] ?? s.logo;
  return url ? html`<span class="photo ${cls}"><img src="${url}" alt="" loading="lazy"></span>` : html`<span class="photo photo--letter ${cls}" aria-hidden="true">${initial(s.name)}</span>`;
};

/* ---------- fairs ---------- */
type Pictured = Pick<Fair, 'cover' | 'startDate'> & { startTime?: string | null };
export const fairPicture = (fair: Pictured): Html => html`<img src="${coverUrl(fair)}" alt="" loading="lazy">`;
export const cover = (fair: Pictured, extra?: Html | null | false, cls = ''): Html => html`<div class="cover ${cls}">${fairPicture(fair)}${extra}</div>`;

export const fairStatus = (fair: Fair): Html => status(FAIR_STATUS[fairState(fair)]);
export const dayPlace = (fair: Pick<Fair, 'startDate' | 'endDate' | 'city'>): string => listed(dayText(fair.startDate, fair.endDate), fair.city);

/** A fair as one row with a small picture: where it stands under the place, and an arrow. */
export const fairRow = (fair: Fair, href: string, state?: Html | null, side?: Html | null): Html => html`
  <a class="row" href="${href}">
    <span class="photo w-[5.25rem] h-[4.5rem]">${fairPicture(fair)}</span>
    <span class="flex flex-col min-w-0 flex-1"><span class="heading">${fair.title || 'יריד בלי שם'}</span><span class="small muted">${dayPlace(fair)}</span>${state && html`<span class="small">${state}</span>`}</span>
    ${side}<span class="muted">${icon('chevronLeft')}</span>
  </a>`;

export const priceLine = (fair: Fair): string => {
  const range = priceRange(fair);
  return !range || range === 'חינם' ? range : `${range} לדוכן`;
};

/* ---------- stall sizes ---------- */
const WIDTH: Record<Size, number> = { XS: 46, S: 82, M: 88, L: 88, XL: 108 };
/** The drawing of a size, as wide as it should be next to the other sizes. */
export const sizeDrawing = (t: Pick<StallType, 'code' | 'widthCm' | 'depthCm'> | Size, scale = 1): Html => {
  const size = typeof t === 'string' ? t : looksLike(t);
  return html`<img class="size-art" src="${sizeArt(size)}" alt="" loading="lazy" style="width:${Math.round(WIDTH[size] * scale)}px">`;
};

/* ---------- forms ---------- */
interface FieldOptions {
  name: string;
  label: string;
  /** Another company's logo, before the label. */
  icon?: Html;
  value?: string | number | null;
  hint?: string;
  placeholder?: string;
  type?: 'text' | 'tel' | 'url' | 'date' | 'time' | 'number' | 'textarea';
  required?: boolean;
  max?: number;
  attrs?: Html;
}

export function field(o: FieldOptions): Html {
  const id = `f-${o.name}`;
  const value = o.value ?? '';
  const common = html`id="${id}" name="${o.name}" class="field" ${o.placeholder && html`placeholder="${o.placeholder}"`} ${o.max && html`maxlength="${o.max}"`} ${flag(!!o.required, 'aria-required="true"')} ${o.hint && html`aria-describedby="${id}-hint"`} ${o.attrs}`;
  const control =
    o.type === 'textarea'
      ? html`<textarea ${common}>${value}</textarea>`
      : html`<input type="${o.type ?? 'text'}" ${o.type === 'number' && html`inputmode="decimal" min="0" step="any"`} ${(o.type === 'tel' || o.type === 'url') && html`dir="ltr"`} value="${value}" ${common}>`;
  return html`<div class="flex flex-col gap-1.5 min-w-0">
    <label class="label" for="${id}">${o.icon}${o.label}${!o.required && o.required !== undefined ? html` <span class="hint">לא חובה</span>` : ''}</label>
    ${control}${o.hint && html`<p class="hint" id="${id}-hint">${o.hint}</p>`}
  </div>`;
}

/** Boxes to tick, two in a row. */
export const checks = (name: string, options: readonly string[], chosen: readonly string[], label: string): Html => html`
  <div class="grid grid-cols-2 gap-x-3" role="group" aria-label="${label}">
    ${options.map((o) => html`<label class="check"><input type="checkbox" name="${name}" value="${o}" ${flag(chosen.includes(o), 'checked')}>${o}</label>`)}
  </div>`;

/* ---------- search and filters ---------- */
interface Filter {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
}
const ALL = 'הכול';
const optionList = (f: Filter): Html => html`<option value="">${ALL}</option>${f.options.map((o) => html`<option value="${o.value}" ${flag(o.value === f.value, 'selected')}>${o.label}</option>`)}`;
const chosenLabel = (f: Pick<Filter, 'options' | 'value'>): string => f.options.find((o) => o.value === f.value)?.label ?? ALL;

export const choices = (values: readonly string[]): { value: string; label: string }[] => values.map((v) => ({ value: v, label: v }));

/** The search box with the filters joined under it. */
export const finder = (query: string, placeholder: string, filters: readonly Filter[]): Html => html`
  <div class="finder finder--over">
    <label class="finder-search">${icon('search')}<input type="search" name="query" class="bare w-full min-w-0" value="${query}" placeholder="${placeholder}" aria-label="${placeholder}"></label>
    <div class="finder-cells">${filters.map(
      (f) => html`<label class="finder-cell"><span>${f.label}</span><span data-chosen>${chosenLabel(f)}</span><select name="${f.name}" aria-label="${f.label}" data-filter>${optionList(f)}</select></label>`,
    )}</div>
  </div>`;

/** Keeps `filters` up to date and draws the list again on every change, without loading anything. `set` changes one from outside the box. */
export function mountFinder<F extends object>(root: HTMLElement, filters: F, draw: () => void): { set(next: Partial<F>): void } {
  const show = (select: HTMLSelectElement) => (find(select.parentElement!, '[data-chosen]').textContent = select.selectedOptions[0]?.label ?? ALL);
  on(root, 'input', '[name=query]', (el) => (Object.assign(filters, { query: (el as HTMLInputElement).value }), draw()));
  on(root, 'change', '[data-filter]', (el) => {
    const select = el as HTMLSelectElement;
    Object.assign(filters, { [select.name]: select.value });
    show(select);
    draw();
  });
  return {
    set(next) {
      Object.assign(filters, next);
      find<HTMLInputElement>(root, '[name=query]').value = (filters as { query: string }).query;
      root.querySelectorAll<HTMLSelectElement>('[data-filter]').forEach((s) => ((s.value = String((filters as Record<string, unknown>)[s.name] ?? '')), show(s)));
      draw();
    },
  };
}

export const valueOf = (root: ParentNode, name: string): string => find<HTMLInputElement>(root, `[name="${name}"]`).value.trim();
export const numberOf = (root: ParentNode, name: string): number | null => {
  const v = valueOf(root, name);
  return v === '' || Number.isNaN(Number(v)) ? null : Number(v);
};
export const checkedOf = (root: ParentNode, name: string): string[] =>
  [...root.querySelectorAll<HTMLInputElement>(`[name="${name}"]:checked`)].map((el) => el.value);

/** Marks a field as wrong, moves to it and says why. */
export function complain(root: ParentNode, name: string, message: string): never {
  const el = root.querySelector<HTMLElement>(`[name="${name}"]`);
  if (el) point(el);
  throw new UserError(message);
}
export function point(el: HTMLElement): void {
  el.setAttribute('aria-invalid', 'true');
  el.addEventListener('input', () => el.removeAttribute('aria-invalid'), { once: true });
  showInMiddle(el);
  el.focus({ preventScroll: true });
}

/** Bit and PayBox work with a mobile number only. WhatsApp also works with a landline. */
export const isMobile = (value: string): boolean => /^(05|9725)\d{8}$/.test(value.replace(/\D/g, ''));
export const isPhone = (value: string): boolean => /^(0\d{8,9}|972\d{8,9})$/.test(value.replace(/\D/g, ''));

/* ---------- actions ---------- */
export function showError(error: unknown): void {
  if (!(error instanceof UserError)) console.error(error);
  toast(error instanceof UserError ? error.message : 'משהו השתבש. נסו שוב.');
}

/** Runs an action once: the button does not answer until it ends, and a failure is shown to the user. */
export async function run(button: HTMLElement | null, action: () => unknown): Promise<void> {
  if (button?.getAttribute('aria-busy') === 'true') return;
  button?.setAttribute('aria-busy', 'true');
  clearToast(); // the previous complaint no longer holds
  const b = button instanceof HTMLButtonElement ? button : null; // not disabled, which would throw the keyboard focus out of the sheet
  const spin = setTimeout(() => b?.insertAdjacentHTML('afterbegin', '<span class="spinner" data-spin></span>'), 250);
  try {
    await action();
  } catch (error) {
    showError(error);
    if (error instanceof Outdated) {
      markStale();
      closeSheets();
      catchUp();
    }
  } finally {
    clearTimeout(spin);
    b?.querySelector('[data-spin]')?.remove();
    button?.removeAttribute('aria-busy');
    if (!sheetIsOpen()) catchUp();
  }
}

/** Connects buttons by name: <button data-do="approve" data-id="3"> calls handlers.approve(button). */
export function actions(root: HTMLElement, handlers: Record<string, (el: HTMLElement) => unknown>): void {
  on(root, 'click', '[data-do]', (el, event) => {
    const handler = handlers[el.dataset.do!];
    if (!handler) return;
    event.preventDefault();
    void run(el, () => handler(el));
  });
}

export async function copy(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    throw new UserError('ההעתקה נחסמה בדפדפן.');
  }
}

/** The phone's own share menu, or a copied link where there is none or it is refused (browsers inside other apps). */
export async function share(title: string, path: string): Promise<void> {
  const url = location.origin + path;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      return await navigator.share({ title, url });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return; // the user closed the menu
    }
  }
  await copy(url, 'הקישור הועתק');
}
