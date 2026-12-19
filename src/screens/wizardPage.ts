/** Step 2: the fair's page, built from blocks; or only a link to the producer's own form. */
import { typeIsReady } from '../api/fairs';
import { MAX_PHOTOS, MAX_PRICE } from '../data/constants';
import { uid } from '../domain/questions';
import type { Block, BlockType, StallType } from '../domain/types';
import { find, flag, html, on, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { count } from '../lib/text';
import { go, refresh } from '../nav';
import { BLOCKS, PROVIDED, SINGLE } from '../ui/blocks';
import { actions, field } from '../ui/kit';
import { showInMiddle } from '../ui/motion';
import { mountPhotoPicker } from '../ui/photoPicker';
import { mountReorder } from '../ui/reorder';
import { newType, type Step, type Work } from './wizard';

const excerpt = (text: string | undefined) => (text && text.length > 50 ? `${text.slice(0, 50)}…` : text) ?? '';

/** NaN = not a price yet */
const priceOf = (text: string): number => (/^\d+$/.test(text.trim()) && Number(text) <= MAX_PRICE ? Number(text) : NaN);
/** Metres in the field, centimetres in the database. Empty is fine; NaN = a size that makes no sense. */
const cmOf = (input: HTMLInputElement): number | null => {
  if (!input.value && !input.validity.badInput) return null;
  const metres = Number(input.value || NaN);
  return metres >= 0.2 && metres <= 30 ? Math.round(metres * 100) : NaN;
};

export function pageStep(work: Work): Step {
  const { fair, published, changed, flush } = work;
  let open: string | null = null;
  let external = !!fair.externalUrl;

  const about = (b: Block): string => {
    const text = {
      text: excerpt(b.text), logistics: excerpt(b.text), terms: excerpt(b.text), link: b.url ?? '',
      photos: b.photos?.length ? count(b.photos.length, 'תמונה אחת', 'תמונות') : '',
      types: fair.types.filter((t) => t.name).map((t) => t.code || t.name).join(', '),
      provides: (b.items ?? []).map((x) => x.name).join(', '), map: '', participants: '',
    }[b.type];
    return text || BLOCKS[b.type].hint;
  };

  const typeFields = (t: StallType, i: number): Html => html`
    <fieldset class="panel flex flex-col gap-3" data-type="${i}"><legend class="sr-only">סוג דוכן ${i + 1}</legend>
      <div class="grid grid-cols-[4rem_1fr_6rem] gap-2">
        <label class="flex flex-col gap-1"><span class="hint">קיצור</span><input class="field" data-t="code" maxlength="4" value="${t.code}" placeholder="M"></label>
        <label class="flex flex-col gap-1"><span class="hint">שם הסוג</span><input class="field" data-t="name" maxlength="40" value="${t.name}" placeholder="ביתן"></label>
        <label class="flex flex-col gap-1"><span class="hint">מחיר ₪</span><input class="field" data-t="price" type="number" min="0" inputmode="numeric" value="${Number.isNaN(t.price) ? '' : t.price}" placeholder="0 = חינם"></label></div>
      <div class="grid grid-cols-2 gap-2">
        <label class="flex flex-col gap-1"><span class="hint">רוחב (מטר)</span><input class="field" data-t="widthCm" type="number" min="0" step="any" inputmode="decimal" value="${t.widthCm ? t.widthCm / 100 : ''}"></label>
        <label class="flex flex-col gap-1"><span class="hint">עומק (מטר)</span><input class="field" data-t="depthCm" type="number" min="0" step="any" inputmode="decimal" value="${t.depthCm ? t.depthCm / 100 : ''}"></label></div>
      <label class="flex flex-col gap-1"><span class="hint">מה נכנס (לא חובה)</span><input class="field" data-t="fits" maxlength="80" value="${t.fits}" placeholder="מתלה ושולחן"></label>
      <label class="flex flex-col gap-1"><span class="hint">מתאים ל (לא חובה)</span><input class="field" data-t="suits" maxlength="80" value="${t.suits}" placeholder="אופנה, קרמיקה"></label>
      <div class="flex items-center justify-between gap-2"><label class="flex items-center gap-2 min-h-[2.75rem] small"><input type="checkbox" data-t="soldOut" ${flag(t.soldOut, 'checked')}>אזל (אי אפשר לבחור בו)</label>
        ${fair.types.length > 1 && html`<button type="button" class="link link--danger small" data-do="removeType" data-i="${i}">מחיקה</button>`}</div></fieldset>`;

  const editor = (b: Block): Html => {
    const title = html`<input class="field" data-b="title" maxlength="60" value="${b.title ?? ''}" placeholder="${BLOCKS[b.type].title}" aria-label="כותרת">`;
    switch (b.type) {
      case 'text':
      case 'logistics':
      case 'terms':
        return html`${title}<textarea class="field" data-b="text" maxlength="4000" aria-label="טקסט" placeholder="${BLOCKS[b.type].hint}">${b.text ?? ''}</textarea>`;
      case 'photos':
        return html`<div data-block-photos></div>`;
      case 'link':
        return html`<input class="field" data-b="text" maxlength="60" value="${b.text ?? ''}" placeholder="הטקסט שיופיע, למשל: אתר היריד" aria-label="טקסט הקישור"><input class="field" data-b="url" type="url" dir="ltr" maxlength="2000" value="${b.url ?? ''}" placeholder="https://" aria-label="כתובת הקישור">`;
      case 'types':
        return html`${fair.types.map(typeFields)}<button type="button" class="link self-start" data-do="addType">+ סוג דוכן נוסף</button>`;
      case 'provides':
        return html`<div class="flex flex-col gap-2">${PROVIDED.map((name) => {
          const item = b.items?.find((x) => x.name === name);
          return html`<div class="flex items-center gap-2"><label class="flex items-center gap-2 w-32 shrink-0 min-h-[2.75rem]"><input type="checkbox" data-provided="${name}" ${flag(!!item, 'checked')}>${name}</label><input class="field" data-provided-note="${name}" maxlength="80" value="${item?.note ?? ''}" placeholder="הערה" aria-label="הערה על ${name}" ${flag(!item, 'disabled')}></div>`;
        })}</div>`;
      case 'map':
        return html`<p class="small muted">בונים את המפה במסך נפרד. דוכנים רואים את המקומות, לא מי עומד איפה.</p><button type="button" class="btn btn--line btn--s self-start" data-do="map">עריכת המפה</button>`;
      case 'participants':
        return html`<p class="small muted">מתעדכן לבד: כל דוכן שמאשרים מופיע עם שם ולוגו.</p>`;
    }
  };

  const card = (b: Block, i: number): Html => html`
    <article class="card ${open === b.id && 'card--open'} ${b.hidden && 'is-hidden-block'}" data-item="${i}">
      <div class="flex items-center gap-1 p-2">
        <button type="button" class="icon-btn drag" data-grip aria-label="שינוי המקום של ${BLOCKS[b.type].name}. אפשר גם עם החצים">${icon('grip')}</button>
        <button type="button" class="flex-1 min-w-0 text-start py-1" data-do="open" data-id="${b.id}" aria-expanded="${String(open === b.id)}"><span class="heading block">${b.title?.trim() || BLOCKS[b.type].name}</span><span class="small muted block truncate">${about(b)}</span></button>
        <button type="button" class="icon-btn icon-btn--box" data-do="hide" data-id="${b.id}" aria-pressed="${String(!!b.hidden)}" aria-label="${b.hidden ? 'להציג' : 'להסתיר'}">${icon(b.hidden ? 'eyeOff' : 'eye')}</button></div>
      ${open === b.id && html`<div class="flex flex-col gap-3 p-3 pt-0" data-editor="${b.id}">${editor(b)}${b.type !== 'types' && html`<button type="button" class="link link--danger self-start small" data-do="remove" data-id="${b.id}">מחיקת הקובייה</button>`}</div>`}
    </article>`;

  const blocksView = (): Html => {
    const free = (Object.keys(BLOCKS) as BlockType[]).filter((t) => !SINGLE.includes(t) || !fair.blocks.some((b) => b.type === t));
    return html`<p class="muted">שום קובייה לא חובה חוץ מסוגי הדוכנים. גוררים לשינוי סדר, ומסתירים בעין.</p>
      <div class="flex flex-col gap-3" data-blocks>${fair.blocks.map(card)}</div>
      <div class="panel flex flex-col gap-2"><h2 class="heading">+ הוספת קובייה</h2><div class="flex flex-wrap gap-2">${free.map((t) => html`<button type="button" class="pill" data-do="add" data-type="${t}">${BLOCKS[t].name}</button>`)}</div></div>
      ${!published && html`<p>יש לך כבר טופס או אתר? <button type="button" class="link" data-do="external">להשתמש רק בקישור</button></p>`}`;
  };
  const linkView = (): Html => html`<p class="muted">היריד יופיע אצל דוכנים עם השם, התאריך והתמונה. "בקשה להצטרף" תפתח את הקישור שלך, והבקשות יגיעו אליך ולא לכאן.</p>
    ${field({ name: 'externalUrl', label: 'קישור להרשמה', type: 'url', value: fair.externalUrl, placeholder: 'https://', required: true })}
    ${!published && html`<button type="button" class="link self-start" data-do="blocks">לבנות עמוד באפליקציה במקום</button>`}`;

  const body = (): Html => html`<div class="flex flex-col gap-4" data-page>${external ? linkView() : blocksView()}</div>`;
  if (!fair.types.length && !external) fair.types.push(newType());

  /** The first thing on this step that cannot be saved as it is, and where it is. */
  const trouble = (): { text: string; block?: Block; field: string } | null => {
    if (external) return null;
    const link = fair.blocks.find((b) => b.type === 'link' && b.url?.trim() && !webLink(b.url));
    if (link) return { text: 'הקישור בקוביית "קישור" לא תקין.', block: link, field: '[data-b=url]' };
    const i = fair.types.findIndex((t) => !typeIsReady(t) && !(t.id < 0 && !t.code && !t.name && !t.fits && !t.suits && Number.isNaN(t.price) && t.widthCm === null && t.depthCm === null));
    const t = fair.types[i];
    if (!t) return null;
    const [text, key] = !t.name.trim() ? ['חסר שם לסוג הדוכן.', 'name']
      : Number.isNaN(t.price) ? ['חסר מחיר לסוג הדוכן, בשקלים שלמים. 0 זה חינם.', 'price']
      : ['המידות במטרים, עד 30. למשל 2.5.', Number.isNaN(t.widthCm) ? 'widthCm' : 'depthCm'];
    const block = fair.blocks.find((b) => b.type === 'types');
    return { text, ...(block && { block }), field: `[data-type="${i}"] [data-t=${key}]` };
  };
  let draw = (): void => {};

  return {
    problem: () => trouble()?.text ?? '',
    show(root) {
      const t = trouble();
      if (t?.block && open !== t.block.id) {
        open = t.block.id;
        draw();
      }
      return t && root.querySelector<HTMLElement>(t.field);
    },
    body: body(),
    mount(root) {
      const host = find(root, '[data-page]').parentElement!;
      draw = () => {
        find(root, '[data-page]').outerHTML = String(body());
        wire();
      };
      const block = (id: string | undefined) => fair.blocks.find((b) => b.id === id)!;

      /** Parts that keep their own state and are rebuilt with the list. */
      const wire = () => {
        const list = root.querySelector<HTMLElement>('[data-blocks]');
        if (!list) return;
        mountReorder(list, (order, focus) => {
          fair.blocks = order.map((i) => fair.blocks[i]!);
          changed();
          draw();
          if (focus !== null) find(root, `[data-item="${focus}"] [data-grip]`).focus();
          return find(root, '[data-blocks]');
        });
        const photos = list.querySelector<HTMLElement>('[data-block-photos]');
        const b = fair.blocks.find((x) => x.id === open);
        if (photos && b) mountPhotoPicker(photos, { photos: () => b.photos ?? [], max: MAX_PHOTOS, onChange: (list) => {
          b.photos = list;
          changed();
          // The picture landed after the list was drawn again, so the picker on the screen does not know about it
          if (!photos.isConnected && open === b.id && root.isConnected) draw();
        } });
      };
      wire();

      // Typing changes the fair directly and redraws nothing, so the cursor stays where it is
      on(host, 'input', '[data-b]', (el) => {
        Object.assign(block(open!), { [el.dataset.b!]: (el as HTMLInputElement).value });
        changed();
      });
      on(host, 'input', '[data-t]', (el) => {
        const type = fair.types[Number(el.closest<HTMLElement>('[data-type]')!.dataset.type)]!;
        const input = el as HTMLInputElement;
        const key = el.dataset.t as keyof StallType;
        const read = { soldOut: () => input.checked, price: () => priceOf(input.value), widthCm: () => cmOf(input), depthCm: () => cmOf(input) }[key as string] ?? (() => input.value.trim());
        Object.assign(type, { [key]: read() });
        changed();
      });
      const readProvided = () => {
        const b = block(open!);
        b.items = PROVIDED.flatMap((name) => {
          const on = find<HTMLInputElement>(host, `[data-provided="${name}"]`).checked;
          const note = find<HTMLInputElement>(host, `[data-provided-note="${name}"]`);
          note.disabled = !on;
          return on ? [{ name, note: note.value.trim() }] : [];
        });
        changed();
      };
      on(host, 'input', '[data-provided], [data-provided-note]', readProvided);
      on(host, 'input', '[name=externalUrl]', (el) => {
        const value = (el as HTMLInputElement).value;
        fair.externalUrl = webLink(value) || ' '; // ' ' = only a link, but not a good one yet
        changed();
      });

      actions(host, {
        open(el) {
          open = open === el.dataset.id ? null : el.dataset.id!;
          draw();
        },
        hide(el) {
          const b = block(el.dataset.id);
          b.hidden = !b.hidden;
          changed();
          draw();
        },
        remove(el) {
          fair.blocks = fair.blocks.filter((b) => b.id !== el.dataset.id);
          changed();
          draw();
        },
        add(el) {
          const b: Block = { id: uid(), type: el.dataset.type as BlockType };
          fair.blocks = [...fair.blocks, b];
          open = b.id;
          changed();
          draw();
          showInMiddle(find(root, `[data-editor="${b.id}"]`));
        },
        addType() {
          fair.types.push(newType());
          draw();
        },
        removeType(el) {
          fair.types.splice(Number(el.dataset.i), 1);
          changed();
          draw();
        },
        async map() {
          if (!published) await flush();
          await go(`/manage/${fair.id}/map/edit`);
        },
        external() {
          external = true;
          fair.externalUrl ||= ' '; // chosen, but still missing
          draw();
        },
        async blocks() {
          external = false;
          fair.externalUrl = '';
          changed();
          await flush();
          await refresh();
        },
      });
    },
  };
}
