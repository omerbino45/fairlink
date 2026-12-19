import { element, html } from '../lib/html';
import { leave } from './motion';

let timer: ReturnType<typeof setTimeout> | undefined;
let shown: HTMLElement | null = null;

export function clearToast(): void {
  clearTimeout(timer);
  if (shown) leave(shown);
}

/** A short message at the bottom of the screen. A new one takes the place of the previous one. */
export function toast(message: string): void {
  clearTimeout(timer);
  shown?.remove();
  shown = element(html`<div class="toast" role="status">${message}</div>`);
  document.body.append(shown);
  timer = setTimeout(clearToast, 3500);
}
