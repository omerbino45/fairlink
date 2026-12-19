/** Step 2: the fair's page, built from blocks; or only a link to the producer's own form. */
import { typeIsReady } from '../api/fairs';
import { MAX_PHOTOS } from '../data/constants';
import { uid } from '../domain/questions';
import { looksLike, sizeArt, sizeOf, typeName } from '../domain/sizes';
import type { Block, BlockType, StallType } from '../domain/types';
import { find, flag, html, on, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { count } from '../lib/text';
import { go, refresh } from '../nav';
import { BLOCKS, PROVIDED, SINGLE } from '../ui/blocks';
import { cmOf, openPictures, openSizes, PRICE_PROBLEM, pictureName, priceOf, SIZE_PROBLEM, sizeFields } from '../ui/fairPickers';
import { actions, dayPlace, fairPicture, field } from '../ui/kit';
import { showInMiddle } from '../ui/motion';
import { mountPhotoPicker } from '../ui/photoPicker';
import { mountReorder } from '../ui/reorder';
import { newType, type Step, type Work } from './wizard';

const excerpt = (text: string | undefined) => (text && text.length > 50 ? `${text.slice(0, 50)}…` : text) ?? '';

export function pageStep(work: Work): Step {
  const { fair, published, changed, flush } = work;
  let open: string | null = null;
  let external = !!fair.externalUrl;

  const about = (b: Block): string => {
    const text = {
      text: excerpt(b.text), logistics: excerpt(b.text), terms: excerpt(b.text), link: b.url ?? '',
      photos: b.photos?.length ? count(b.photos.length, 'תמונה אחת', 'תמונות') : '',
      types: fair.types.map(typeName).join(', '),
      provides: (b.items ?? []).map((x) => x.name).join(', '), map: '', participants: '',
    }[b.type];
    return text || BLOCKS[b.type].hint;
  };

  /** A type from before there were sizes has a name instead of a letter, and the name gets a line of its own. */
  const sizeRow = (t: StallType, i: number): Html => html`
    <div data-type="${i}">${!sizeOf(t) && html`<p class="heading pb-1">${typeName(t)}</p>`}
      <div class="flex items-end gap-2"><img class="size-art w-[4.25rem] h-12 min-w-0 shrink" src="${sizeArt(looksLike(t))}" alt="">${sizeOf(t) && html`<span class="heading w-6 shrink-0 pb-2.5">${typeName(t)}</span>`}
      ${sizeFields(t, typeName(t))}<label class="hint flex flex-col items-center gap-3 pb-2.5 cursor-pointer">אזל<input type="checkbox" data-t="soldOut" ${flag(t.soldOut, 'checked')} aria-label="${typeName(t)} אזל"></label></div></div>`;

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
        return html`${fair.types.map(sizeRow)}<button type="button" class="link self-start -mb-2" data-do="sizes">${fair.types.length ? 'הוספת גודל' : 'בחירת גדלים'}</button>`;
      case 'provides':
        return html`<div class="flex flex-col gap-2">${PROVIDED.map((name) => {
          const item = b.items?.find((x) => x.name === name);
          return html`<div class="flex items-center gap-2"><label class="check w-32 shrink-0"><input type="checkbox" data-provided="${name}" ${flag(!!item, 'checked')}>${name}</label><input class="field" data-provided-note="${name}" maxlength="80" value="${item?.note ?? ''}" placeholder="הערה" aria-label="הערה על ${name}" ${flag(!item, 'disabled')}></div>`;
        })}</div>`;
      case 'map':
        return html`<p class="small muted">דוכנים רואים את המקומות, לא מי עומד איפה</p><button type="button" class="btn self-start px-5" data-do="map">עריכת המפה</button>`;
      case 'participants':
        return html`<p class="small muted">כל דוכן שמאשרים מופיע כאן לבד</p>`;
    }
  };

  const row = (b: Block, i: number): Html => html`
    <article class="${b.hidden && 'is-hidden-block'}" data-item="${i}">
      <div class="${open === b.id && 'open-row pb-1'} ${open === b.id && 'keep'}"><div class="flex items-center gap-1 py-1.5">
        <button type="button" class="icon-btn drag -ms-3" data-grip aria-label="שינוי המקום של ${BLOCKS[b.type].name}. אפשר גם עם החצים">${icon('grip')}</button>
        <button type="button" class="flex-1 min-w-0 min-h-[2.75rem] text-start py-1" data-do="open" data-id="${b.id}" aria-expanded="${String(open === b.id)}"><span class="heading block">${b.title?.trim() || BLOCKS[b.type].name}</span>${open !== b.id && html`<span class="small muted block truncate">${about(b)}</span>`}</button>
        <button type="button" class="icon-btn -me-3" data-do="hide" data-id="${b.id}" aria-pressed="${String(!!b.hidden)}" aria-label="${b.hidden ? 'להציג' : 'להסתיר'}">${icon(b.hidden ? 'eyeOff' : 'eye')}</button></div>
      ${open === b.id && html`<div class="flex flex-col gap-3 pb-3" data-editor="${b.id}">${editor(b)}${b.type !== 'types' && html`<button type="button" class="link link--danger self-start -mb-2" data-do="remove" data-id="${b.id}">מחיקת הקובייה</button>`}</div>`}</div>
    </article>`;

  /** What is already known about the fair, and its picture: the same for a page of blocks and for a link. */
  const top = (): Html => html`<div class="rows">
      <a class="row" href="/fair/${fair.id}/edit/details"><span class="tick">${icon('check')}</span><span class="flex-1 min-w-0"><span class="heading block">${fair.title || 'יריד בלי שם'}</span><span class="small muted">${dayPlace(fair)}</span></span></a>
      <button type="button" class="row" data-do="picture"><span class="photo w-[4.625rem] h-12">${fairPicture(fair)}</span><span class="flex-1 min-w-0"><span class="heading block">תמונה</span><span class="small muted">${pictureName(fair.cover)}</span></span><span class="muted">${icon('chevronLeft')}</span></button></div>`;
  const blocksView = (): Html => {
    const free = (Object.keys(BLOCKS) as BlockType[]).filter((t) => !SINGLE.includes(t) || !fair.blocks.some((b) => b.type === t));
    return html`<div>${top()}<div class="rows rule" data-blocks>${fair.blocks.map(row)}</div></div>
      <section class="flex flex-col gap-2"><h2 class="title-s">הוספת קובייה</h2><div class="cells cells--three">${free.map((t) => html`<button type="button" data-do="add" data-type="${t}">${BLOCKS[t].name}</button>`)}</div></section>
      ${!published && html`<p class="small muted">יש לך כבר טופס או אתר? <button type="button" class="link-in" data-do="external">להשתמש רק בקישור</button></p>`}`;
  };
  const linkView = (): Html => html`${top()}
    ${field({ name: 'externalUrl', label: 'קישור להרשמה', type: 'url', value: fair.externalUrl, placeholder: 'https://', required: true, hint: 'הבקשות יגיעו לקישור הזה, לא לכאן' })}
    ${!published && html`<button type="button" class="link self-start" data-do="blocks">לבנות עמוד באפליקציה במקום</button>`}`;

  const body = (): Html => html`<div class="flex flex-col gap-4" data-page>${external ? linkView() : blocksView()}</div>`;

  /** The first thing on this step that cannot be saved as it is, and where it is. */
  const trouble = (): { text: string; block?: Block; field: string } | null => {
    if (external) return null;
    const link = fair.blocks.find((b) => b.type === 'link' && b.url?.trim() && !webLink(b.url));
    if (link) return { text: 'הקישור בקוביית "קישור" לא תקין.', block: link, field: '[data-b=url]' };
    const i = fair.types.findIndex((t) => !typeIsReady(t));
    const t = fair.types[i];
    if (!t) return null;
    const [text, key] = Number.isNaN(t.price) ? [`חסר מחיר לגודל ${typeName(t)}. ${PRICE_PROBLEM}`, 'price'] : [SIZE_PROBLEM, Number.isNaN(t.widthCm) ? 'widthCm' : 'depthCm'];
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
        Object.assign(type, { [key]: key === 'soldOut' ? input.checked : key === 'price' ? priceOf(input.value) : cmOf(input) });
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
        sizes: () =>
          openSizes(fair.types, newType, 'עמוד היריד', (types) => {
            fair.types = types;
            changed();
            draw();
          }),
        picture: () =>
          openPictures(fair, 'עמוד היריד', (cover) => {
            fair.cover = cover;
            changed();
            draw();
          }),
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
