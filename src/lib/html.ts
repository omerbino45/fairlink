/** HTML templates that escape by default, and small DOM helpers. */

/** Markup that is already safe to put on the page. */
export class Html {
  constructor(readonly text: string) {}
  toString(): string {
    return this.text;
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

function render(value: unknown): string {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(render).join('');
  return escape(String(value));
}

/** html`<b>${name}</b>`: every value is escaped, except other html`` pieces. Lists are joined; null and false vanish. */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Html {
  return new Html(strings.reduce((out, s, i) => out + render(values[i - 1]) + s));
}

/** Marks a fixed string from our own code as safe. Never pass user text. */
export const raw = (markup: string): Html => new Html(markup);

/** An attribute that is either there or not: ${flag(isOff, 'disabled')} */
export const flag = (on: boolean, name: string): Html => raw(on ? name : '');

export function element<T extends HTMLElement = HTMLElement>(markup: Html): T {
  const t = document.createElement('template');
  t.innerHTML = markup.text.trim();
  return t.content.firstElementChild as T;
}

export function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing ${selector}`);
  return el;
}

export const findAll = <T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] => [...root.querySelectorAll<T>(selector)];

/** Listens on a container for events from children that match, including ones added later. */
export function on<K extends keyof HTMLElementEventMap>(
  root: HTMLElement,
  type: K,
  selector: string,
  handler: (el: HTMLElement, event: HTMLElementEventMap[K]) => void,
): void {
  root.addEventListener(type, (event) => {
    const el = (event.target as Element | null)?.closest?.<HTMLElement>(selector);
    if (el && root.contains(el)) handler(el, event);
  });
}

/** Turns http(s) links inside plain text into clickable ones. Punctuation that closes the sentence is not part of the link. */
export function linkify(text: string): Html {
  return html`${text.split(/(https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]])/).map((part, i) =>
    i % 2 ? html`<a class="link" href="${part}" target="_blank" rel="noopener noreferrer">${part}</a>` : part,
  )}`;
}

/** The link if it is a plain web address, otherwise nothing. Adds https:// when it was left out. */
export function webLink(value: string): string {
  const text = value.trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') ? url.href : '';
  } catch {
    return '';
  }
}
