/** Everything a producer needs to decide about one stall, and to follow it after the decision. */
import { assignments } from '../api/fairs';
import { answer, cancel, getParticipation, participationsOf, setPayment } from '../api/participations';
import { myFairs } from '../api/fairs';
import { session } from '../api/session';
import { categoryList, fairState } from '../domain/fairs';
import { asksProducer, fairIsLive, needsPayment, statusChip } from '../domain/participations';
import type { Participation } from '../domain/types';
import { shortDay } from '../lib/dates';
import { html, on, type Html } from '../lib/html';
import { icon, WHATSAPP_ICON } from '../lib/icons';
import { dots, instagramUrl, shekels, sizeText } from '../lib/text';
import { whatsappLink } from '../lib/whatsapp';
import { Redirect, refresh, type Params, type Screen } from '../nav';
import { openGallery } from '../ui/gallery';
import { actions, avatar, backLink, chip } from '../ui/kit';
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
    text: 'הדוכן יראה שהבקשה נדחתה, ויוכל להגיש שוב. השיחה נשארת פתוחה.',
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

const photoRow = (photos: readonly string[], set: string, title: string): Html | false =>
  photos.length > 0 &&
  html`<section class="card card--pad flex flex-col gap-2"><h2 class="over">${title}</h2>
    <div class="grid grid-cols-4 gap-2">${photos.slice(0, 4).map((p, i) => html`<button type="button" class="photo" data-set="${set}" data-photo="${i}" aria-label="תמונה ${i + 1}"><img src="${p}" alt="" loading="lazy">${i === 3 && photos.length > 4 && html`<span class="photo-more">+${photos.length - 4}</span>`}</button>`)}</div></section>`;

function buttons(p: Participation): Html | undefined {
  if (asksProducer(p))
    return html`<div class="flex gap-2"><button type="button" class="btn btn--ok flex-[2]" data-do="approve">אישור</button><button type="button" class="btn btn--danger flex-1" data-do="decline">דחייה</button></div>`;
  // Cash is often marked the day after
  if (p.status === 'approved' && p.fair.status !== 'cancelled' && needsPayment(p) && p.payment !== 'paid')
    return html`<button type="button" class="btn ${p.payment === 'reported' ? 'btn--ok' : 'btn--line'} w-full" data-do="paid">${p.payment === 'reported' ? `אישור תשלום · ${shekels(p.price!)}` : 'סימון כשולם'}</button>`;
  return undefined;
}

export async function request({ id }: Params): Promise<Screen> {
  const p = await getParticipation(Number(id));
  if (!p || p.fair.producerId !== session().producer?.id) throw new Redirect('/my');
  const pastFairs = (await myFairs()).filter((f) => fairState(f) === 'ended' && f.id !== p.fairId);
  const [past, spots] = await Promise.all([participationsOf(pastFairs.map((f) => f.id)), assignments(p.fairId)]);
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
      <div class="flex flex-col gap-4">
        ${backLink(`/manage/${p.fairId}`, p.fair.title)}
        <div class="flex items-center gap-4">${avatar(s, 'avatar--l')}<div class="min-w-0"><h1 class="title-s">${s.name}</h1><p class="small muted">${categoryList(s).join(' · ')}</p><p class="small muted">${s.regions.join(' · ')}</p></div></div>
        <div>${chip(statusChip(p, 'producer'), p.id)}</div>
        <div class="flex flex-wrap gap-2">
          ${s.instagram && html`<a class="btn btn--quiet btn--s flex-1" href="${instagramUrl(s.instagram)}" target="_blank" rel="noopener noreferrer">${icon('instagram')}אינסטגרם</a>`}
          <a class="btn btn--quiet btn--s flex-1" href="/chat/${p.id}">${icon('chat')}צ'אט</a>
          <a class="btn btn--quiet btn--s flex-1" href="/stall/${s.id}">פרופיל מלא</a>
          ${phone && html`<a class="btn btn--soft btn--s flex-1" href="${whatsappLink(phone, `היי, בקשר ל${p.fair.title}`)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_ICON}וואטסאפ</a>`}</div>
        ${p.typeLabel && html`<section class="card card--pad"><h2 class="over">ביקשו</h2><p class="heading">${dots(p.typeLabel, sizeText(type?.widthCm ?? null, type?.depthCm ?? null), p.price !== null && shekels(p.price))}</p></section>`}
        ${p.reason && html`<p class="notice">סיבת הביטול: ${p.reason}</p>`}
        ${p.note && html`<section class="card card--pad"><h2 class="over">הודעה</h2><p class="prose">${p.note}</p></section>`}
        ${p.answers.length > 0 && html`<section class="card card--pad flex flex-col gap-2"><h2 class="over">תשובות לשאלות שלך</h2>${p.answers.map((a) => html`<p>${a.question} <span class="strong">${a.value}</span></p>`)}</section>`}
        ${photoRow(p.photos, 'fair', 'תמונות ליריד הזה')}${photoRow(s.photos, 'profile', 'תמונות מהפרופיל')}
        ${s.description && html`<section class="card card--pad"><h2 class="over">על הדוכן</h2><p class="prose">${s.description}</p></section>`}
        ${together.length > 0 && html`<section class="card card--pad flex flex-col gap-1"><h2 class="over">היסטוריה איתך</h2>${together.map((x) => html`<p>${dots(x.fair.title, x.fair.startDate && shortDay(x.fair.startDate))} · <span class="ok-text">${x.payment === 'paid' ? 'השתתפו ושילמו' : 'השתתפו'}</span></p>`)}</section>`}
        ${p.status === 'approved' && live && html`<a class="link self-start" href="/manage/${p.fairId}/map">${icon('pin')}${spot ? `מקום ${spot.label} במפה` : 'לשים במפה'}</a>`}
        ${p.status === 'approved' && needsPayment(p) && p.payment !== 'unpaid' && html`<button type="button" class="link self-start" data-do="unpaid">${p.payment === 'paid' ? 'ביטול הסימון "שולם"' : 'התשלום לא התקבל'}</button>`}
        ${live && (p.status === 'approved' || (p.status === 'pending' && p.initiatedBy === 'producer')) && html`<button type="button" class="link link--danger self-start" data-do="cancel">${p.status === 'approved' ? 'ביטול ההשתתפות' : 'ביטול ההזמנה'}</button>`}
      </div>`,
    mount(root) {
      on(root, 'click', '[data-photo]', (el) => openGallery(el.dataset.set === 'fair' ? p.photos : s.photos, Number(el.dataset.photo), s.name, categoryList(s).join(' · ')));
      actions(root, { approve: () => approve(p), decline: () => decline(p), cancel: () => cancelTheirs(p), paid: () => pay(p, true), unpaid: () => pay(p, false) });
      return followLive();
    },
  };
}
