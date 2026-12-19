/**
 * Opening a fair in four steps, and editing one that is already published (the same steps, one at a time).
 * A draft saves itself after every change. A published fair changes only when the producer taps save, because stalls
 * are told about a new date, time or place.
 */
import { createFair, deleteDraft, getFair, NO_PAY, payDetails, saveFair, savePayDetails, saveTypes, setFairStatus, typeIsReady, type FairDraft } from '../api/fairs';
import { session } from '../api/session';
import { ALL_CITIES, CATEGORIES, lookupCity, MAX_VISITORS, REGIONS } from '../data/constants';
import { endsBeforeStart, fairState, whenWhere } from '../domain/fairs';
import { questionProblem, uid } from '../domain/questions';
import type { Size } from '../domain/sizes';
import type { Block, Fair, PayDetails, StallType } from '../domain/types';
import { today } from '../lib/dates';
import { find, flag, html, on, webLink, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { Outdated, UserError } from '../lib/supabase';
import { beforeLeave, forgetGuard, go, Redirect, refresh, up, type Params, type Screen } from '../nav';
import { mountCategories } from '../ui/categoryPicker';
import { actions, complain, fairPicture, field, isMobile, point, showError } from '../ui/kit';
import { uploading, uploadsDone } from '../ui/photoPicker';
import { askToLeave, confirmSheet } from '../ui/sheet';
import { toast } from '../ui/toast';
import { pageStep } from './wizardPage';
import { questionsStep } from './wizardQuestions';

export const STEPS = [
  { id: 'details', label: 'פרטים' },
  { id: 'page', label: 'עמוד היריד' },
  { id: 'questions', label: 'שאלות לדוכן' },
  { id: 'publish', label: 'פרסום' },
] as const;
type StepId = (typeof STEPS)[number]['id'];

/** What a step gets: the fair being edited, and what to call after changing it. */
export interface Work {
  fair: Fair;
  pay: PayDetails;
  published: boolean;
  changed(): void;
  /** Saves now; used before leaving to another screen of the same fair. */
  flush(): Promise<void>;
}
export interface Step {
  body: Html;
  mount(root: HTMLElement): void;
  /** What on the screen cannot be saved as it is, in words, or nothing. */
  problem?(): string;
  /** Brings the user to that problem. Null = the step could not point at one field. */
  show?(root: HTMLElement): HTMLElement | null;
}

const newFair = (): Fair => ({
  id: 0, producerId: session().producer!.id, title: '', region: '', city: '', address: '', startDate: null, endDate: null, startTime: '10:00', endTime: '16:00',
  categories: [], visitors: null, cover: '', status: 'draft', externalUrl: '', questions: [], isSample: false, publishedAt: null, producer: session().producer!,
  blocks: [{ id: uid(), type: 'text' }, { id: uid(), type: 'types' }] as Block[], types: [],
});
let newTypes = 0;
/** The letter is also the name: the database wants one, and nobody sees it. */
export const newType = (size: Size): StallType => ({ id: --newTypes, fairId: 0, position: 0, code: size, name: size, price: NaN, widthCm: null, depthCm: null, fits: '', suits: '', soldOut: false });

/** What is still missing before a fair can be published, and the step that fixes it. */
export function missing(fair: Fair, pay: PayDetails): { step: StepId; text: string }[] {
  const out: { step: StepId; text: string }[] = [];
  if (!fair.title.trim()) out.push({ step: 'details', text: 'שם היריד' });
  if (!fair.startDate) out.push({ step: 'details', text: 'תאריך' });
  else if ((fair.endDate ?? fair.startDate) < today()) out.push({ step: 'details', text: 'תאריך שעוד לא עבר' });
  if (!fair.city.trim() || !fair.region) out.push({ step: 'details', text: 'עיר ואזור' });
  if (endsBeforeStart(fair)) out.push({ step: 'details', text: 'שעת סיום שאחרי ההתחלה' });
  if (fair.externalUrl) {
    if (!webLink(fair.externalUrl)) out.push({ step: 'page', text: 'קישור תקין להרשמה' });
    return out;
  }
  if (!fair.types.some(typeIsReady)) out.push({ step: 'page', text: 'גודל דוכן אחד לפחות' });
  if (fair.questions.some((q) => questionProblem(q))) out.push({ step: 'questions', text: 'שאלה שלא הושלמה' });
  if (pay.payApp && !isMobile(pay.payPhone)) out.push({ step: 'publish', text: 'מספר נייד לתשלום' });
  if (fair.status === 'draft' && pay.payDue && pay.payDue < today()) out.push({ step: 'publish', text: 'תאריך לתשלום שעוד לא עבר' });
  return out;
}

/* ---------- step 1 ---------- */
/** Empty is fine; NaN = not a number of people. */
const visitorsIn = (input: HTMLInputElement): number | null => {
  if (!input.value && !input.validity.badInput) return null;
  const n = Number(input.value || NaN);
  return Number.isInteger(n) && n >= 1 && n <= MAX_VISITORS ? n : NaN;
};

function detailsStep({ fair, changed }: Work): Step {
  let several = !!fair.endDate && fair.endDate !== fair.startDate;
  const known = !!lookupCity(fair.city);
  return {
    problem: () => (several && !fair.endDate ? 'חסר תאריך סיום, אחרי תאריך ההתחלה.' : Number.isNaN(fair.visitors) ? 'מספר המבקרים הוא מספר שלם, עד מיליון.' : ''),
    show: (root) => find<HTMLInputElement>(root, several && !fair.endDate ? '[name=endDate]' : '[name=visitors]'),
    body: html`
      ${field({ name: 'title', label: 'שם היריד', value: fair.title, required: true, max: 120, placeholder: 'למשל: יריד החורף בחצר' })}
      <div class="grid grid-cols-2 gap-3">${field({ name: 'startDate', label: 'תאריך', type: 'date', value: fair.startDate, required: true, attrs: html`min="${today()}"` })}
        <div data-end ${flag(!several, 'hidden')}>${field({ name: 'endDate', label: 'עד תאריך', type: 'date', value: several ? fair.endDate : '' })}</div></div>
      <label class="check -my-2"><input type="checkbox" data-several ${flag(several, 'checked')}>יריד של כמה ימים</label>
      ${field({ name: 'city', label: 'עיר', value: fair.city, required: true, max: 60, attrs: html`list="cities" autocomplete="off"` })}
      <datalist id="cities">${ALL_CITIES.map((c) => html`<option value="${c}"></option>`)}</datalist>
      <label class="flex flex-col gap-1.5" data-region ${flag(known || !fair.city, 'hidden')}><span class="label">אזור</span><select class="field" name="region"><option value="">בחירת אזור</option>${REGIONS.map((r) => html`<option ${flag(r === fair.region, 'selected')}>${r}</option>`)}</select></label>
      <p class="rule pt-4 muted">לא חובה</p>
      <div class="grid grid-cols-2 gap-3">${field({ name: 'startTime', label: 'משעה', type: 'time', value: fair.startTime?.slice(0, 5) ?? '' })}${field({ name: 'endTime', label: 'עד שעה', type: 'time', value: fair.endTime?.slice(0, 5) ?? '' })}</div>
      ${field({ name: 'address', label: 'כתובת', value: fair.address, placeholder: 'רחוב, מתחם או פארק', max: 200 })}
      ${field({ name: 'visitors', label: 'כמה מבקרים צפויים?', type: 'number', value: fair.visitors, placeholder: 'למשל: 2000' })}
      <div class="flex flex-col gap-1.5"><div><p class="label">קטגוריות שמחפשים</p><p class="hint">בלי בחירה: כל הקטגוריות</p></div><div data-categories></div></div>`,
    mount(root) {
      const input = (name: string) => find<HTMLInputElement>(root, `[name=${name}]`);
      const severalBox = find<HTMLInputElement>(root, '[data-several]');
      const read = () => {
        const city = lookupCity(input('city').value);
        const typed = input('city').value.trim();
        several = severalBox.checked;
        find(root, '[data-region]').hidden = !!city || !typed;
        Object.assign(fair, {
          title: input('title').value.trim(),
          startDate: input('startDate').value || null,
          endDate: (several && input('endDate').value > input('startDate').value && input('endDate').value) || null,
          startTime: input('startTime').value || null,
          endTime: input('endTime').value || null,
          address: input('address').value.trim(),
          visitors: visitorsIn(input('visitors')),
          city: city?.name ?? typed,
          region: city?.region ?? find<HTMLSelectElement>(root, '[name=region]').value,
        });
        changed();
      };
      on(root, 'input', 'input, select', read);
      on(root, 'change', 'input, select', read);
      severalBox.addEventListener('change', () => (find(root, '[data-end]').hidden = !severalBox.checked));
      mountCategories(find(root, '[data-categories]'), {
        title: 'קטגוריות שמחפשים', back: 'פרטים', name: 'categories', options: CATEGORIES,
        now: () => ({ categories: fair.categories, other: '' }),
        onChange({ categories }) {
          fair.categories = categories;
          changed();
        },
      });
    },
  };
}

/* ---------- step 4 ---------- */
function publishStep(work: Work): Step {
  const { fair, pay, published, changed } = work;
  const gaps = missing(fair, { ...pay, payApp: '' });
  const payment = html`
    <section class="flex flex-col gap-3.5"><div><h2 class="title-s">איך דוכנים משלמים לך?</h2><p class="hint">רק דוכנים שאישרת רואים את הפרטים</p></div>
      <label class="check"><input type="checkbox" data-by-phone ${flag(!!pay.payApp, 'checked')}>ביט או PayBox לפי מספר טלפון</label>
      <div class="flex flex-col gap-3.5" data-phone ${flag(!pay.payApp, 'hidden')}>
        <div class="cells cells--three" role="group" aria-label="באיזו אפליקציה">${[['bit', 'ביט'], ['paybox', 'PayBox'], ['both', 'שתיהן']].map(([id, label]) => html`<button type="button" data-app="${id}" aria-pressed="${String((pay.payApp || 'bit') === id)}">${label}</button>`)}</div>
        ${field({ name: 'payPhone', label: 'מספר טלפון לתשלום', type: 'tel', value: pay.payPhone || (session().producer?.contact?.whatsapp ?? ''), placeholder: '050-1234567' })}</div>
      ${field({ name: 'payText', label: 'דרך אחרת', type: 'textarea', value: pay.payText, placeholder: 'למשל: מזומן ביום היריד, או קישור לדף תשלום', max: 1000, required: false })}
      ${field({ name: 'payDue', label: 'תאריך אחרון לתשלום', type: 'date', value: pay.payDue, required: false })}</section>`;
  const summary = html`<div class="flex items-center gap-3"><span class="photo w-[5.25rem] h-[4.5rem]">${fairPicture(fair)}</span><div class="min-w-0"><p class="heading">${fair.title}</p><p class="muted">${whenWhere(fair)}</p></div></div>`;
  return {
    body: html`
      ${!published && (gaps.length ? html`<div class="notice notice--you"><p class="strong">עוד חסר לפני פרסום:</p><ul>${gaps.map((g) => html`<li><a class="link-in" href="/fair/${fair.id}/edit/${g.step}">${g.text}</a></li>`)}</ul></div>` : summary)}
      ${!fair.externalUrl && payment}
      ${!published && fair.id > 0 && html`<button type="button" class="link link--danger self-start" data-do="delete">מחיקת הטיוטה</button>`}`,
    mount(root) {
      if (fair.externalUrl) return;
      const read = () => {
        const byPhone = find<HTMLInputElement>(root, '[data-by-phone]').checked;
        find(root, '[data-phone]').hidden = !byPhone;
        Object.assign(pay, {
          payApp: byPhone ? find(root, '[data-app][aria-pressed=true]').dataset.app : '',
          payPhone: byPhone ? find<HTMLInputElement>(root, '[name=payPhone]').value.trim() : '',
          payText: find<HTMLTextAreaElement>(root, '[name=payText]').value.trim(),
          payDue: find<HTMLInputElement>(root, '[name=payDue]').value || null,
        });
        changed();
      };
      on(root, 'input', 'input, textarea', read);
      on(root, 'change', 'input', read);
      on(root, 'click', '[data-app]', (el) => {
        root.querySelectorAll('[data-app]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
        read();
      });
    },
  };
}

/* ---------- the frame ---------- */
export async function wizard({ id, step: stepId }: Params): Promise<Screen> {
  const step = STEPS.find((s) => s.id === (stepId ?? 'details'));
  const loaded = id ? await getFair(Number(id)) : newFair();
  if (!step || !loaded || loaded.producerId !== session().producer!.id) throw new Redirect('/my');
  const fair = loaded;
  if (['cancelled', 'ended'].includes(fairState(fair))) throw new Redirect(`/manage/${fair.id}`);
  if (fair.externalUrl && step.id === 'questions') throw new Redirect(`/fair/${fair.id}/edit/publish`);
  const pay = (fair.id && (await payDetails(fair.id))) || { ...NO_PAY };
  const published = fair.status !== 'draft';

  let dirty = false;
  let saving = false;
  let left = false;
  let queue: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let note: (text: string) => void = () => {};

  const key = crypto.randomUUID();
  /** Types that are saved and were on this screen; the ones the user took off are deleted, and nobody else's. */
  let savedTypes = fair.types.map((t) => t.id);

  /** Only what this step shows. Another step may be open in another tab. */
  async function store(): Promise<void> {
    const { title, region, city, address, startDate, endDate, startTime, endTime, categories, visitors, cover, blocks, questions } = fair;
    const details: FairDraft = { title, region, city, address, startDate, endDate, startTime, endTime, categories, visitors };
    if (!fair.id) {
      fair.id = await createFair(key, { ...details, blocks, questions });
      if (location.pathname === '/fair/new') history.replaceState(history.state, '', `/fair/${fair.id}/edit/details`);
    } else if (step!.id === 'details') await saveFair(fair.id, details, !published);
    else if (step!.id === 'questions') await saveFair(fair.id, { questions }, !published);
    else if (step!.id === 'publish') await savePayDetails(fair.id, pay);
    else {
      await saveFair(fair.id, { blocks, cover, externalUrl: webLink(fair.externalUrl) }, !published);
      const types = [...fair.types]; // as they are now: one that is taken off while this runs is deleted by the next save
      const gone = savedTypes.filter((id) => !types.some((t) => t.id === id));
      try {
        await saveTypes(fair.id, types, gone);
        savedTypes = [];
      } finally {
        savedTypes = [...new Set([...savedTypes, ...types.map((t) => t.id).filter((id) => id > 0)])]; // also after a save that stopped in the middle
      }
    }
  }
  /** Saves one after the other, so a slow save never overwrites a newer one. */
  const flush = (withPictures = true): Promise<void> => {
    clearTimeout(timer);
    const next = queue.then(async () => {
      if (withPictures) await uploadsDone();
      if (!dirty) return;
      dirty = false;
      saving = true;
      note('שומר…');
      try {
        await store();
        note(fair.id ? 'נשמר כטיוטה' : '');
      } catch (error) {
        dirty = true;
        note('לא נשמר');
        if (error instanceof Outdated) {
          left = true;
          forgetGuard();
          void refresh();
        }
        throw error;
      } finally {
        saving = false;
      }
    });
    queue = next.catch(() => {});
    return next;
  };
  const work: Work = {
    fair, pay, published, flush,
    changed() {
      if (left) return; // a picture that arrived after the user moved on
      dirty = true;
      clearTimeout(timer);
      if (!published) timer = setTimeout(() => flush(false).catch(showError), 700); // a picture that is still uploading saves itself when it lands
    },
  };

  const current = step.id === 'details' ? detailsStep(work) : step.id === 'page' ? pageStep(work) : step.id === 'questions' ? questionsStep(work) : publishStep(work);
  const shown = STEPS.filter((s) => !(fair.externalUrl && s.id === 'questions'));
  const at = shown.findIndex((s) => s.id === step.id);
  const heading = { details: 'מה, מתי ואיפה?', page: 'מה דוכנים יראו בעמוד?', questions: 'מה חשוב לך לדעת על הדוכן?', publish: published ? 'תשלום' : 'מוכנים לפרסם?' }[step.id];
  const exit = published ? `/manage/${fair.id}/page` : at > 0 ? `/fair/${fair.id}/edit/${shown[at - 1]!.id}` : '/my';

  return {
    title: published ? `עריכה, ${fair.title}` : 'יריד חדש',
    body: html`<div class="flex flex-col gap-4">
      <div class="flex items-center justify-between">${published || at === 0 ? html`<a class="back muted" href="${exit}" data-up>${published ? 'ביטול' : 'יציאה'}</a>` : html`<a class="back" href="${exit}" data-up>${icon('chevronRight')}חזרה</a>`}<span class="muted" data-note role="status">${!published && fair.id > 0 && 'נשמר כטיוטה'}</span></div>
      ${!published && html`<ol class="steps" aria-label="שלבים">${shown.map((s, i) => html`<li class="${i < at && 'is-done'}" ${i === at && html`aria-current="step"`}>${s.label}</li>`)}</ol>`}
      <h1 class="title">${heading}</h1>${current.body}</div>`,
    bar: published
      ? html`<button type="button" class="btn btn--main w-full" data-do="save">שמירת השינויים</button>`
      : html`<div class="flex gap-2"><button type="button" class="btn btn--main flex-1" data-do="${step.id === 'publish' ? 'publish' : 'next'}">${step.id === 'publish' ? 'פרסום היריד' : step.id === 'questions' ? 'המשך לפרסום' : 'המשך'}</button>${at > 0 && html`<button type="button" class="btn flex-1" data-do="preview">איך זה ייראה</button>`}</div>`,
    mount(root) {
      note = (text) => !published && (find(root, '[data-note]').textContent = text);
      current.mount(root);
      /** Why this step cannot be left as finished, and the field to fix. */
      const check = () => {
        const own = current.problem?.();
        if (own) {
          const el = current.show?.(root) ?? null;
          if (el) point(el);
          throw new UserError(own);
        }
        const gap = missing(fair, pay).find((g) => g.step === step.id);
        if (!gap) return;
        const names: Record<string, string> = {
          'שם היריד': 'title', תאריך: 'startDate', 'תאריך שעוד לא עבר': 'startDate', 'עיר ואזור': fair.city ? 'region' : 'city',
          'מספר נייד לתשלום': 'payPhone', 'שעת סיום שאחרי ההתחלה': 'endTime', 'תאריך לתשלום שעוד לא עבר': 'payDue', 'קישור תקין להרשמה': 'externalUrl',
        };
        complain(root, names[gap.text] ?? '', `חסר: ${gap.text}.`);
      };
      const leave = async (): Promise<boolean> => {
        if (published) return (!dirty && !uploading()) || askToLeave();
        try {
          await flush();
        } catch (error) {
          if (left) return true;
          showError(error);
          return askToLeave('השינויים האחרונים לא נשמרו.');
        }
        const own = current.problem?.();
        return !own || askToLeave(`${own} החלק הזה לא יישמר.`);
      };
      beforeLeave({
        idle: () => !dirty && !saving && !uploading() && !current.problem?.(),
        leave: async () => {
          const ok = await leave();
          if (ok) left = true;
          return ok;
        },
      });
      actions(root, {
        async next() {
          check();
          await flush();
          await go(`/fair/${fair.id}/edit/${shown[at + 1]!.id}`);
        },
        async preview() {
          await flush();
          await go(`/fair/${fair.id}/preview`);
        },
        async save() {
          check();
          await flush();
          toast('השינויים נשמרו');
          up(exit);
        },
        async publish() {
          const gaps = missing(fair, pay);
          if (gaps[0]?.step === 'publish') check();
          if (gaps.length) throw new UserError(`עוד חסר: ${gaps.map((g) => g.text).join(', ')}.`);
          dirty = true;
          await flush();
          await setFairStatus(fair.id, 'open');
          toast('היריד פורסם');
          await go(`/manage/${fair.id}`, true);
        },
        delete: () =>
          confirmSheet({
            title: 'מחיקת הטיוטה', text: 'הטיוטה תימחק לגמרי.', confirm: 'מחיקה', tone: 'danger',
            act: async () => {
              dirty = false;
              left = true;
              await queue;
              await deleteDraft(fair.id);
              forgetGuard();
              await go('/my', true);
            },
          }),
      });
      if (published) return;
      // The phone may close a page that went to the background; and what failed without a connection is tried again with one
      const save = () => void (dirty && !left && flush(false).catch(console.error));
      const onHide = () => document.visibilityState === 'hidden' && save();
      document.addEventListener('visibilitychange', onHide);
      addEventListener('online', save);
      return () => {
        document.removeEventListener('visibilitychange', onHide);
        removeEventListener('online', save);
      };
    },
  };
}
