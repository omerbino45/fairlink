/** Categories as pictures: all of them to choose from, and the chosen ones with a tile that opens the choice. */
import { categoryArt, isCategory } from '../data/constants';
import { find, findAll, flag, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { UserError } from '../lib/supabase';
import { point, run } from './kit';
import { openSheet } from './sheet';

const picture = (category: string): Html | false => isCategory(category) && html`<img src="${categoryArt(category)}" alt="" loading="lazy">`;

export interface Chosen {
  categories: string[];
  /** A category in the stall's own words. */
  other: string;
}

/** Every category as a tile. With `other`, also a line for a category that is not on the list. */
export const categoryTiles = (options: readonly string[], chosen: readonly string[], other?: string): Html => html`
  <div class="tiles" role="group" aria-label="קטגוריות">${options.map(
    (c) => html`<label class="tile ${!isCategory(c) && 'justify-center'}"><input type="checkbox" class="sr-only" name="categories" value="${c}" ${flag(chosen.includes(c), 'checked')}>${picture(c)}${c}</label>`,
  )}</div>
  ${other !== undefined &&
  html`<div><label class="check"><input type="checkbox" data-other ${flag(!!other, 'checked')}>אחר</label>
    <input class="field" name="categoryOther" maxlength="40" placeholder="מה מוכרים?" aria-label="קטגוריה אחרת" value="${other}" ${flag(!other, 'hidden')}></div>`}`;

/** Connects the tiles; the returned function reads what is chosen, and says so when it is not complete. */
export function mountCategoryTiles(root: HTMLElement, max = Infinity, onChange?: (now: string[]) => void): () => Chosen {
  const boxes = () => findAll<HTMLInputElement>(root, '[name=categories]');
  const picked = () => boxes().filter((c) => c.checked).map((c) => c.value);
  const limit = () => {
    const full = picked().length >= max;
    boxes().forEach((c) => (c.disabled = full && !c.checked));
    onChange?.(picked());
  };
  on(root, 'change', '[name=categories]', limit);
  limit();
  const own = root.querySelector<HTMLInputElement>('[data-other]');
  const words = root.querySelector<HTMLInputElement>('[name=categoryOther]');
  own?.addEventListener('change', () => {
    words!.hidden = !own.checked;
    if (own.checked) words!.focus();
  });
  return () => {
    const other = own?.checked ? words!.value.trim() : '';
    if (own?.checked && !other) {
      point(words!);
      throw new UserError('צריך לכתוב מה מוכרים, או לבטל את "אחר".');
    }
    return { categories: picked(), other };
  };
}

interface Options {
  /** The question at the top of the choice, and the screen it goes back to. */
  title: string;
  back: string;
  name: string;
  options: readonly string[];
  max?: number;
  now: () => Chosen;
  /** Whether a category in the stall's own words is possible. */
  ownWords?: boolean;
  onChange: (next: Chosen) => void;
}

/** What is chosen so far, and a dashed tile that opens all of them. */
export function mountCategories(host: HTMLElement, o: Options): void {
  const render = () => {
    const { categories, other } = o.now();
    const full = categories.length >= (o.max ?? Infinity);
    host.innerHTML = String(html`<div class="tiles">
      ${[...categories, ...(other ? [other] : [])].map((c) => html`<button type="button" class="tile tile--on ${!isCategory(c) && 'justify-center'}" data-open>${picture(c)}${c}</button>`)}
      <button type="button" class="tile tile--add" name="${o.name}" data-open>${icon(full ? 'edit' : 'plus', 'icon icon--l')}${full ? 'שינוי' : 'הוספה'}</button></div>`);
  };
  on(host, 'click', '[data-open]', () => {
    const now = o.now();
    const sheet = openSheet(o.title, categoryTiles(o.options, now.categories, o.ownWords ? now.other : undefined), {
      full: { back: o.back, foot: html`<span class="flex gap-1" data-minis></span><button type="button" class="btn btn--main flex-1" data-save>שמירה</button>` },
    });
    const read = mountCategoryTiles(sheet.el, o.max, (list) => {
      find(sheet.el, '[data-minis]').innerHTML = String(html`${list.filter(isCategory).slice(0, 4).map((c) => html`<img class="mini mini--l" src="${categoryArt(c)}" alt="">`)}`);
    });
    const save = find(sheet.el, '[data-save]');
    save.addEventListener('click', () =>
      run(save, () => {
        o.onChange(read());
        sheet.close();
        render();
      }),
    );
  });
  render();
}
