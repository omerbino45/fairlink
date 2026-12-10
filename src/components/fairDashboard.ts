import { setParticipationStatus, setPayment, updatePaymentLink, withdrawParticipation } from '../lib/api';
import { formatFairDates, formatHours } from '../lib/dates';
import { esc } from '../lib/dom';
import { WHATSAPP_ICON, icon } from '../lib/icons';
import { isValidLink } from '../lib/validation';
import { whatsappLink } from '../lib/whatsapp';
import { countsFor, findBusiness, myFairs, participationsOfFair, selectFair, selectedFair, type AppStore } from '../state/appStore';
import type { AppState, Business, Fair, Participation } from '../types';
import type { ShowToast } from './toast';
import { attempt, businessCategories, emptyBox, fairFactsHTML, paymentChip, stallSpecText, statusChip, waitsOn } from './ui';

interface DashboardOptions {
  toast: ShowToast;
  onOpenFair: (fair?: Fair) => void;
  onOpenGallery: (businessId: number, photoIndex: number) => void;
}

/** Message for the stalls' WhatsApp group: fair details, who is in, and the payment link. */
function groupMessage(fair: Fair, approved: readonly Business[], paymentLink: string): string {
  return [
    `שלום לכולם, ברוכים הבאים ל"${fair.title}"!`,
    `${formatFairDates(fair.startsAt, fair.endsAt)}, ${formatHours(fair.startsAt, fair.endsAt)}`,
    [fair.address, fair.city].filter(Boolean).join(', '),
    '',
    'הדוכנים המאושרים:',
    ...approved.map((b) => `• ${b.name}`),
    ...(paymentLink ? ['', `תשלום על הדוכן: ${paymentLink}`] : []),
  ].join('\n');
}

/** Phone numbers of the approved stalls, ready to paste into a new WhatsApp group. */
function approvedNumbers(s: AppState, list: readonly Participation[]): string[] {
  return list.map((p) => s.businessPrivate[p.businessId]?.whatsapp).filter((n): n is string => !!n);
}

/** The producer's fairs: pick a fair, see who applied, approve, track payment and message the group. */
export function mountFairDashboard(root: HTMLElement, store: AppStore, { toast, onOpenFair, onOpenGallery }: DashboardOptions): void {
  const row = (s: AppState, p: Participation) => {
    const b = findBusiness(s, p.businessId);
    if (!b) return '';
    const spec = p.stall ?? { widthCm: b.widthCm, depthCm: b.depthCm, needsPower: b.needsPower };
    const phone = s.businessPrivate[b.id]?.whatsapp;
    let actions = '';
    if (waitsOn(p, 'producer')) {
      actions = `<button type="button" data-act="approve" data-id="${p.id}" class="btn btn-accent btn-sm">${icon('check')}אישור</button>
                 <button type="button" data-act="decline" data-id="${p.id}" class="btn btn-quiet btn-sm">דחייה</button>`;
    } else if (p.status === 'approved') {
      actions = `<button type="button" data-act="${p.payment === 'paid' ? 'unpay' : 'pay'}" data-id="${p.id}" class="btn btn-quiet btn-sm" aria-pressed="${p.payment === 'paid'}">${p.payment === 'paid' ? 'סימון כלא שולם' : 'סימון כשולם'}</button>
                 ${phone ? `<a href="${esc(whatsappLink(phone, `היי ${b.name}, לגבי "${s.fairs.find((f) => f.id === p.fairId)?.title ?? 'היריד'}":`))}" target="_blank" rel="noopener" class="btn btn-quiet btn-sm btn-square" aria-label="וואטסאפ אל ${esc(b.name)}">${WHATSAPP_ICON}</a>` : ''}`;
    } else if (p.status === 'pending') {
      actions = `<button type="button" data-act="withdraw" data-id="${p.id}" class="btn btn-quiet btn-sm">ביטול ההזמנה</button>`;
    }
    return `
      <li class="card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <button type="button" data-photo="${b.id}" class="zoom shrink-0 w-16 h-16 rounded-2xl overflow-hidden bg-sand" aria-label="תמונות של ${esc(b.name)}">
            ${b.photos[0] ? `<img src="${esc(b.photos[0])}" alt="" loading="lazy" class="w-full h-full object-cover">` : ''}
          </button>
          <div class="min-w-0 flex flex-col gap-1">
            <strong class="text-[16px] leading-snug truncate">${esc(b.name)}</strong>
            <span class="text-[14px] text-ink-muted">${esc(businessCategories(b).join(', '))} · דוכן ${stallSpecText(spec)}</span>
            ${p.note ? `<span class="text-[14px] text-ink-soft bg-paper rounded-xl px-3 py-2 ring-1 ring-inset ring-line">${icon('chat', 'w-4 h-4 inline -mt-0.5 opacity-60')} ${esc(p.note)}</span>` : ''}
            <span class="flex flex-wrap gap-1.5">${statusChip(p, 'producer')}${paymentChip(p)}</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:justify-end">${actions}</div>
      </li>`;
  };

  const group = (title: string, items: string[], hint = '') =>
    items.length
      ? `<section class="flex flex-col gap-3"><h3 class="text-xl flex items-center gap-2">${title}<span class="tabnums text-ink-muted text-base font-sans font-bold">${items.length}</span></h3>${hint ? `<p class="text-[14px] text-ink-muted -mt-1">${hint}</p>` : ''}<ul class="flex flex-col gap-2.5">${items.join('')}</ul></section>`
      : '';

  const render = () => {
    const s = store.get();
    const mine = myFairs(s);
    const fair = selectedFair(s);
    if (!fair) {
      root.innerHTML = emptyBox(
        'עוד אין לך ירידים',
        'פותחים יריד עם כתובת, תאריך ומחיר לדוכן. הוא מופיע מיד בלוח של בעלי הדוכנים, ואפשר להזמין אליו דוכנים מהקטלוג.',
        `<button type="button" data-new class="btn btn-accent mt-2">פתיחת יריד חדש</button>`,
      );
      return;
    }
    const list = participationsOfFair(s, fair.id);
    const approved = list.filter((p) => p.status === 'approved');
    const paid = approved.filter((p) => p.payment === 'paid').length;
    const c = countsFor(s, fair.id);
    const pay = s.fairPrivate[fair.id]?.paymentLink ?? '';
    const numbers = approvedNumbers(s, approved);
    const approvedBusinesses = approved.map((p) => findBusiness(s, p.businessId)).filter((b): b is Business => !!b);

    root.innerHTML = `
      <div class="flex flex-col gap-8">
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="בחירת יריד">
          ${mine.map((f) => `<button type="button" class="pill" data-fair="${f.id}" aria-pressed="${f.id === fair.id}">${esc(f.title)}</button>`).join('')}
          <button type="button" data-new class="link ms-1">${icon('plus', 'w-4 h-4')}יריד חדש</button>
        </div>

        <div class="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div class="lg:col-span-5 flex flex-col gap-4 lg:sticky lg:top-24">
            <div class="rounded-3xl bg-primary text-paper overflow-hidden flex flex-col">
              <div class="awning-edge" aria-hidden="true"></div>
              ${fair.coverPhoto ? `<img src="${esc(fair.coverPhoto)}" alt="" class="w-full aspect-[16/7] object-cover">` : ''}
              <div class="p-6 flex flex-col gap-4">
              <div class="flex items-start justify-between gap-3">
                <h2 class="text-3xl text-paper leading-tight">${esc(fair.title)}</h2>
                <button type="button" data-edit class="btn btn-sm bg-white/10 text-paper hover:bg-white/20 shrink-0">${icon('edit', 'w-4 h-4')}עריכה</button>
              </div>
              ${fairFactsHTML(fair, 'text-[15px] text-paper/85')}
              <dl class="grid grid-cols-3 gap-2 border-t border-paper/20 pt-4 text-center">
                <div><dd class="tabnums font-display text-3xl text-sun">${c.approved}${fair.stallCount ? `<span class="text-lg text-paper/60">/${fair.stallCount}</span>` : ''}</dd><dt class="text-[13px] text-paper/75">מאושרים</dt></div>
                <div><dd class="tabnums font-display text-3xl text-sun">${list.filter((p) => waitsOn(p, 'producer')).length}</dd><dt class="text-[13px] text-paper/75">מחכים לך</dt></div>
                <div><dd class="tabnums font-display text-3xl text-sun">${paid}/${approved.length}</dd><dt class="text-[13px] text-paper/75">שילמו</dt></div>
              </dl>
              </div>
            </div>

            <form data-pay-form class="card p-5 flex flex-col gap-3" novalidate>
              <label class="field-label" for="pay-link">קישור לתשלום (ביט, פייבוקס)
                <input id="pay-link" type="url" dir="ltr" class="field text-right" value="${esc(pay)}" placeholder="https://">
              </label>
              <p class="text-[13px] text-ink-muted">מוצג רק לדוכנים שאישרתם, אצלם במסך "הירידים שלי".</p>
              <div class="flex flex-wrap gap-2">
                <button type="submit" class="btn btn-primary btn-sm">שמירה</button>
                ${pay ? `<button type="button" data-copy="${esc(pay)}" class="btn btn-quiet btn-sm">העתקת הקישור</button>` : ''}
              </div>
            </form>

            <div class="card p-5 flex flex-col gap-3">
              <h3 class="text-lg">קבוצת וואטסאפ לדוכנים</h3>
              <p class="text-[14px] text-ink-muted leading-relaxed">פותחים קבוצה חדשה בוואטסאפ, מדביקים את המספרים, ושולחים הודעת פתיחה עם פרטי היריד וקישור התשלום.</p>
              <div class="flex flex-wrap gap-2">
                <button type="button" data-copy="${esc(numbers.map((n) => `+${n}`).join(', '))}" class="btn btn-quiet btn-sm" ${numbers.length ? '' : 'disabled'}>העתקת המספרים (${numbers.length})</button>
                <a href="${esc(`https://wa.me/?text=${encodeURIComponent(groupMessage(fair, approvedBusinesses, pay))}`)}" target="_blank" rel="noopener" class="btn btn-quiet btn-sm ${approved.length ? '' : 'pointer-events-none opacity-50'}" ${approved.length ? '' : 'aria-disabled="true" tabindex="-1"'}>${WHATSAPP_ICON}הודעת פתיחה</a>
              </div>
            </div>
          </div>

          <div class="lg:col-span-7 flex flex-col gap-8">
            ${
              list.length === 0
                ? emptyBox('עוד אין דוכנים ביריד', 'מזמינים דוכנים מהקטלוג, או מחכים לבקשות מלוח הירידים.', '<button type="button" data-catalog class="btn btn-accent mt-2">לקטלוג הדוכנים</button>')
                : [
                    group('מחכים לאישורך', list.filter((p) => waitsOn(p, 'producer')).map((p) => row(s, p)), 'דוכנים שביקשו להשתתף ביריד'),
                    group('מאושרים', approved.map((p) => row(s, p))),
                    group('הזמנות שנשלחו', list.filter((p) => p.status === 'pending' && p.initiatedBy === 'producer').map((p) => row(s, p)), 'מחכים לתשובה של הדוכן'),
                    group('נדחו או בוטלו', list.filter((p) => p.status === 'declined' || p.status === 'cancelled').map((p) => row(s, p))),
                  ].join('')
            }
          </div>
        </div>
      </div>`;
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-new]')) return onOpenFair();
    if (t.closest('[data-edit]')) {
      const f = selectedFair(store.get());
      return f ? onOpenFair(f) : undefined;
    }
    if (t.closest('[data-catalog]')) return store.set({ producerTab: 'catalog' });
    const fairBtn = t.closest<HTMLElement>('[data-fair]');
    if (fairBtn) return selectFair(store, Number(fairBtn.dataset.fair));
    const photo = t.closest<HTMLElement>('[data-photo]');
    if (photo) return onOpenGallery(Number(photo.dataset.photo), 0);
    const copy = t.closest<HTMLElement>('[data-copy]');
    if (copy) {
      void navigator.clipboard.writeText(copy.dataset.copy ?? '').then(
        () => toast('הועתק'),
        () => toast('ההעתקה נכשלה'),
      );
      return;
    }
    const act = t.closest<HTMLButtonElement>('[data-act]');
    if (!act) return;
    const id = Number(act.dataset.id);
    const name = (() => {
      const p = store.get().participations.find((x) => x.id === id);
      return p ? (findBusiness(store.get(), p.businessId)?.name ?? '') : '';
    })();
    void attempt(act, toast, async () => {
      switch (act.dataset.act) {
        case 'approve':
          await setParticipationStatus(store, id, 'approved');
          return toast(`"${name}" אושר/ה ליריד`);
        case 'decline':
          await setParticipationStatus(store, id, 'declined');
          return toast(`הבקשה של "${name}" נדחתה`);
        case 'pay':
          await setPayment(store, id, 'paid');
          return toast(`"${name}" סומן/ה כשילם/ה`);
        case 'unpay':
          await setPayment(store, id, 'unpaid');
          return;
        case 'withdraw':
          await withdrawParticipation(store, id);
          return toast(`ההזמנה ל"${name}" בוטלה`);
      }
    });
  });

  root.addEventListener('submit', (e) => {
    const form = (e.target as HTMLElement).closest<HTMLFormElement>('[data-pay-form]');
    if (!form) return;
    e.preventDefault();
    const fair = selectedFair(store.get());
    const value = form.querySelector<HTMLInputElement>('#pay-link')!.value;
    if (!fair) return;
    if (!isValidLink(value)) return toast('הקישור צריך להתחיל ב-https://');
    void attempt(form.querySelector<HTMLButtonElement>('[type=submit]'), toast, async () => {
      await updatePaymentLink(store, fair.id, value);
      toast('קישור התשלום נשמר');
    });
  });

  store.subscribe((s, p) => {
    if (s.role !== 'producer' || s.producerTab !== 'fairs') return;
    if (
      s.role !== p.role ||
      s.producerTab !== p.producerTab ||
      s.fairs !== p.fairs ||
      s.participations !== p.participations ||
      s.selectedFairId !== p.selectedFairId ||
      s.fairPrivate !== p.fairPrivate ||
      s.businessPrivate !== p.businessPrivate ||
      s.counts !== p.counts ||
      s.businesses !== p.businesses
    )
      render();
  });
  render();
}
