import { CATEGORIES, DAYS, MAX_CATEGORIES, MAX_PHOTOS, REGIONS, isCategory, isDayKey } from '../data/constants';
import { saveBusiness, type FormPhoto } from '../lib/api';
import { esc, html } from '../lib/dom';
import { icon } from '../lib/icons';
import { fitToPhotoLimit, resizeImage } from '../lib/photos';
import { missingBusinessFields } from '../lib/validation';
import { myBusiness, setVendorTab, type AppStore } from '../state/appStore';
import type { Business, BusinessDraft } from '../types';
import type { ShowToast } from './toast';
import { busy, cityFieldHTML, readCity, readSize, sizeFieldsHTML, wireCityField, writeCity, writeSize } from './ui';

const stepTitle = (n: number, text: string) =>
  `<p class="flex items-center gap-3 text-lg font-bold text-ink" aria-hidden="true"><span class="step-num">${n}</span>${text}</p>`;

/** The stall owner's profile: one per user, created or edited here, with up to MAX_PHOTOS photos uploaded to Storage. */
export function mountProfileForm(parent: HTMLElement, store: AppStore, toast: ShowToast): void {
  const el = html(`
    <form class="flex flex-col gap-8 max-w-3xl" novalidate>
      <div class="flex flex-col gap-2">
        <h2 data-heading class="text-4xl sm:text-5xl leading-tight"></h2>
        <p data-sub class="text-ink-muted text-[15px]"></p>
      </div>

      <fieldset class="flex flex-col gap-5">
        <legend class="sr-only">פרטי העסק</legend>
        ${stepTitle(1, 'פרטי העסק')}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
          <label class="field-label" for="v-name">שם העסק או הדוכן *
            <input id="v-name" type="text" class="field" placeholder="למשל: סטודיו תכשיטי גלי" autocomplete="organization">
          </label>
          ${cityFieldHTML('v', true)}
          <div class="field-label">
            <span>מחירי המוצרים (₪) *</span>
            <div class="grid grid-cols-2 gap-2">
              <input id="v-pmin" type="number" min="0" step="1" inputmode="numeric" class="field tabnums" placeholder="מ-" aria-label="מחיר מינימום">
              <input id="v-pmax" type="number" min="0" step="1" inputmode="numeric" class="field tabnums" placeholder="עד" aria-label="מחיר מקסימום">
            </div>
            <span class="text-[13px] font-normal text-ink-muted">המוצר הזול והיקר בדוכן. מחיר אחיד? אותו מספר בשניהם</span>
          </div>
          <label class="field-label" for="v-phone">וואטסאפ
            <input id="v-phone" type="tel" inputmode="tel" dir="ltr" class="field text-right tabnums" placeholder="050-1234567" autocomplete="tel">
            <span class="text-[13px] font-normal text-ink-muted">מוצג רק למפיקים שאישרו אתכם</span>
          </label>
          <label class="field-label" for="v-insta">אינסטגרם
            <input id="v-insta" type="text" dir="ltr" class="field text-right" placeholder="@my.stall">
          </label>
          <fieldset class="sm:col-span-2 flex flex-col gap-2">
            <legend class="text-sm font-semibold text-ink-soft mb-2">קטגוריות * <span class="font-normal text-ink-muted">(עד ${MAX_CATEGORIES})</span></legend>
            <div data-cats class="flex flex-wrap gap-2">
              ${CATEGORIES.map((c) => `<label class="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border text-[15px] font-bold transition-colors border-line-strong bg-white text-ink-soft hover:border-ink-muted has-[:checked]:bg-primary-light has-[:checked]:border-primary has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:disabled]:opacity-40 has-[:disabled]:cursor-not-allowed"><input type="checkbox" name="cats" value="${esc(c)}" class="accent-primary w-4 h-4">${esc(c)}</label>`).join('')}
            </div>
            <label class="field-label mt-1" for="v-cat-other"><span>משהו אחר? <span class="font-normal text-ink-muted">(לא חובה)</span></span>
              <input id="v-cat-other" type="text" class="field" placeholder="למשל: סבונים טבעיים">
            </label>
          </fieldset>
          <label class="field-label sm:col-span-2" for="v-desc">תיאור הדוכן *
            <textarea id="v-desc" rows="3" class="field py-3 h-auto" placeholder="מה מוכרים ואיך נראית התצוגה?"></textarea>
          </label>
        </div>
      </fieldset>

      <fieldset class="flex flex-col gap-5 border-t border-line pt-8">
        <legend class="sr-only">הדוכן ביום היריד</legend>
        ${stepTitle(2, 'הדוכן ביום היריד')}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
          <div class="flex flex-col gap-1.5"><span class="text-sm font-semibold text-ink-soft">גודל הדוכן *</span>${sizeFieldsHTML('v-size')}</div>
          <label class="field-label" for="v-table">שולחן ותצוגה
            <input id="v-table" type="text" class="field" placeholder="שולחן מתקפל + 2 סטנדים">
          </label>
        </div>
        <div class="flex flex-col gap-2">
          <label class="flex items-center gap-3 min-h-[44px] text-[15px] font-bold text-ink cursor-pointer w-fit"><input id="v-power" type="checkbox" class="accent-primary w-5 h-5">צריך חיבור לחשמל</label>
          <label data-power-note class="field-label" for="v-power-note" hidden><span>פירוט <span class="font-normal text-ink-muted">(לא חובה)</span></span>
            <input id="v-power-note" type="text" class="field" placeholder="למשל: שקע אחד, מקרר קטן">
          </label>
        </div>
        <label class="field-label sm:max-w-sm" for="v-fitting"><span>תא מדידה <span class="font-normal text-ink-muted">(לא חובה)</span></span>
          <select id="v-fitting" class="field"><option value="">לא רלוונטי</option><option value="yes">יש לי תא מדידה</option><option value="no">אין תא מדידה</option></select>
          <span class="text-[13px] font-normal text-ink-muted">לדוכני אופנה וכדומה. אם לא רלוונטי, זה לא יוצג</span>
        </label>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-sm font-semibold text-ink-soft mb-2">ימים שנוח לי</legend>
          <div class="flex flex-wrap gap-2">
            ${DAYS.map(
              (d) => `<label class="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border text-[15px] font-bold transition-colors border-line-strong bg-white text-ink-soft hover:border-ink-muted has-[:checked]:bg-primary-light has-[:checked]:border-primary has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:disabled]:opacity-40 has-[:disabled]:cursor-not-allowed">
                <input type="checkbox" name="days" value="${d.id}" class="accent-primary w-4 h-4">${d.label}</label>`,
            ).join('')}
          </div>
          <label class="flex items-center gap-3 min-h-[44px] text-[15px] font-bold text-ink cursor-pointer w-fit"><input id="v-evenings" type="checkbox" class="accent-primary w-5 h-5">גם ירידי ערב</label>
        </fieldset>
      </fieldset>

      <fieldset class="flex flex-col gap-4 border-t border-line pt-8">
        <legend class="sr-only">תמונות הדוכן, עד ${MAX_PHOTOS}</legend>
        <div class="flex items-center justify-between gap-2">
          ${stepTitle(3, 'תמונות הדוכן *')}
          <span data-photo-count dir="ltr" class="tabnums chip bg-paper text-ink-muted ring-1 ring-inset ring-line"></span>
        </div>
        <div data-photo-slots class="grid grid-cols-3 sm:grid-cols-4 gap-3"></div>
        <input id="v-photos" type="file" accept="image/*" multiple class="sr-only" aria-label="בחירת תמונות לדוכן">
        <p class="text-sm text-ink-muted">אפשר לבחור כמה תמונות יחד. הראשונה היא תמונת השער. התמונות מוקטנות אוטומטית לפני ההעלאה.</p>
      </fieldset>

      <p data-error class="text-[15px] font-bold text-red-800 bg-red-50 border border-red-200 rounded-2xl px-4 py-3" role="alert" hidden></p>
      <div class="flex flex-wrap items-center gap-4 border-t border-line pt-6">
        <button type="submit" data-submit class="btn btn-accent"></button>
        <span class="text-sm text-ink-muted">הפרופיל בחינם, ואפשר לעדכן אותו בכל זמן</span>
      </div>
    </form>`);
  parent.append(el);

  const form = el as HTMLFormElement;
  const q = <T extends HTMLElement = HTMLInputElement>(sel: string) => el.querySelector<T>(sel)!;
  const slots = q<HTMLElement>('[data-photo-slots]');
  const error = q<HTMLElement>('[data-error]');
  const fileInput = q('#v-photos');
  wireCityField(el, 'v');
  const catBoxes = [...el.querySelectorAll<HTMLInputElement>('input[name=cats]')];
  /** Greys out the remaining categories once MAX_CATEGORIES are picked. */
  const limitCats = () => {
    const full = catBoxes.filter((c) => c.checked).length >= MAX_CATEGORIES;
    catBoxes.forEach((c) => (c.disabled = full && !c.checked));
  };
  q<HTMLElement>('[data-cats]').addEventListener('change', limitCats);
  const powerNote = q<HTMLElement>('[data-power-note]');
  q('#v-power').addEventListener('change', () => (powerNote.hidden = !q('#v-power').checked));

  let photos: FormPhoto[] = [];
  /** The profile the form was last filled from, so a reload does not wipe what the user is typing. */
  let loadedFor: number | null | undefined;

  const renderSlots = () => {
    q<HTMLElement>('[data-photo-count]').textContent = `${photos.length} / ${MAX_PHOTOS}`;
    const tiles = photos.map(
      (p, i) => `
        <div class="relative aspect-square rounded-2xl overflow-hidden bg-sand ${i === 0 ? 'ring-[3px] ring-accent-bright ring-offset-2' : ''}">
          <img src="${esc(p.url)}" alt="תמונה ${i + 1}${i === 0 ? ' (תמונת שער)' : ''}" class="w-full h-full object-cover">
          <button type="button" data-remove="${i}" class="absolute top-1 left-1 w-9 h-9 rounded-full bg-ink/70 hover:bg-ink text-white flex items-center justify-center transition-colors" aria-label="הסרת תמונה ${i + 1}">${icon('close', 'w-4 h-4')}</button>
          ${i > 0 ? `<button type="button" data-cover="${i}" class="absolute bottom-1 inset-x-1 h-8 rounded-lg bg-white/90 text-ink text-[12px] font-bold hover:bg-white">לשער</button>` : ''}
        </div>`,
    );
    if (photos.length < MAX_PHOTOS) {
      tiles.push(
        `<label for="v-photos" class="aspect-square rounded-2xl border-2 border-dashed border-line-strong bg-paper hover:border-accent hover:bg-accent-light/60 text-ink-muted hover:text-accent-dark flex flex-col items-center justify-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer">${icon('image', 'w-6 h-6')}הוספת תמונה</label>`,
      );
    }
    slots.innerHTML = tiles.join('');
  };

  const fill = (b: Business | undefined, whatsapp: string) => {
    q('#v-name').value = b?.name ?? '';
    catBoxes.forEach((c) => (c.checked = !!b?.categories.includes(c.value as never)));
    limitCats();
    q('#v-cat-other').value = b?.categoryOther ?? '';
    writeCity(el, 'v', b?.city ?? '', b?.region ?? REGIONS[0]);
    q('#v-pmin').value = b ? String(b.priceMin) : '';
    q('#v-pmax').value = b ? String(b.priceMax) : '';
    q('#v-phone').value = whatsapp ? `+${whatsapp}` : '';
    q('#v-insta').value = b?.instagram ? `@${b.instagram}` : '';
    q<HTMLTextAreaElement>('#v-desc').value = b?.description ?? '';
    writeSize(el, 'v-size', b?.widthCm ?? 200, b?.depthCm ?? 100);
    q('#v-table').value = b?.tableNotes ?? '';
    q('#v-power').checked = b?.needsPower ?? false;
    q('#v-power-note').value = b?.powerNote ?? '';
    powerNote.hidden = !q('#v-power').checked;
    q<HTMLSelectElement>('#v-fitting').value = b?.hasFittingRoom == null ? '' : b.hasFittingRoom ? 'yes' : 'no';
    el.querySelectorAll<HTMLInputElement>('input[name=days]').forEach((i) => (i.checked = b ? b.availableDays.includes(i.value as never) : ['fri', 'sat'].includes(i.value)));
    q('#v-evenings').checked = b?.evenings ?? false;
    photos = (b?.photos ?? []).map((url) => ({ url }));
    q<HTMLElement>('[data-heading]').textContent = b ? 'הפרופיל של הדוכן' : 'פתיחת פרופיל דוכן';
    q<HTMLElement>('[data-sub]').textContent = b
      ? 'מה שמפיקים רואים בקטלוג. שינויים נשמרים לכל הירידים הבאים.'
      : 'כשתי דקות. אחרי השמירה אפשר להגיש מועמדות לירידים, ומפיקים יכולים להזמין אתכם.';
    q<HTMLButtonElement>('[data-submit]').textContent = b ? 'שמירת השינויים' : 'פרסום הדוכן בחינם';
    error.hidden = true;
    renderSlots();
  };

  slots.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const remove = t.closest<HTMLElement>('[data-remove]');
    const cover = t.closest<HTMLElement>('[data-cover]');
    if (remove) photos.splice(Number(remove.dataset.remove), 1);
    else if (cover) {
      const [p] = photos.splice(Number(cover.dataset.cover), 1);
      if (p) photos.unshift(p);
    } else return;
    renderSlots();
  });

  fileInput.addEventListener('change', async () => {
    const picked = [...(fileInput.files ?? [])].filter((f) => f.type.startsWith('image/'));
    fileInput.value = '';
    const { accepted, skipped } = fitToPhotoLimit(photos.length, picked);
    const results = await Promise.allSettled(
      accepted.map(async (file) => {
        const url = await resizeImage(file);
        return { url, blob: await (await fetch(url)).blob() };
      }),
    );
    let failed = 0;
    for (const r of results) {
      if (r.status === 'fulfilled') photos.push(r.value);
      else failed += 1;
    }
    renderSlots();
    if (skipped > 0) toast(`אפשר עד ${MAX_PHOTOS} תמונות לדוכן. נוספו ${accepted.length - failed} הראשונות`);
    else if (failed > 0) toast(`${failed} קבצים לא נפתחו. נסו תמונת JPG או PNG`);
  });

  const readDraft = (): BusinessDraft => {
    const place = readCity(el, 'v');
    const size = readSize(el, 'v-size');
    const fitting = q<HTMLSelectElement>('#v-fitting').value;
    const num = (sel: string) => (q(sel).value.trim() === '' ? NaN : Number(q(sel).value));
    return {
      name: q('#v-name').value,
      categories: catBoxes.filter((c) => c.checked).map((c) => c.value).filter(isCategory),
      categoryOther: q('#v-cat-other').value,
      city: place.city,
      region: place.region,
      description: q<HTMLTextAreaElement>('#v-desc').value,
      priceMin: num('#v-pmin'),
      priceMax: num('#v-pmax'),
      needsPower: q('#v-power').checked,
      powerNote: q('#v-power-note').value,
      hasFittingRoom: fitting === '' ? null : fitting === 'yes',
      widthCm: size.widthCm,
      depthCm: size.depthCm,
      tableNotes: q('#v-table').value,
      instagram: q('#v-insta').value,
      availableDays: [...el.querySelectorAll<HTMLInputElement>('input[name=days]:checked')].map((i) => i.value).filter(isDayKey),
      evenings: q('#v-evenings').checked,
      whatsapp: q('#v-phone').value,
      photoCount: photos.length,
    };
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const draft = readDraft();
    const missing = missingBusinessFields(draft);
    if (missing.length) {
      error.textContent = `חסר: ${missing.join(', ')}`;
      error.hidden = false;
      return;
    }
    error.hidden = true;
    const existing = myBusiness(store.get());
    try {
      const saved = await busy(q<HTMLButtonElement>('[data-submit]'), () => saveBusiness(store, draft, photos, existing));
      loadedFor = undefined;
      toast(existing ? 'הפרופיל עודכן' : `"${saved.name}" פורסם! עכשיו אפשר להגיש מועמדות לירידים`);
      if (!existing) setVendorTab(store, 'board');
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'השמירה נכשלה';
      error.hidden = false;
    }
  });

  const sync = () => {
    const s = store.get();
    const b = myBusiness(s);
    const whatsapp = b ? (s.businessPrivate[b.id]?.whatsapp ?? '') : '';
    const key = b?.id ?? null;
    if (loadedFor !== key) {
      loadedFor = key;
      fill(b, whatsapp);
    } else if (whatsapp && !q('#v-phone').value) {
      // The contact row loads after the profile itself
      q('#v-phone').value = `+${whatsapp}`;
    }
  };
  store.subscribe((s, p) => {
    if (s.businesses !== p.businesses || s.userId !== p.userId || s.businessPrivate !== p.businessPrivate) sync();
  });
  sync();
}
