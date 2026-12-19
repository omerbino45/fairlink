import { uploadPhoto as upload } from '../api/photos';
import { find, html, on } from '../lib/html';
import { icon } from '../lib/icons';
import { fitToPhotoLimit } from '../lib/photos';
import { showError } from './kit';
import { toast } from './toast';

/** Pictures on their way to the server, on any screen. */
const running = new Set<Promise<string>>();
export const uploading = (): boolean => running.size > 0;
/** Waits for them, so nothing is saved without a picture that was already picked. Fails when one of them failed. */
export const uploadsDone = (): Promise<unknown> => Promise.all(running);

export function pickPhoto(file: File): Promise<string> {
  const one = upload(file);
  running.add(one);
  const done = () => void running.delete(one);
  one.then(done, done);
  return one;
}

interface Options {
  /** The pictures as they are now. Asked every time, because an upload may end after the list changed elsewhere. */
  photos: () => readonly string[];
  max: number;
  /** Runs after every change; the list holds addresses of pictures that are already stored. */
  onChange: (photos: string[]) => void;
  label?: string;
  /** Shown as a link instead of an empty grid, until there is a first picture. */
  start?: string;
  /** The first picture is the main one: mark it, and let a tap on another picture promote it. */
  hasMain?: boolean;
}

/** A grid of pictures with add and remove. Pictures upload as soon as they are picked. */
export function mountPhotoPicker(host: HTMLElement, o: Options): void {
  let waiting = 0;

  const render = () => {
    const photos = o.photos();
    const input = html`<input type="file" accept="image/*" multiple class="sr-only">`;
    if (o.start && !photos.length && !waiting) return void (host.innerHTML = String(html`<label class="link">${o.start}${input}</label>`));
    host.innerHTML = String(html`
      <div class="grid grid-cols-4 gap-2">
        ${photos.map(
          (url, i) => html`<span class="photo">
            ${o.hasMain && i > 0 ? html`<button type="button" class="w-full h-full" data-main="${i}" aria-label="להפוך את תמונה ${i + 1} לראשית"><img src="${url}" alt=""></button>` : html`<img src="${url}" alt="">`}
            <button type="button" class="photo-x" data-remove="${i}" aria-label="הסרת תמונה ${i + 1}">${icon('close', 'icon icon--s')}</button></span>`,
        )}
        ${Array.from({ length: waiting }, () => html`<span class="photo photo--add" aria-label="מעלה תמונה"><span class="spinner"></span></span>`)}
        ${photos.length + waiting < o.max && html`<label class="photo photo--add">${icon('plus')}<span class="sr-only">${o.label ?? 'הוספת תמונות'}</span>${input}</label>`}
      </div>`);
  };
  const change = (next: string[]) => {
    o.onChange(next.slice(0, o.max));
    render();
  };

  on(host, 'click', '[data-remove]', (el) => change(o.photos().filter((_, i) => i !== Number(el.dataset.remove))));
  on(host, 'click', '[data-main]', (el) => {
    const i = Number(el.dataset.main);
    const photos = o.photos();
    change([photos[i]!, ...photos.filter((_, j) => j !== i)]);
  });
  on(host, 'change', 'input[type=file]', (el) => {
    const { accepted, skipped } = fitToPhotoLimit(o.photos().length + waiting, [...((el as HTMLInputElement).files ?? [])], o.max);
    if (skipped) toast(`אפשר עד ${o.max} תמונות. ${skipped} לא נוספו.`);
    waiting += accepted.length;
    render();
    for (const file of accepted)
      pickPhoto(file)
        .then((url) => ((waiting -= 1), change([...o.photos(), url])))
        .catch((error) => ((waiting -= 1), render(), showError(error)));
  });
  render();
}

/** One picture (logo or cover): `preview` draws it, and the button picks or replaces it. */
export function mountSinglePhoto(host: HTMLElement, url: string, preview: (url: string) => unknown, label: string, onChange: (url: string) => void): void {
  let current = url;
  const render = (busy = false) => {
    host.innerHTML = String(html`<div class="flex items-center gap-4">${preview(current)}
      <div class="flex flex-col items-start">
        <label class="link">${busy ? html`<span class="spinner"></span>` : ''}${current ? 'החלפה' : label}<input type="file" accept="image/*" class="sr-only" aria-label="${label}"></label>
        ${current && html`<button type="button" class="link link--danger" data-clear>הסרה</button>`}
      </div></div>`);
  };
  const set = (next: string) => {
    current = next;
    onChange(next);
    render();
  };
  on(host, 'click', '[data-clear]', () => set(''));
  on(host, 'change', 'input[type=file]', () => {
    const file = find<HTMLInputElement>(host, 'input[type=file]').files?.[0];
    if (!file) return;
    render(true);
    pickPhoto(file).then(set, (error) => (render(), showError(error)));
  });
  render();
}
