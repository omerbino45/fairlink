/** The stall's side of a connection: asking to join, answering an invitation, paying and cancelling. */
import { getFair, payDetails } from '../api/fairs';
import { answer, cancel, myParticipationIn, myParticipations, requestJoin, setPayment } from '../api/participations';
import { session } from '../api/session';
import { MAX_PHOTOS } from '../data/constants';
import { fairIsLive } from '../domain/participations';
import { applies, earlierAnswer } from '../domain/questions';
import { sizeOf, stallText, typeName } from '../domain/sizes';
import type { Answer, Fair, Participation, Question } from '../domain/types';
import { dayText } from '../lib/dates';
import { find, flag, html, linkify, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { Outdated, UserError } from '../lib/supabase';
import { count, listed, ltr, shekels, sizeText } from '../lib/text';
import { refreshInbox } from '../live';
import { go, refresh } from '../nav';
import { actions, checkedOf, copy, sizeDrawing, valueOf } from '../ui/kit';
import { mountPhotoPicker, uploadsDone } from '../ui/photoPicker';
import { confirmSheet, forSheet, openSheet } from '../ui/sheet';
import { toast } from '../ui/toast';

const questionField = (q: Question, value: string): Html => {
  const name = `q-${q.id}`;
  const title = html`${q.text}${!q.required && html` <span class="hint">לא חובה</span>`}`;
  if (q.type === 'text') return html`<label class="flex flex-col gap-1.5"><span class="label">${title}</span><input class="field" name="${name}" value="${value}" maxlength="500"></label>`;
  const options = q.type === 'yesno' ? ['כן', 'לא'] : q.options;
  return html`<fieldset class="flex flex-col gap-1.5"><legend class="label pb-1.5">${title}</legend>
    <div class="${q.type === 'yesno' ? 'grid grid-cols-2' : 'flex flex-col'} gap-2">${options.map((o) => html`<label class="choice ${q.type === 'yesno' && 'justify-center'}"><input type="radio" name="${name}" value="${o}" ${flag(o === value, 'checked')}>${o}</label>`)}</div></fieldset>`;
};

/** An answer that was typed before the producer changed the options may not fit any more. */
const fits = (q: Question, value: string | undefined): string | undefined =>
  value === undefined || q.type === 'text' || !value || (q.type === 'yesno' ? ['כן', 'לא'] : q.options).includes(value) ? value : undefined;

interface Draft {
  type: number;
  answers: Map<string, string>;
  note: string;
  photos: string[];
}
/** What was filled in and not sent yet, per stall and fair, so closing the sheet by mistake loses nothing. */
const drafts = new Map<string, Draft>();

/** "בקשה להצטרף", and also "לפרטים" of an invitation: the same questions, but sending them approves at once. */
export async function applySheet(shown: Fair): Promise<void> {
  const me = session().stall!;
  // The types and the questions may have changed since the page was opened
  const fresh = await forSheet(Promise.all([getFair(shown.id), myParticipationIn(shown.id), shown.questions.length ? myParticipations() : []]));
  if (!fresh) return;
  const [fair, existing, mine] = fresh;
  const invited = existing?.status === 'pending' && existing.initiatedBy === 'producer';
  if (!fair || !fairIsLive(fair) || (fair.status === 'closed' && !invited) || existing?.status === 'approved' || (existing?.status === 'pending' && !invited))
    throw new Outdated('משהו השתנה בינתיים. העמוד עודכן.');
  const asked = fair.questions.filter((q) => applies(q, me));
  const earlier = mine.flatMap((p) => p.answers);
  const left = fair.types.filter((t) => !t.soldOut);
  if (!left.length) throw new Outdated('כל הדוכנים אזלו.');
  const key = `${me.id}:${fair.id}`;
  const draft: Draft = drafts.get(key) ?? { type: 0, answers: new Map(), note: '', photos: [] };
  const type = left.find((t) => t.id === draft.type) ?? (left.length === 1 ? left[0] : undefined);
  const part = (text: string) => html`<h3 class="heading">${text}</h3>`;
  const facts = [me.photos.length > 0 && count(me.photos.length, 'תמונה אחת', 'תמונות'), me.instagram && 'אינסטגרם', me.description && 'תיאור'].filter(Boolean);

  const sheet = openSheet(
    invited ? 'בחירת דוכן' : 'בקשה להצטרף',
    html`
      <section class="flex flex-col gap-2">${part('גודל הדוכן')}
        <div class="cells cells--soft" role="radiogroup" aria-label="גודל הדוכן" style="grid-template-columns:repeat(${fair.types.length > 4 ? 3 : Math.max(2, fair.types.length)},1fr)">${fair.types.map(
          (t) => html`<label class="size-cell ${t.soldOut && 'is-off'}"><input type="radio" class="sr-only" name="type" value="${t.id}" ${flag(t.soldOut, 'disabled')} ${flag(t === type, 'checked')}>
            ${sizeDrawing(t)}<span class="size-letter ${!sizeOf(t) && 'size-letter--word'}">${typeName(t)}</span><span>${sizeText(t.widthCm, t.depthCm)}</span><b>${t.soldOut ? 'אזל' : shekels(t.price)}</b></label>`,
        )}</div></section>
      <section class="flex flex-col gap-2">${part('מה המפיק יראה')}
        <div class="box flex items-center gap-3"><span class="flex-1 min-w-0"><span class="heading block">הפרופיל שלי</span><span class="small muted">${facts.join(', ') || 'שם, קטגוריה ואזורים'}</span></span>
          <span class="flex gap-1">${me.photos.slice(0, 3).map((p) => html`<img class="mini" src="${p}" alt="">`)}</span></div>
        <div data-photos></div></section>
      ${asked.length > 0 && html`<section class="flex flex-col gap-3">${part('שאלות של המפיק')}${asked.map((q) => questionField(q, fits(q, draft.answers.get(q.id)) ?? earlierAnswer(q, earlier)))}</section>`}
      <label class="flex flex-col gap-1.5"><span class="label">הודעה למפיק <span class="hint">לא חובה</span></span><textarea class="field" name="note" maxlength="1000">${draft.note}</textarea></label>
      <div class="flex flex-col gap-2.5"><p class="small muted text-center">${invited ? 'השליחה מאשרת את המקום שלך ביריד' : 'הטלפון נחשף רק אחרי אישור'}</p>
        <button type="button" class="btn btn--main" data-do="send">${invited ? 'אישור והצטרפות' : 'שליחת הבקשה'}</button></div>`,
    { sub: fair.title, close: 'ביטול' },
  );
  const keep = () => drafts.set(key, draft);
  mountPhotoPicker(find(sheet.el, '[data-photos]'), { photos: () => draft.photos, max: MAX_PHOTOS, start: 'הוספת תמונות רק ליריד הזה', onChange: (list) => ((draft.photos = list), keep()) });
  sheet.el.addEventListener('input', () => {
    draft.type = Number(checkedOf(sheet.el, 'type')[0]) || 0;
    draft.note = find<HTMLTextAreaElement>(sheet.el, '[name=note]').value;
    for (const q of asked) draft.answers.set(q.id, read(q));
    keep();
  });
  const read = (q: Question) => (q.type === 'text' ? valueOf(sheet.el, `q-${q.id}`) : (checkedOf(sheet.el, `q-${q.id}`)[0] ?? ''));
  actions(sheet.el, {
    async send() {
      const type = Number(checkedOf(sheet.el, 'type')[0]) || null;
      if (!type) throw new UserError('צריך לבחור גודל דוכן.');
      const answers: Answer[] = asked.map((q) => ({ id: q.id, question: q.text, value: read(q) }));
      const missing = asked.find((q, i) => q.required && !answers[i]!.value);
      if (missing) {
        sheet.el.querySelector<HTMLElement>(`[name="q-${missing.id}"]`)?.focus();
        throw new UserError(`חסרה תשובה: ${missing.text}`);
      }
      await uploadsDone();
      await requestJoin(fair.id, type, answers.filter((a) => a.value), draft.photos, valueOf(sheet.el, 'note'));
      drafts.delete(key);
      sheet.close();
      toast(invited ? 'אושרת ליריד' : 'הבקשה נשלחה');
      await refreshInbox();
      await go('/my');
    },
  });
}

export function declineInvite(p: Participation): void {
  confirmSheet({
    title: 'לא מתאים לך?',
    text: `ההזמנה ל${p.fair.title} תיסגר. אפשר עדיין לבקש להצטרף אחר כך.`,
    confirm: 'לא מתאים לי',
    act: async () => {
      await answer(p.id, false);
      await refresh();
    },
  });
}

export function cancelMine(p: Participation): void {
  const approved = p.status === 'approved';
  confirmSheet({
    title: approved ? 'ביטול השתתפות' : 'ביטול הבקשה',
    text: approved ? 'המפיק יקבל הודעה עם הסיבה. על החזר כספי מדברים ישירות איתו.' : 'אפשר להגיש שוב כל עוד ההרשמה פתוחה.',
    confirm: approved ? 'ביטול ההשתתפות' : 'ביטול הבקשה',
    tone: 'danger',
    ...(approved && { input: { label: 'סיבה', required: true } }),
    act: async (reason) => {
      await cancel(p.id, reason);
      toast('בוטל');
      await refresh();
    },
  });
}

const APPS = { bit: 'ביט', paybox: 'PayBox', both: 'ביט או PayBox', '': '' };

export async function paySheet(p: Participation): Promise<void> {
  const loaded = await forSheet(payDetails(p.fairId).then((details) => ({ details })));
  if (!loaded) return;
  const pay = loaded.details;
  const byPhone = !!pay?.payApp && !!pay.payPhone;
  const sheet = openSheet(
    `לתשלום ${shekels(p.price ?? 0)}`,
    html`
      ${pay?.payDue && html`<p class="notice notice--you">לשלם עד ${dayText(pay.payDue, null)}</p>`}
      ${byPhone && html`<div class="box flex items-center justify-between gap-3"><div><p class="strong">${APPS[pay.payApp]}</p><p class="muted nums">${ltr(pay.payPhone)}</p></div><button type="button" class="btn" data-do="copy">${icon('copy')}העתקת מספר</button></div>`}
      ${pay?.payText && html`<div class="box"><p class="prose">${linkify(pay.payText)}</p></div>`}
      ${!byPhone && !pay?.payText && html`<p>פרטי תשלום יגיעו מהמפיק.</p>`}
      <p class="small muted">התשלום עובר ישירות למפיק, לא דרך FairLink</p>
      <button type="button" class="btn btn--main" data-do="paid">שילמתי</button>`,
    { sub: listed(p.fair.title, p.typeLabel && stallText(p.typeLabel)) },
  );
  actions(sheet.el, {
    copy: () => copy(pay!.payPhone, 'המספר הועתק'),
    async paid() {
      await setPayment(p.id, 'reported');
      sheet.close();
      toast('המפיק קיבל הודעה ששילמת');
      await refresh();
    },
  });
}
