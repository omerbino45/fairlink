/** Everything a producer needs to decide about one stall, and to follow it after the decision. */
import { assignments } from '../api/fairs';
import { answer, cancel, getParticipation, participationsOf, setPayment } from '../api/participations';
import { myFairs } from '../api/fairs';
import { session } from '../api/session';
import { categoryList, fairState } from '../domain/fairs';
import { asksProducer, fairIsLive, needsPayment, statusOf } from '../domain/participations';
import { sizeLabel, stallText } from '../domain/sizes';
import type { Participation } from '../domain/types';
import { shortDay } from '../lib/dates';
import { html, on, type Html } from '../lib/html';
import { logo } from '../lib/icons';
import { orLater } from '../lib/memory';
import { instagramUrl, listed, shekels, sizeText } from '../lib/text';
import { whatsappLink } from '../lib/whatsapp';
import { Redirect, refresh, type Params, type Screen } from '../nav';
import { openGallery } from '../ui/gallery';
import { actions, backLink, sizeDrawing, stallPhoto, status } from '../ui/kit';
import { confirmSheet } from '../ui/sheet';
import { toast } from '../ui/toast';
import { followLive } from './myFairs';

export async function approve(p: Participation): Promise<void> {
  await answer(p.id, true);
  toast(`${p.stall.name}: אושר`);
  await refresh();
}

export function decline(p: Participation): void {
  confirmSheet({
    title: `דחיית הבקשה של ${p.stall.name}`,
    text: 'הדוכן יראה שהבקשה נדחתה, ויוכל להגיש שוב.',
    confirm: 'דחייה',
    tone: 'danger',
    act: async () => {
      await answer(p.id, false);
      await refresh();
    },
  });
}

export function cancelTheirs(p: Participation): void {
  const approved = p.status === 'approved';
  confirmSheet({
    title: approved ? `ביטול ההשתתפות של ${p.stall.name}` : 'ביטול ההזמנה',
    text: approved ? 'הדוכן יקבל הודעה עם הסיבה, והמקום שלו במפה יתפנה. על החזר כספי מדברים ישירות איתו.' : 'הדוכן יראה שההזמנה בוטלה.',
    confirm: approved ? 'ביטול ההשתתפות' : 'ביטול ההזמנה',
    tone: 'danger',
    ...(approved && { input: { label: 'סיבה', required: true } }),
    act: async (reason) => {
      await cancel(p.id, reason);
      await refresh();
    },
  });
}

export async function pay(p: Participation, paid: boolean): Promise<void> {
  await setPayment(p.id, paid ? 'paid' : 'unpaid');
  toast(paid ? `${p.stall.name}: שולם` : 'סומן כלא שולם');
  await refresh();
}

const part = (title: string, body: Html): Html => html`<section class="rule py-4 flex flex-col gap-1.5"><h2 class="muted">${title}</h2>${body}</section>`;
const photoRow = (photos: readonly string[], set: string, title: string): Html | false => {
  const shown = photos.length > 4 ? 3 : 4; // the last square says how many more
  return (
    photos.length > 0 &&
    part(
      title,
      html`<div class="grid grid-cols-4 gap-1.5">${photos.slice(0, shown).map((p, i) => html`<button type="button" class="photo" data-set="${set}" data-photo="${i}" aria-label="תמונה ${i + 1}"><img src="${p}" alt="" loading="lazy"></button>`)}${
        photos.length > shown && html`<button type="button" class="photo photo-more" data-set="${set}" data-photo="${shown}" aria-label="עוד ${photos.length - shown} תמונות">+${photos.length - shown}</button>`
      }</div>`,
    )
  );
};
const pair = (a: unknown, b: unknown): Html => html`<p class="pair"><span>${a}</span><span>${b}</span></p>`;

function buttons(p: Participation): Html | undefined {
  if (asksProducer(p))
    return html`<div class="flex gap-2"><button type="button" class="btn btn--main flex-1" data-do="approve">אישור</button><button type="button" class="btn flex-1" data-do="decline">דחייה</button></div>`;
  // Cash is often marked the day after
  if (p.status === 'approved' && p.fair.status !== 'cancelled' && needsPayment(p) && p.payment !== 'paid')
    return html`<button type="button" class="btn ${p.payment === 'reported' && 'btn--main'} w-full" data-do="paid">${p.payment === 'reported' ? `אישור תשלום, ${shekels(p.price!)}` : 'סימון כשולם'}</button>`;
  return undefined;
}

export async function request({ id }: Params): Promise<Screen> {
  const [p, fairs] = await Promise.all([getParticipation(Number(id)), myFairs()]);
  if (!p || p.fair.producerId !== session().producer?.id) throw new Redirect('/my');
  const pastFairs = fairs.filter((f) => fairState(f) === 'ended' && f.id !== p.fairId);
  const [past, spots] = await Promise.all([orLater(participationsOf(pastFairs.map((f) => f.id)), []), orLater(assignments(p.fairId), [])]);
  const together = past.filter((x) => x.stallId === p.stallId && x.status === 'approved');
  const spot = spots.find((s) => s.participationId === p.id);
  const s = p.stall;
  const type = p.fair.types.find((t) => t.id === p.typeId);
  const phone = s.contact?.whatsapp;
  const bar = buttons(p);
  const live = fairIsLive(p.fair);
  return {
    title: s.name,
    ...(bar ? { bar } : { tab: 'fairs' as const }),
    body: html`
      ${backLink(`/manage/${p.fairId}`, p.fair.title)}
      <div class="flex items-center gap-3.5 pt-4">${stallPhoto(s, 'w-[4.5rem]')}
        <div class="min-w-0"><h1 class="title-l">${s.name}</h1><p class="muted">${listed(categoryList(s).join(', '), s.regions.join(', '))}</p><p>${status(statusOf(p, 'producer'), p.id)}</p></div></div>
      <div class="flex flex-wrap gap-2 py-4">
        ${s.instagram && html`<a class="btn flex-[1_0_40%] sm:flex-1" href="${instagramUrl(s.instagram)}" target="_blank" rel="noopener noreferrer">${logo('instagram')}אינסטגרם</a>`}
        <a class="btn flex-[1_0_40%] sm:flex-1" href="/chat/${p.id}">צ'אט</a>
        <a class="btn flex-[1_0_40%] sm:flex-1" href="/stall/${s.id}">פרופיל מלא</a>
        ${phone && html`<a class="btn flex-[1_0_40%] sm:flex-1" href="${whatsappLink(phone, `היי, בקשר ל${p.fair.title}`)}" target="_blank" rel="noopener noreferrer">${logo('whatsapp')}וואטסאפ</a>`}</div>
      ${p.typeLabel && html`<section class="rule py-3 flex items-center gap-4">${sizeDrawing(type ?? { code: sizeLabel(p.typeLabel), widthCm: null, depthCm: null }, 0.75)}
        <div class="flex-1 min-w-0"><h2 class="muted">ביקשו</h2><p class="heading">${listed(stallText(p.typeLabel), sizeText(type?.widthCm ?? null, type?.depthCm ?? null))}</p></div>${p.price !== null && html`<span class="size-price">${shekels(p.price)}</span>`}</section>`}
      ${p.reason && part('הסיבה לביטול', html`<p class="strong">${p.reason}</p>`)}
      ${p.note && part('הודעה', html`<p class="prose">${p.note}</p>`)}
      ${photoRow(p.photos, 'fair', 'תמונות ליריד הזה')}${photoRow(s.photos, 'profile', 'תמונות מהפרופיל')}
      ${p.answers.length > 0 && part('תשובות לשאלות שלך', html`<div>${p.answers.map((a) => pair(a.question, a.value))}</div>`)}
      ${s.description && part('על הדוכן', html`<p class="prose">${s.description}</p>`)}
      ${together.length > 0 && part('היסטוריה איתך', html`<div>${together.map((x) => pair(listed(x.fair.title, x.fair.startDate && shortDay(x.fair.startDate)), x.payment === 'paid' ? 'השתתפו ושילמו' : 'השתתפו'))}</div>`)}
      <div class="rule pt-2 flex flex-col items-start">
        ${p.status === 'approved' && live && html`<a class="link" href="/manage/${p.fairId}/map">${spot ? `מקום ${spot.label} במפה` : 'לשים במפה'}</a>`}
        ${p.status === 'approved' && needsPayment(p) && p.payment !== 'unpaid' && html`<button type="button" class="link" data-do="unpaid">${p.payment === 'paid' ? 'ביטול הסימון "שולם"' : 'התשלום לא התקבל'}</button>`}
        ${live && (p.status === 'approved' || (p.status === 'pending' && p.initiatedBy === 'producer')) && html`<button type="button" class="link link--danger" data-do="cancel">${p.status === 'approved' ? 'ביטול ההשתתפות' : 'ביטול ההזמנה'}</button>`}
      </div>`,
    mount(root) {
      on(root, 'click', '[data-photo]', (el) => openGallery(el.dataset.set === 'fair' ? p.photos : s.photos, Number(el.dataset.photo), s.name, categoryList(s).join(', ')));
      actions(root, { approve: () => approve(p), decline: () => decline(p), cancel: () => cancelTheirs(p), paid: () => pay(p, true), unpaid: () => pay(p, false) });
      return followLive();
    },
  };
}
