/** Two choices of a producer that fill the screen: the fair's picture, and which stall sizes there are. */
import { SIZES, sizeOf, typeName, type Size } from '../domain/sizes';
import { coverOf, coverUrl, placeOf, PLACES, type Place } from '../domain/covers';
import { MAX_PRICE } from '../data/constants';
import type { Fair, StallType } from '../domain/types';
import { find, findAll, flag, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { UserError } from '../lib/supabase';
import { point, run, sizeDrawing } from './kit';
import { pickPhoto } from './photoPicker';
import { openSheet, type Sheet } from './sheet';

function saveButton(sheet: Sheet, save: () => unknown): void {
  const button = find(sheet.el, '[data-save]');
  button.addEventListener('click', () => run(button, save));
}
const SAVE = html`<button type="button" class="btn btn--main flex-1" data-save>שמירה</button>`;

/* ---------- the picture ---------- */
/** "חצר בית", or "תמונה שלך" for an uploaded photo. */
export const pictureName = (cover: string): string => {
  const place = placeOf(cover);
  return place ? PLACES[place] : 'תמונה שלך';
};

export function openPictures(fair: Fair, back: string, done: (cover: string) => void): void {
  let cover = fair.cover;
  const url = (value: string) => coverUrl({ ...fair, cover: value });
  const view = (): Html => {
    const place = cover && placeOf(cover);
    return html`
      ${cover && !place && html`<button type="button" class="place" aria-pressed="true"><img class="h-44" src="${cover}" alt=""><span class="tick">${icon('check')}</span>התמונה שלך</button>`}
      <label class="upload">${icon('camera', 'icon icon--l')}<span>${cover && !place ? 'החלפת התמונה שלי' : 'העלאת תמונה שלי'}</span><input type="file" accept="image/*" class="sr-only" aria-label="העלאת תמונה שלי"></label>
      <h3 class="title-m">או תמונה משלנו</h3>
      <div class="grid grid-cols-2 gap-x-2.5 gap-y-3">${(Object.entries(PLACES) as [Place, string][]).map(
        ([id, name]) => html`<button type="button" class="place" data-cover="${id}" aria-pressed="${String(id === place)}"><img src="${url(coverOf(id))}" alt="" loading="lazy"><span class="tick">${icon('check')}</span>${name}</button>`,
      )}</div>`;
  };
  const sheet = openSheet('תמונה ליריד', html`<div class="flex flex-col gap-4 px-1 pb-2" data-view>${view()}</div>`, { full: { back, foot: SAVE } });
  const draw = () => (find(sheet.el, '[data-view]').innerHTML = String(view()));
  on(sheet.el, 'click', '[data-cover]', (el) => {
    cover = coverOf(el.dataset.cover as Place);
    findAll(sheet.el, '[data-cover]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    if (!sheet.el.querySelector('.place:not([data-cover])')) return;
    draw(); // the uploaded photo is not the one any more
  });
  on(sheet.el, 'change', 'input[type=file]', (el) => {
    const file = (el as HTMLInputElement).files?.[0];
    if (!file) return;
    const box = find(sheet.el, '.upload');
    void run(box, async () => {
      cover = await pickPhoto(file);
      if (!sheet.el.isConnected) return;
      draw();
      sheet.el.scrollTo(0, 0);
    });
  });
  saveButton(sheet, () => {
    if (find(sheet.el, '.upload').getAttribute('aria-busy')) throw new UserError('התמונה עוד עולה.');
    done(cover);
    sheet.close();
  });
}

/* ---------- sizes ---------- */
/** Metres. What a size usually is; the producer changes it to fit the place. */
const USUAL: Record<Size, [width: number, depth: number]> = { XS: [1, 1], S: [2, 1], M: [2, 2.5], L: [3, 3], XL: [6, 3] };

/** NaN = not a price yet */
export const priceOf = (text: string): number => (/^\d+$/.test(text.trim()) && Number(text) <= MAX_PRICE ? Number(text) : NaN);
/** Metres in the field, centimetres in the database. Empty is fine; NaN = a size that makes no sense. */
export const cmOf = (input: HTMLInputElement): number | null => {
  if (!input.value && !input.validity.badInput) return null;
  const metres = Number(input.value || NaN);
  return metres >= 0.2 && metres <= 30 ? Math.round(metres * 100) : NaN;
};
export const PRICE_PROBLEM = 'המחיר בשקלים שלמים. 0 זה חינם.';
export const SIZE_PROBLEM = 'המידות במטרים, עד 30. למשל 2.5.';

const metres = (cm: number | null): number | '' => (cm ? cm / 100 : '');
/** Dimensions in one box, "2 × 2.5", and the price beside it. */
export const sizeFields = (t: Pick<StallType, 'widthCm' | 'depthCm' | 'price'>, name: string): Html => html`
  <div class="flex-1 min-w-0"><span class="hint block">מידות</span><span class="field field--strong flex items-center px-1" dir="ltr">
    <input class="bare flex-1 w-0 text-right" data-t="widthCm" type="number" min="0" step="any" inputmode="decimal" value="${metres(t.widthCm)}" aria-label="רוחב ${name} במטרים"><span class="px-0.5">×</span><input class="bare flex-1 w-0 text-left" data-t="depthCm" type="number" min="0" step="any" inputmode="decimal" value="${metres(t.depthCm)}" aria-label="עומק ${name} במטרים"></span></div>
  <label class="flex-1 min-w-0"><span class="hint block">מחיר</span><span class="field field--strong flex items-center gap-1 px-2.5"><input class="bare bare--fit" data-t="price" type="number" min="0" inputmode="numeric" value="${Number.isNaN(t.price) ? '' : t.price}" aria-label="מחיר ${name}">₪</span></label>`;

export function openSizes(types: readonly StallType[], make: (size: Size) => StallType, back: string, done: (types: StallType[]) => void): void {
  // One row for every size, and one for each type that was made before there were sizes
  const rows = SIZES.map((size) => types.find((t) => sizeOf(t) === size) ?? { ...make(size), widthCm: USUAL[size][0] * 100, depthCm: USUAL[size][1] * 100 });
  rows.push(...types.filter((t) => !rows.includes(t)));
  const isOn = (t: StallType) => types.includes(t);
  const sheet = openSheet(
    'גודלי דוכנים',
    html`<div class="rows">${rows.map(
      (t, i) => html`<div class="flex items-center gap-2 min-h-[6.25rem] ${!isOn(t) && 'is-off'}" data-size="${i}">
        <label class="flex items-center gap-1.5 min-[370px]:gap-2 self-stretch cursor-pointer"><input type="checkbox" data-on ${flag(isOn(t), 'checked')} aria-label="${typeName(t)}"><span class="w-14 min-[370px]:w-24 flex justify-center">${sizeDrawing(t, 0.9)}</span>${sizeOf(t) && html`<span class="size-letter">${typeName(t)}</span>`}</label>
        <div class="flex-1 min-w-0">${!sizeOf(t) && html`<p class="heading">${typeName(t)}</p>`}<div class="flex gap-2" data-fields ${flag(!isOn(t), 'hidden')}>${sizeFields(t, typeName(t))}</div></div></div>`,
    )}</div>`,
    { full: { back, foot: SAVE } },
  );
  on(sheet.el, 'change', '[data-on]', (el) => {
    const row = el.closest<HTMLElement>('[data-size]')!;
    const on = (el as HTMLInputElement).checked;
    row.classList.toggle('is-off', !on);
    find(row, '[data-fields]').hidden = !on;
    if (on) find(row, '[data-t=price]').focus();
  });
  saveButton(sheet, () => {
    const next = findAll(sheet.el, '[data-size]').flatMap((row) => {
      if (!find<HTMLInputElement>(row, '[data-on]').checked) return [];
      const t = rows[Number(row.dataset.size)]!;
      const input = (key: string) => find<HTMLInputElement>(row, `[data-t=${key}]`);
      const wrong = (key: string, text: string): never => {
        point(input(key));
        throw new UserError(text);
      };
      const [price, widthCm, depthCm] = [priceOf(input('price').value), cmOf(input('widthCm')), cmOf(input('depthCm'))];
      if (Number.isNaN(widthCm)) wrong('widthCm', SIZE_PROBLEM);
      if (Number.isNaN(depthCm)) wrong('depthCm', SIZE_PROBLEM);
      if (Number.isNaN(price)) wrong('price', input('price').value ? PRICE_PROBLEM : `חסר מחיר לגודל ${typeName(t)}.`);
      return [Object.assign(t, { price, widthCm, depthCm })];
    });
    if (!next.length) throw new UserError('צריך לסמן גודל אחד לפחות.');
    done(next);
    sheet.close();
  });
}
