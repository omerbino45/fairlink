/** Pictures are asked for before their screen is shown, and kept while the app is open, so a screen and its pictures appear together. */
import { SIZES, sizeArt } from '../domain/sizes';
import { findAll } from '../lib/html';

interface Held {
  picture: HTMLImageElement;
  here: boolean;
}
const held = new Map<string, Held>();
const MOST = 80;
/** About as many as the top of a screen has. The rest come when somebody scrolls to them. */
const TOP = 12;

function hold(src: string): void {
  if (held.has(src)) return;
  const picture = new Image();
  picture.src = src;
  const one: Held = { picture, here: false };
  held.set(src, one);
  if (held.size > MOST) held.delete(held.keys().next().value!);
  picture.decode().then(
    () => (one.here = true),
    () => held.delete(src), // asked for again next time
  );
}

/** A picture that was seen once, for example on a card, is kept too: the page it leads to starts with it. */
export const keepSeenPictures = (): void =>
  document.addEventListener(
    'load',
    ({ target }) => {
      if (!(target instanceof HTMLImageElement)) return;
      const src = target.getAttribute('src') ?? '';
      if (src && !src.startsWith('blob:') && !held.get(src)?.here) hold(src);
    },
    { capture: true },
  );

/** Asks for the pictures at the top of a screen that may be opened soon. */
export function holdPictures(markup: string): void {
  const page = document.createElement('template'); // nothing in a template is loaded or run
  page.innerHTML = markup;
  for (const img of [...page.content.querySelectorAll('img[src]')].slice(0, TOP)) hold(img.getAttribute('src')!);
}

/** Pictures that are already here are drawn together with the screen, and not a moment after it. */
export function showAtOnce(stage: HTMLElement): void {
  for (const img of findAll<HTMLImageElement>(stage, 'img')) {
    if (!held.get(img.getAttribute('src') ?? '')?.here) continue;
    img.decoding = 'sync';
    img.loading = 'eager';
  }
}

/** The pictures that many screens share: the stall sizes, and the coloured headers of both sides. Those are named in src/theme/tokens.css. */
export function holdShared(): void {
  SIZES.forEach((size) => hold(sizeArt(size)));
  for (const side of ['stall', 'producer']) {
    const probe = document.createElement('i');
    probe.dataset.role = side;
    probe.hidden = true;
    document.body.append(probe);
    const look = getComputedStyle(probe);
    for (const name of ['--hero-home', '--hero-banner']) {
      const src = /url\(["']?([^"')]+)/.exec(look.getPropertyValue(name))?.[1];
      if (src) hold(src);
    }
    probe.remove();
  }
}
