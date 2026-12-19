/** The fields of the two profiles. Onboarding shows only the required part; "עריכת פרופיל" shows all of it. */
import { saveProducer, saveStall, session } from '../api/session';
import { CATEGORIES, MAX_CATEGORIES, MAX_PHOTOS, MAX_PRICE, REGIONS } from '../data/constants';
import { find, findAll, flag, html, on, type Html } from '../lib/html';
import { handle } from '../lib/text';
import { avatar, checkedOf, complain, field, isPhone, numberOf, pillChecks, valueOf } from '../ui/kit';
import { mountPhotoPicker, mountSinglePhoto, uploadsDone } from '../ui/photoPicker';

const block = (title: string, hint: string, control: Html): Html =>
  html`<div class="flex flex-col gap-2"><div><p class="label">${title}</p><p class="hint">${hint}</p></div>${control}</div>`;

const whatsappField = (value: string, hint: string): Html =>
  field({ name: 'whatsapp', label: 'וואטסאפ', type: 'tel', value, hint, placeholder: '050-1234567', required: true, attrs: html`autocomplete="tel"` });

function readPhone(root: ParentNode): string {
  const phone = valueOf(root, 'whatsapp');
  if (!isPhone(phone)) complain(root, 'whatsapp', 'צריך מספר וואטסאפ ישראלי תקין.');
  return phone;
}

/* ---------- stall ---------- */
export function stallForm(full: boolean): Html {
  const s = session().stall;
  return html`
    ${full && html`<div data-logo></div>`}
    ${field({ name: 'name', label: 'שם העסק', value: s?.name ?? '', required: true, max: 80 })}
    ${block(
      'קטגוריה',
      `עד ${MAX_CATEGORIES}`,
      html`<div class="flex flex-col gap-2">${pillChecks('categories', [...CATEGORIES], s?.categories ?? [], 'קטגוריה')}
        <label class="pill w-fit"><input type="checkbox" class="sr-only" data-other ${flag(!!s?.categoryOther, 'checked')}>+ אחר</label>
        <input class="field" name="categoryOther" maxlength="40" placeholder="איזו קטגוריה?" aria-label="קטגוריה אחרת" value="${s?.categoryOther ?? ''}" ${flag(!s?.categoryOther, 'hidden')}></div>`,
    )}
    ${block('אזורים', 'אפשר לבחור כמה. לפיהם נסדר לך את הירידים', pillChecks('regions', REGIONS, s?.regions ?? [], 'אזורים'))}
    ${whatsappField(s?.contact?.whatsapp ?? '', 'מוצג רק למפיק שאישר אותך ליריד')}
    ${full &&
    html`<hr class="divider">
      <p class="over">עוד על הדוכן · לא חובה</p>
      ${field({ name: 'description', label: 'תיאור', type: 'textarea', value: s?.description ?? '', max: 1000 })}
      ${field({ name: 'instagram', label: 'אינסטגרם', value: s?.instagram ?? '', placeholder: '@name', max: 60, attrs: html`dir="ltr" autocapitalize="none"` })}
      <div class="flex flex-col gap-1.5"><p class="label">מחירי המוצרים (₪)</p>
        <div class="flex items-center gap-2">
          <input class="field" name="priceMin" type="number" min="0" inputmode="numeric" aria-label="ממחיר" value="${s?.priceMin ?? ''}"><span class="muted">עד</span>
          <input class="field" name="priceMax" type="number" min="0" inputmode="numeric" aria-label="עד מחיר" value="${s?.priceMax ?? ''}"></div></div>
      <div class="flex flex-col gap-1.5"><p class="label">גודל דוכן רגיל (מטר)</p>
        <div class="flex items-center gap-2">
          <input class="field" name="width" type="number" min="0" step="any" inputmode="decimal" aria-label="רוחב במטרים" value="${s?.widthCm ? s.widthCm / 100 : ''}"><span class="muted">×</span>
          <input class="field" name="depth" type="number" min="0" step="any" inputmode="decimal" aria-label="עומק במטרים" value="${s?.depthCm ? s.depthCm / 100 : ''}"></div>
        <p class="hint">ביריד שקבע סוגי דוכנים בוחרים מהסוגים שלו</p></div>
      ${block('תמונות', `עד ${MAX_PHOTOS}. הראשונה היא השער, לחיצה על תמונה הופכת אותה לראשונה`, html`<div data-photos></div>`)}`}
  `;
}

export function mountStallForm(root: HTMLElement): { save(): Promise<void> } {
  const s = session().stall;
  let logo = s?.logo ?? '';
  let photos = s?.photos ?? [];
  const other = find<HTMLInputElement>(root, '[data-other]');
  const otherText = find<HTMLInputElement>(root, '[name=categoryOther]');
  const limit = () => {
    const full = checkedOf(root, 'categories').length >= MAX_CATEGORIES;
    findAll<HTMLInputElement>(root, '[name=categories]').forEach((c) => (c.disabled = full && !c.checked));
  };
  on(root, 'change', '[name=categories]', limit);
  limit();
  other.addEventListener('change', () => {
    otherText.hidden = !other.checked;
    if (other.checked) otherText.focus();
  });
  const logoHost = root.querySelector<HTMLElement>('[data-logo]');
  const full = !!logoHost;
  if (logoHost) {
    mountSinglePhoto(logoHost, logo, (url) => avatar({ name: valueOf(root, 'name') || '?', logo: url }, 'avatar--l'), 'העלאת לוגו', (url) => (logo = url));
    mountPhotoPicker(find(root, '[data-photos]'), { photos: () => photos, max: MAX_PHOTOS, hasMain: true, onChange: (list) => (photos = list) });
  }
  return {
    async save() {
      const name = valueOf(root, 'name');
      const categories = checkedOf(root, 'categories');
      const categoryOther = other.checked ? otherText.value.trim() : '';
      const regions = checkedOf(root, 'regions');
      if (!name) complain(root, 'name', 'חסר שם העסק.');
      if (other.checked && !categoryOther) complain(root, 'categoryOther', 'צריך לכתוב איזו קטגוריה, או לבטל את "אחר".');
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
          name, categories, categoryOther, regions, logo, photos,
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
  return html`
    ${full && html`<div data-logo></div>`}
    ${field({ name: 'name', label: 'שם ההפקה', value: p?.name ?? '', required: true, max: 80 })}
    ${whatsappField(p?.contact?.whatsapp ?? '', 'מוצג רק לדוכנים שאישרת')}
    ${full &&
    html`<hr class="divider">
      <p class="over">עוד על ההפקה · לא חובה</p>
      ${field({ name: 'description', label: 'תיאור', type: 'textarea', value: p?.description ?? '', max: 1000 })}
      ${field({ name: 'instagram', label: 'אינסטגרם', value: p?.instagram ?? '', placeholder: '@name', max: 60, attrs: html`dir="ltr" autocapitalize="none"` })}`}
  `;
}

export function mountProducerForm(root: HTMLElement): { save(): Promise<void> } {
  let logo = session().producer?.logo ?? '';
  const logoHost = root.querySelector<HTMLElement>('[data-logo]');
  if (logoHost)
    mountSinglePhoto(logoHost, logo, (url) => avatar({ name: valueOf(root, 'name') || '?', logo: url }, 'avatar--l avatar--producer'), 'העלאת לוגו', (url) => (logo = url));
  return {
    async save() {
      const name = valueOf(root, 'name');
      if (!name) complain(root, 'name', 'חסר שם ההפקה.');
      const whatsapp = readPhone(root);
      if (!logoHost) return saveProducer({ name }, whatsapp);
      await uploadsDone();
      return saveProducer({ name, logo, description: valueOf(root, 'description'), instagram: handle(valueOf(root, 'instagram')) }, whatsapp);
    },
  };
}

