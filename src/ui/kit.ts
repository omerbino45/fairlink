/** Small building blocks shared by the screens. They only use class names from src/theme/. */
import { FAIR_STATE_CHIP, fairState, priceRange, whenWhere } from '../domain/fairs';
import type { Chip } from '../domain/participations';
import type { Fair } from '../domain/types';
import { find, flag, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { Outdated, UserError } from '../lib/supabase';
import { initial } from '../lib/text';
import { catchUp, markStale } from '../nav';
import { showInMiddle } from './motion';
import { closeSheets, sheetIsOpen } from './sheet';
import { clearToast, toast } from './toast';

/* ---------- pieces ---------- */
export const avatar = (who: { name: string; logo: string }, cls = ''): Html =>
  html`<span class="avatar ${cls}" aria-hidden="true">${who.logo ? html`<img src="${who.logo}" alt="" loading="lazy">` : initial(who.name)}</span>`;

/** `state` names whose status this is, so a change of status is eased and not swapped. */
export const chip = ({ text, tone }: Chip | { text: string; tone: string }, state?: number): Html =>
  html`<span class="chip ${tone && `chip--${tone}`}" ${state !== undefined && html`data-state="${state}"`}>${text}</span>`;
export const newChip = html`<span class="chip chip--new">חדש</span>`;
export const sampleChip = html`<span class="chip">דוגמה</span>`;
export const badge = (n: number): Html | null => (n > 0 ? html`<span class="badge nums">${n > 99 ? '99+' : n}</span>` : null);

export const empty = (text: string, action?: Html): Html => html`<div class="empty flex flex-col items-center gap-3"><p>${text}</p>${action}</div>`;
/** "חזרה" goes to wherever the user came from. A link with a name of its own goes to the place it names. */
export const backLink = (path: string, name?: string): Html =>
  name ? html`<a class="back" href="${path}" data-up>${icon('chevronRight')}${name}</a>` : html`<a class="back" href="${path}" data-back>${icon('chevronRight')}חזרה</a>`;

/** Drawn in the theme's own colours when a fair has no picture. */
export const coverArt = html`<svg viewBox="0 0 160 90" width="100%" height="100%" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path class="art-line" d="M0 8q40 20 80 6t80 2" fill="none" stroke-width=".6"/>
  <path class="art-1" d="m16 13 8 1.500-4.500 6zM130 14l8-1-3.500 6.500zM112 90l24-40 24 40z"/><path class="art-3" d="m48 18 8-.500-3.500 7zM58 90l22-34 22 34z"/><path class="art-2" d="m92 13 8-1-3.500 7zM4 90l24-42 24 42z"/>
</svg>`;
export const cover = (url: string, extra?: Html, cls = ''): Html =>
  html`<div class="cover ${cls}">${url ? html`<img src="${url}" alt="" loading="lazy">` : coverArt}${extra}</div>`;

export const fairChip = (fair: Fair): Html => chip(FAIR_STATE_CHIP[fairState(fair)]);

/** A fair as one row with a small picture. */
export const fairRow = (fair: Fair, href: string, side?: Html | null): Html => html`
  <a class="card row" href="${href}">
    <span class="photo w-14 shrink-0">${fair.cover ? html`<img src="${fair.cover}" alt="" loading="lazy">` : coverArt}</span>
    <span class="flex flex-col min-w-0 flex-1"><span class="heading">${fair.title || 'יריד בלי שם'}</span><span class="small muted">${whenWhere(fair)}</span></span>
    ${side}
  </a>`;

export const priceLine = (fair: Fair): string => {
  const range = priceRange(fair);
  return !range || range === 'חינם' ? range : `${range} לדוכן`;
};

export const roleSwitch = (active: 'stall' | 'producer'): Html => html`
  <div class="seg" role="group" aria-label="באיזה צד אני">
    <button type="button" data-role-to="stall" aria-pressed="${String(active === 'stall')}">דוכן</button>
    <button type="button" data-role-to="producer" aria-pressed="${String(active === 'producer')}">מפיק</button>
  </div>`;

/* ---------- forms ---------- */
interface FieldOptions {
  name: string;
  label: string;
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
    <label class="label" for="${id}">${o.label}${!o.required && o.required !== undefined ? html` <span class="hint">(לא חובה)</span>` : ''}</label>
    ${control}${o.hint && html`<p class="hint" id="${id}-hint">${o.hint}</p>`}
  </div>`;
}

export const pillChecks = (name: string, options: readonly string[], chosen: readonly string[], label: string): Html => html`
  <div class="flex flex-wrap gap-2" role="group" aria-label="${label}">
    ${options.map((o) => html`<label class="pill"><input type="checkbox" class="sr-only" name="${name}" value="${o}" ${flag(chosen.includes(o), 'checked')}>${o}</label>`)}
  </div>`;

export const pillSelect = (name: string, label: string, options: readonly { value: string; label: string }[], value: string): Html => html`
  <select class="pill pill-select ${value && 'is-set'}" name="${name}" aria-label="${label}">
    <option value="">${label}</option>${options.map((o) => html`<option value="${o.value}" ${flag(o.value === value, 'selected')}>${o.label}</option>`)}
  </select>`;

export const choices = (values: readonly string[]): { value: string; label: string }[] => values.map((v) => ({ value: v, label: v }));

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
