/** The fields of the two profiles. Onboarding shows only the required part; "עריכת פרופיל" shows all of it. */
import { saveProducer, saveStall, session } from '../api/session';
import { CATEGORIES, MAX_CATEGORIES, MAX_PHOTOS, MAX_PRICE, REGIONS } from '../data/constants';
import { find, html, type Html } from '../lib/html';
import { logo } from '../lib/icons';
import { handle } from '../lib/text';
import { categoryTiles, mountCategories, mountCategoryTiles, type Chosen } from '../ui/categoryPicker';
import { avatar, checkedOf, checks, complain, field, isPhone, numberOf, valueOf } from '../ui/kit';
import { mountPhotoPicker, mountSinglePhoto, uploadsDone } from '../ui/photoPicker';

const block = (title: string, hint: string, control: Html): Html =>
  html`<div class="flex flex-col gap-1.5"><div><p class="label">${title}</p>${hint && html`<p class="hint">${hint}</p>`}</div>${control}</div>`;
const part = (title: string, body: Html, optional = false): Html =>
  html`<section class="group flex flex-col gap-4 pb-5"><div><h2 class="title-s">${title}</h2>${optional && html`<p class="hint">לא חובה</p>`}</div>${body}</section>`;

const whatsappField = (value: string, hint: string): Html =>
  field({ name: 'whatsapp', label: 'וואטסאפ', icon: logo('whatsapp'), type: 'tel', value, hint, placeholder: '050-1234567', required: true, attrs: html`autocomplete="tel"` });

function readPhone(root: ParentNode): string {
  const phone = valueOf(root, 'whatsapp');
  if (!isPhone(phone)) complain(root, 'whatsapp', 'צריך מספר וואטסאפ ישראלי תקין.');
  return phone;
}

/* ---------- stall ---------- */
/** Sign-up shows every category at once; the full form shows the chosen ones and opens the rest. */
export function stallForm(full: boolean): Html {
  const s = session().stall;
  const basics = html`
    ${field({ name: 'name', label: 'שם העסק', value: s?.name ?? '', required: true, max: 80 })}
    ${block('מה מוכרים בדוכן?', full ? '' : `עד ${MAX_CATEGORIES}`, full ? html`<div data-categories></div>` : categoryTiles(CATEGORIES, s?.categories ?? [], s?.categoryOther ?? ''))}
    ${block('אזורים', '', checks('regions', REGIONS, s?.regions ?? [], 'אזורים'))}
    ${whatsappField(s?.contact?.whatsapp ?? '', 'רק מפיק שאישר אותך רואה')}`;
  if (!full) return basics;
  return html`
    <div class="py-4" data-logo></div>
    <div class="band"></div>
    ${part('פרטים בסיסיים', basics)}
    ${part(
      'עוד על הדוכן',
      html`
      ${field({ name: 'description', label: 'תיאור', type: 'textarea', value: s?.description ?? '', max: 1000 })}
      ${field({ name: 'instagram', label: 'אינסטגרם', icon: logo('instagram'), value: s?.instagram ?? '', placeholder: '@name', max: 60, attrs: html`dir="ltr" autocapitalize="none"` })}
      ${block('מחירי המוצרים (₪)', '', html`<div class="flex items-center gap-2.5">
          <input class="field" name="priceMin" type="number" min="0" inputmode="numeric" aria-label="ממחיר" value="${s?.priceMin ?? ''}"><span class="muted shrink-0">עד</span>
          <input class="field" name="priceMax" type="number" min="0" inputmode="numeric" aria-label="עד מחיר" value="${s?.priceMax ?? ''}"></div>`)}
      ${block('גודל דוכן רגיל (מטר)', '', html`<div class="flex items-center gap-2.5">
          <input class="field" name="width" type="number" min="0" step="any" inputmode="decimal" aria-label="רוחב במטרים" value="${s?.widthCm ? s.widthCm / 100 : ''}"><span class="muted shrink-0">על</span>
          <input class="field" name="depth" type="number" min="0" step="any" inputmode="decimal" aria-label="עומק במטרים" value="${s?.depthCm ? s.depthCm / 100 : ''}"></div>`)}
      ${block('תמונות', `עד ${MAX_PHOTOS}, לחיצה על תמונה הופכת אותה לשער`, html`<div data-photos></div>`)}`,
      true,
    )}`;
}

export function mountStallForm(root: HTMLElement): { save(): Promise<void> } {
  const s = session().stall;
  let picture = s?.logo ?? '';
  let photos = s?.photos ?? [];
  let kinds: Chosen = { categories: [...(s?.categories ?? [])], other: s?.categoryOther ?? '' };
  const host = root.querySelector<HTMLElement>('[data-categories]');
  if (host) mountCategories(host, { title: 'מה מוכרים בדוכן?', back: 'פרופיל', name: 'categories', options: CATEGORIES, max: MAX_CATEGORIES, ownWords: true, now: () => kinds, onChange: (next) => (kinds = next) });
  const readKinds = host ? () => kinds : mountCategoryTiles(root, MAX_CATEGORIES);
  const logoHost = root.querySelector<HTMLElement>('[data-logo]');
  const full = !!logoHost;
  if (logoHost) {
    mountSinglePhoto(logoHost, picture, (url) => avatar({ name: valueOf(root, 'name') || '?', logo: url }, 'avatar--l'), 'העלאת לוגו', (url) => (picture = url));
    mountPhotoPicker(find(root, '[data-photos]'), { photos: () => photos, max: MAX_PHOTOS, hasMain: true, onChange: (list) => (photos = list) });
  }
  return {
    async save() {
      const name = valueOf(root, 'name');
      const regions = checkedOf(root, 'regions');
      if (!name) complain(root, 'name', 'חסר שם העסק.');
      const { categories, other: categoryOther } = readKinds();
      if (!categories.length && !categoryOther) complain(root, 'categories', 'צריך לבחור קטגוריה אחת לפחות.');
      if (!regions.length) complain(root, 'regions', 'צריך לבחור אזור אחד לפחות.');
      const whatsapp = readPhone(root);
      if (!full) return saveStall({ name, categories, categoryOther, regions }, whatsapp);
      for (const n of ['priceMin', 'priceMax']) {
        const price = numberOf(root, n);
        if (price !== null && (price < 0 || price > MAX_PRICE)) complain(root, n, 'המחיר לא תקין.');
      }
      const [priceMin, priceMax, width, depth] = ['priceMin', 'priceMax', 'width', 'depth'].map((n) => numberOf(root, n)) as [number | null, number | null, number | null, number | null];
      if (priceMin !== null && priceMax !== null && priceMax < priceMin) complain(root, 'priceMax', 'המחיר הגבוה קטן מהנמוך.');
      const cm = (metres: number | null, name: string) => {
        if (metres === null) return null;
        if (metres < 0.2 || metres > 20) complain(root, name, 'גודל הדוכן במטרים, למשל 2 או 2.5.');
        return Math.round(metres * 100);
      };
      await uploadsDone();
      return saveStall(
        {
          name, categories, categoryOther, regions, logo: picture, photos,
          description: valueOf(root, 'description'),
          instagram: handle(valueOf(root, 'instagram')),
          priceMin: priceMin === null ? null : Math.round(priceMin),
          priceMax: priceMax === null ? null : Math.round(priceMax),
          widthCm: cm(width, 'width'),
          depthCm: cm(depth, 'depth'),
        },
        whatsapp,
      );
    },
  };
}

/* ---------- producer ---------- */
export function producerForm(full: boolean): Html {
  const p = session().producer;
  const basics = html`
    ${field({ name: 'name', label: 'שם ההפקה', value: p?.name ?? '', required: true, max: 80 })}
    ${whatsappField(p?.contact?.whatsapp ?? '', 'רק דוכנים שאישרת רואים')}`;
  if (!full) return basics;
  return html`
    <div class="py-4" data-logo></div>
    <div class="band"></div>
    ${part('פרטים בסיסיים', basics)}
    ${part(
      'עוד על ההפקה',
      html`
      ${field({ name: 'description', label: 'תיאור', type: 'textarea', value: p?.description ?? '', max: 1000 })}
      ${field({ name: 'instagram', label: 'אינסטגרם', icon: logo('instagram'), value: p?.instagram ?? '', placeholder: '@name', max: 60, attrs: html`dir="ltr" autocapitalize="none"` })}`,
      true,
    )}`;
}

export function mountProducerForm(root: HTMLElement): { save(): Promise<void> } {
  let picture = session().producer?.logo ?? '';
  const logoHost = root.querySelector<HTMLElement>('[data-logo]');
  if (logoHost)
    mountSinglePhoto(logoHost, picture, (url) => avatar({ name: valueOf(root, 'name') || '?', logo: url }, 'avatar--l'), 'העלאת לוגו', (url) => (picture = url));
  return {
    async save() {
      const name = valueOf(root, 'name');
      if (!name) complain(root, 'name', 'חסר שם ההפקה.');
      const whatsapp = readPhone(root);
      if (!logoHost) return saveProducer({ name }, whatsapp);
      await uploadsDone();
      return saveProducer({ name, logo: picture, description: valueOf(root, 'description'), instagram: handle(valueOf(root, 'instagram')) }, whatsapp);
    },
  };
}

