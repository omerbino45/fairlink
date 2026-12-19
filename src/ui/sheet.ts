import { element, find, html, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { catchUp } from '../nav';
import { run } from './kit';
import { leave } from './motion';
import { clearToast } from './toast';

export interface Sheet {
  el: HTMLElement;
  close(): void;
}
type Layer = Pick<Sheet, 'close'>;
/** Everything that lies over the screen, the top one last: sheets, and the picture viewer. */
let open: Layer[] = [];
export const sheetIsOpen = (): boolean => open.length > 0;
/** A panel is open, or something is being saved. */
export const inTheMiddle = (): boolean => sheetIsOpen() || !!document.querySelector('[aria-busy=true]');
export const isTyping = (): boolean => !!document.activeElement?.matches('input:not([type=checkbox]), textarea, select');
export const closeSheets = (): void => [...open].reverse().forEach((s) => s.close());
export function closeTopSheet(): boolean {
  const top = open.at(-1);
  top?.close();
  return !!top;
}

/** Waits for what a sheet needs. Null when the user has meanwhile moved on, or opened something else. */
export async function forSheet<T>(load: Promise<T>): Promise<T | null> {
  const here = location.pathname;
  const data = await load;
  return location.pathname === here && !open.length ? data : null;
}

/**
 * Puts something over the screen: the keyboard stays inside it, Escape closes it, and the focus returns to where it was.
 * Returns a function that takes it away.
 */
export function addLayer(back: HTMLElement, el: HTMLElement, layer: Layer): () => void {
  const returnTo = document.activeElement as HTMLElement | null;
  const onKey = (e: KeyboardEvent) => {
    if (open.at(-1) !== layer) return;
    if (e.key === 'Escape') layer.close();
    if (e.key !== 'Tab') return;
    const stops = [...el.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select, textarea')].filter((x) => x.offsetParent);
    const [first, last] = [stops[0], stops.at(-1)];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };
  document.addEventListener('keydown', onKey);
  open.push(layer);
  document.documentElement.classList.add('sheet-open');
  document.body.append(back);
  el.focus({ preventScroll: true });
  return () => {
    open = open.filter((s) => s !== layer);
    leave(back);
    document.removeEventListener('keydown', onKey);
    document.documentElement.classList.toggle('sheet-open', open.length > 0);
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    if (!open.length) catchUp();
  };
}

interface SheetOptions {
  sub?: string;
  onClose?: () => void;
  /** The words of the button that closes it. */
  close?: string;
  /** Fills a phone's screen, like a step of its own: a way back with a name, and a button that stays at the bottom. */
  full?: { back: string; foot: Html };
}

/** A panel that slides up over the screen. Closes with the button, the dark area, Escape or a pull down. */
export function openSheet(title: string, body: Html, options: SheetOptions = {}): Sheet {
  clearToast(); // it would lie over the buttons of the sheet
  const back = element(html`
    <div class="sheet-back">
      <div class="sheet-dim"></div>
      <div class="sheet ${options.full && 'sheet--full'} flex flex-col gap-4" role="dialog" aria-modal="true" aria-label="${title}" tabindex="-1">
        ${options.full
          ? html`<div class="flex flex-col gap-2"><button type="button" class="back self-start" data-sheet-close>${icon('chevronRight')}${options.full.back}</button><h2 class="title-l">${title}</h2></div>`
          : html`<div class="sheet-head"><div class="flex items-start justify-between gap-3"><h2 class="title">${title}</h2><button type="button" class="link link--plain shrink-0 -mt-1.5" data-sheet-close>${options.close ?? 'סגירה'}</button></div>
              ${options.sub && html`<p class="muted">${options.sub}</p>`}</div>`}
        ${body}
        ${options.full && html`<div class="sheet-foot">${options.full.foot}</div>`}
      </div>
    </div>`);
  const el = find(back, '.sheet');
  const dim = find(back, '.sheet-dim');
  const sheet: Sheet = {
    el,
    close() {
      if (!open.includes(sheet)) return;
      remove();
      options.onClose?.();
    },
  };
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target === dim || (e.target as Element).closest('[data-sheet-close]')) sheet.close();
  });
  if (!options.full) mountPull(back, el, dim, () => sheet.close());
  const remove = addLayer(back, el, sheet);
  return sheet;
}

/** On a phone the sheet can be pulled down by its title. It stays under the finger, and closes when pulled far or flicked. */
function mountPull(back: HTMLElement, el: HTMLElement, dim: HTMLElement, close: () => void): void {
  const head = find(el, '.sheet-head');
  let pull: { id: number; from: number; height: number; y: number; at: number; speed: number } | null = null;
  head.addEventListener('pointerdown', (e) => {
    const onEdge = el.offsetTop + el.offsetHeight >= back.clientHeight - 1; // not when centred on a wide screen
    if (pull || e.button || !onEdge || (e.target as Element).closest('button')) return;
    const now = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42; // it may still be sliding in
    pull = { id: e.pointerId, from: e.clientY - now, height: el.offsetHeight, y: now, at: e.timeStamp, speed: 0 };
    head.setPointerCapture(e.pointerId);
    back.classList.add('is-held');
    place(now);
  });
  const place = (y: number) => {
    el.style.transform = `translateY(${y > 0 ? y : -10 * (1 - Math.exp(y / 80))}px)`; // upwards it only gives a little
    dim.style.opacity = String(1 - Math.max(0, y) / pull!.height);
  };
  head.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pull?.id) return;
    const y = e.clientY - pull.from;
    const time = e.timeStamp - pull.at;
    if (time > 0) pull.speed = 0.7 * ((y - pull.y) / time) + 0.3 * pull.speed;
    Object.assign(pull, { y, at: e.timeStamp });
    place(y);
  });
  const release = (e: PointerEvent) => {
    if (e.pointerId !== pull?.id) return;
    const { y, height, speed, at } = pull;
    pull = null;
    // From here the theme's transition takes over, starting where the finger left it
    back.classList.remove('is-held');
    el.style.transform = dim.style.opacity = '';
    const flick = e.timeStamp - at < 80 && speed > 0.4; // pixels per millisecond
    if (e.type === 'pointerup' && y > 0 && (flick || y > height * 0.4)) close();
  };
  head.addEventListener('pointerup', release);
  head.addEventListener('pointercancel', release);
}

interface Question {
  title: string;
  text?: string;
  confirm: string;
  tone?: 'main' | 'danger';
  /** Asks for words too. */
  input?: { label: string; required: boolean; placeholder?: string };
  act: (text: string) => Promise<unknown>;
}

/** Asks before doing something, keeps the panel open if it fails, and closes it when it works. */
export function confirmSheet(q: Question): void {
  const sheet = openSheet(
    q.title,
    html`
      ${q.text && html`<p class="prose">${q.text}</p>`}
      ${q.input && html`<label class="flex flex-col gap-1.5"><span class="label">${q.input.label}</span><textarea class="field" name="reason" maxlength="500" placeholder="${q.input.placeholder ?? ''}"></textarea></label>`}
      <p class="error-text" data-error hidden></p>
      <button type="button" class="btn btn--${q.tone ?? 'main'}" data-yes>${q.confirm}</button>`,
  );
  const yes = find<HTMLButtonElement>(sheet.el, '[data-yes]');
  sheet.el.querySelector('textarea')?.addEventListener('input', () => (find(sheet.el, '[data-error]').hidden = true));
  yes.addEventListener('click', () => {
    const text = sheet.el.querySelector('textarea')?.value.trim() ?? '';
    const error = find(sheet.el, '[data-error]');
    error.hidden = !(q.input?.required && !text);
    if (!error.hidden) {
      error.textContent = 'צריך לכתוב כמה מילים.';
      sheet.el.querySelector('textarea')?.focus();
      return;
    }
    void run(yes, async () => {
      await q.act(text);
      sheet.close();
    });
  });
}

/** "לצאת בלי לשמור?" True when the user chose to leave. */
export const askToLeave = (what = 'מה ששינית כאן לא יישמר.'): Promise<boolean> =>
  new Promise((answer) => {
    const sheet = openSheet(
      'לצאת בלי לשמור?',
      html`<p>${what}</p>
        <button type="button" class="btn btn--main" data-stay>להישאר כאן</button>
        <button type="button" class="btn btn--danger" data-leave>לצאת בלי לשמור</button>`,
      { onClose: () => answer(false) }, // also Escape, the dark area and a pull down; after "leave" it changes nothing
    );
    find(sheet.el, '[data-stay]').addEventListener('click', () => sheet.close());
    find(sheet.el, '[data-leave]').addEventListener('click', () => {
      answer(true);
      sheet.close();
    });
  });
