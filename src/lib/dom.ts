/** Small typed helpers for working with the DOM without a framework. */

/** Finds an element by id and fails loudly if the markup is missing it. */
export function byId<T extends HTMLElement = HTMLElement>(id: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(`#${CSS.escape(id)}`);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text before it goes into an HTML template. */
export function esc(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

export interface Option {
  value: string;
  label: string;
}

/** Replaces a <select>'s options, optionally starting with "הכל" (all). */
export function fillSelect(select: HTMLSelectElement, options: readonly Option[], withAll = false): void {
  const all = withAll ? '<option value="all">הכל</option>' : '';
  select.innerHTML = all + options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
}

/** Turns a plain list of labels into select options. */
export function asOptions(values: readonly string[]): Option[] {
  return values.map((value) => ({ value, label: value }));
}

/** Turns {id,label} records into select options. */
export function idOptions(values: readonly { id: string; label: string }[]): Option[] {
  return values.map(({ id, label }) => ({ value: id, label }));
}

/** Parses a template string into a single element. */
export function html<T extends Element = HTMLElement>(markup: string): T {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  const el = template.content.firstElementChild;
  if (!el) throw new Error('Template is empty');
  return el as T;
}

export const CLOSE_ICON =
  '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 6l12 12M18 6L6 18"/></svg>';
