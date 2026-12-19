/** Running one fair: the stalls, the map, and the page itself. */
import { assign, assignments, getFair, getMap, payDetails, saveFair, setFairStatus, unassign } from '../api/fairs';
import { participationsOf } from '../api/participations';
import { session } from '../api/session';
import { CATEGORIES } from '../data/constants';
import { categoryList, fairState, whenText, whenWhere } from '../domain/fairs';
import { asksProducer, countLines, fairIsLive, GROUPS, needsPayment, statusChip, toLines, waitsForProducer, type GroupId, type Line } from '../domain/participations';
import { summarize, uid } from '../domain/questions';
import type { Assignment, Fair, ManualStall, Participation, Spot } from '../domain/types';
import { ago } from '../lib/dates';
import { find, flag, html, on, type Html } from '../lib/html';
import { icon, WHATSAPP_ICON } from '../lib/icons';
import { dots, handle, instagramUrl, plain, sizeText } from '../lib/text';
import { normalizePhone, whatsappLink } from '../lib/whatsapp';
import { Redirect, refresh, type Params, type Screen } from '../nav';
import { actions, avatar, backLink, badge, chip, complain, copy, empty, fairChip, field, isPhone, share, showError, valueOf } from '../ui/kit';
import { mapView } from '../ui/mapView';
import { confirmSheet, openSheet, type Sheet } from '../ui/sheet';
import { toast } from '../ui/toast';
import { followLive } from './myFairs';
import { approve, cancelTheirs, decline, pay } from './request';

type TabId = 'stalls' | 'map' | 'page';

async function load(id: string | undefined): Promise<Fair> {
  const fair = await getFair(Number(id));
  if (!fair || fair.producerId !== session().producer?.id) throw new Redirect('/my');
  if (fair.status === 'draft') throw new Redirect(`/fair/${fair.id}/edit/details`);
  return fair;
}

const head = (fair: Fair, tab: TabId, waiting = 0): Html => {
  const item = (id: TabId, href: string, label: string, extra?: Html | null) => html`<a href="${href}" aria-current="${String(id === tab)}">${label}${extra}</a>`;
  return html`${backLink('/my', 'הירידים שלי')}
    <div><div class="flex items-start justify-between gap-2"><h1 class="title">${fair.title}</h1>${fairChip(fair)}</div><p class="small muted">${whenWhere(fair)}</p></div>
    <nav class="seg" aria-label="ניהול היריד">${item('stalls', `/manage/${fair.id}`, 'דוכנים', badge(waiting))}${!fair.externalUrl && item('map', `/manage/${fair.id}/map`, 'מפה')}${item('page', `/manage/${fair.id}/page`, 'עמוד')}</nav>`;
};

/* ---------- stalls ---------- */
const chosen = { fair: 0, group: '' as GroupId | '', category: '' };

function appLine(p: Participation, spot?: Assignment): Html {
  const asks = asksProducer(p);
  return html`<article class="card card--pad flex flex-col gap-3">
    <a class="flex items-center gap-3" href="/request/${p.id}">${avatar(p.stall)}
      <span class="flex-1 min-w-0"><span class="heading block">${p.stall.name}</span><span class="small muted">${dots(categoryList(p.stall)[0], p.typeLabel, spot && `מקום ${spot.label}`, ago(p.updatedAt))}</span></span>${chip(statusChip(p, 'producer'), p.id)}</a>
    ${asks && html`<div class="flex gap-2"><button type="button" class="btn btn--ok btn--s flex-1" data-do="approve" data-id="${p.id}">אישור</button><button type="button" class="btn btn--quiet btn--s flex-1" data-do="decline" data-id="${p.id}">דחייה</button></div>`}
    ${p.status === 'approved' && p.fair.status !== 'cancelled' && needsPayment(p) && p.payment !== 'paid' && html`<button type="button" class="btn btn--s ${p.payment === 'reported' ? 'btn--ok' : 'btn--quiet'}" data-do="paid" data-id="${p.id}">${p.payment === 'reported' ? 'אישור תשלום' : 'סימון כשולם'}</button>`}
    ${p.status === 'pending' && p.initiatedBy === 'producer' && fairIsLive(p.fair) && html`<button type="button" class="link self-start small" data-do="cancel" data-id="${p.id}">ביטול ההזמנה</button>`}
  </article>`;
}

const manualLine = (fair: Fair, a: Assignment): Html => html`<a class="card row" href="/manage/${fair.id}/map">${avatar({ name: a.manual!.name, logo: '' })}
  <span class="flex-1 min-w-0"><span class="heading block">${a.manual!.name}</span><span class="small muted">${dots(a.manual!.category, `מקום ${a.label}`)}</span></span>${chip({ text: a.manual!.paid ? 'ידני · שילם' : 'ידני', tone: a.manual!.paid ? 'ok' : '' })}</a>`;

function groupMessage(fair: Fair, approved: readonly Participation[], payText: string): string {
  return plain(
    [`שלום לכולם, ברוכים הבאים ל"${fair.title}"!`, whenText(fair), [fair.address, fair.city].filter(Boolean).join(', '), '', 'הדוכנים המאושרים:', ...approved.map((p) => `• ${p.stall.name}`), ...(payText ? ['', payText] : [])].join('\n'),
  );
}

export async function manageStalls({ id }: Params): Promise<Screen> {
  const fair = await load(id);
  const [all, spots, details] = await Promise.all([participationsOf([fair.id]), assignments(fair.id), payDetails(fair.id)]);
  const lines = toLines(all, spots);
  const waiting = all.filter((p) => waitsForProducer(p)).length;
  if (chosen.fair !== fair.id) Object.assign(chosen, { fair: fair.id, group: '', category: '' });
  const approved = all.filter((p) => p.status === 'approved');
  const summary = summarize(fair.questions, approved.map((p) => p.answers));
  const phones = [...approved.map((p) => p.stall.contact?.whatsapp ?? ''), ...spots.map((a) => a.manual?.phone ?? '')].filter(Boolean);

  const list = (): Html => {
    if (chosen.group && !lines.some((l) => l.groups.includes(chosen.group as GroupId))) chosen.group = ''; // the last one there has moved on
    const { groups, categories } = countLines(lines, chosen.group);
    if (chosen.category && !categories.has(chosen.category)) chosen.category = '';
    const fits = (l: Line) => (!chosen.group || l.groups.includes(chosen.group)) && (!chosen.category || l.categories.includes(chosen.category));
    // Whoever waits for the producer comes first
    const shown = lines.filter(fits).sort((a, b) => Number(!!b.participation && waitsForProducer(b.participation)) - Number(!!a.participation && waitsForProducer(a.participation)));
    const pill = (kind: 'group' | 'category', value: string, label: string, n?: number) =>
      html`<button type="button" class="pill" data-pick="${kind}" data-value="${value}" aria-pressed="${String(chosen[kind] === value)}">${label}${n !== undefined && html` <span class="nums">${n}</span>`}</button>`;
    return html`
      <div class="scroll-x" role="group" aria-label="לפי מצב">${pill('group', '', 'הכל')}${GROUPS.filter((g) => groups.has(g.id)).map((g) => pill('group', g.id, g.label, groups.get(g.id)))}</div>
      ${categories.size > 0 && html`<div class="scroll-x" role="group" aria-label="לפי קטגוריה">${pill('category', '', 'כל הקטגוריות')}${[...categories].sort((a, b) => b[1] - a[1]).map(([c, n]) => pill('category', c, c, n))}</div>`}
      <div class="flex flex-col gap-3">${shown.map((l) => (l.participation ? appLine(l.participation, l.assignment) : manualLine(fair, l.assignment!)))}</div>`;
  };

  const get = (el: HTMLElement) => all.find((p) => p.id === Number(el.dataset.id))!;
  return {
    title: fair.title,
    tab: 'fairs',
    body: html`<div class="flex flex-col gap-4">${head(fair, 'stalls', waiting)}
      ${fair.externalUrl
        ? html`<p class="panel">ההרשמה ליריד הזה היא בקישור שלך, אז הבקשות לא מגיעות לכאן. כשהיריד מתמלא, סוגרים את ההרשמה בלשונית "עמוד".</p>`
        : lines.length ? html`<div class="flex flex-col gap-3" data-list>${list()}</div>` : empty('עוד אין דוכנים ביריד הזה. אפשר לשתף את הקישור, או להזמין דוכנים מהבית.', html`<a class="link" href="/">לדוכנים שמתאימים לך</a>`)}
      ${summary.length > 0 && html`<section class="card card--pad flex flex-col gap-2"><h2 class="over">סיכום התשובות של המאושרים</h2>${summary.map((s) => html`<p>${s.question} <span class="strong">${s.counts.map((c) => `${c.value} ${c.n}`).join(' · ')}</span></p>`)}</section>`}
      <div class="flex flex-col gap-2">
        ${fairIsLive(fair) && html`<button type="button" class="btn btn--line" data-do="share">${icon('share')}שיתוף קישור ליריד</button>`}
        ${phones.length > 0 && html`<div class="flex flex-wrap gap-2"><button type="button" class="btn btn--quiet btn--s flex-1" data-do="phones">${icon('copy')}העתקת הטלפונים (${phones.length})</button>
          ${fairIsLive(fair) && html`<a class="btn btn--quiet btn--s flex-1" href="${whatsappLink('', groupMessage(fair, approved, details?.payText ?? ''))}" target="_blank" rel="noopener noreferrer">${WHATSAPP_ICON}הודעת פתיחה לקבוצה</a>`}</div>`}</div></div>`,
    mount(root) {
      on(root, 'click', '[data-pick]', (el) => {
        Object.assign(chosen, { [el.dataset.pick!]: el.dataset.value });
        find(root, '[data-list]').innerHTML = String(list());
      });
      actions(root, {
        approve: (el) => approve(get(el)),
        decline: (el) => decline(get(el)),
        cancel: (el) => cancelTheirs(get(el)),
        paid: (el) => pay(get(el), true),
        share: () => share(fair.title, `/fair/${fair.id}`),
        phones: () => copy(phones.map((p) => `+${normalizePhone(p)}`).join(', '), 'הטלפונים הועתקו'),
      });
      return followLive();
    },
  };
}

/* ---------- map ---------- */
function manualSheet(fair: Fair, spot: Spot, now: ManualStall | null): void {
  const m = now ?? { name: '', category: '', phone: '', instagram: '', note: '', paid: false };
  const sheet = openSheet(
    'דוכן ידני',
    html`${field({ name: 'name', label: 'שם הדוכן', value: m.name, required: true, max: 80 })}
      <hr class="divider"><p class="over">לא חובה</p>
      <label class="flex flex-col gap-1.5"><span class="label">קטגוריה</span><select class="field" name="category"><option value=""></option>${[...CATEGORIES, 'אחר'].map((c) => html`<option ${flag(c === m.category, 'selected')}>${c}</option>`)}</select></label>
      ${field({ name: 'phone', label: 'טלפון', type: 'tel', value: m.phone, placeholder: '050-0000000', max: 30 })}
      ${field({ name: 'instagram', label: 'אינסטגרם', value: m.instagram, placeholder: '@name', max: 60, attrs: html`dir="ltr"` })}
      ${field({ name: 'note', label: 'הערה', value: m.note, placeholder: 'למשל: מביאים מקרר', max: 300 })}
      <label class="flex items-center gap-3 min-h-[2.75rem]"><input type="checkbox" name="paid" ${flag(m.paid, 'checked')}><span class="strong">שילם</span></label>
      <p class="hint text-center">רק אתם רואים אותו. הוא לא מקבל הודעות.</p>
      <button type="button" class="btn btn--main" data-do="save">${now ? 'שמירה' : 'הוספה למפה'}</button>`,
    { sub: `מקום ${spot.label}` },
  );
  actions(sheet.el, {
    async save() {
      const name = valueOf(sheet.el, 'name');
      if (!name) complain(sheet.el, 'name', 'חסר שם הדוכן.');
      const phone = valueOf(sheet.el, 'phone');
      if (phone && !isPhone(phone)) complain(sheet.el, 'phone', 'מספר הטלפון לא תקין.');
      const manual: ManualStall = {
        name, category: valueOf(sheet.el, 'category'), phone, instagram: handle(valueOf(sheet.el, 'instagram')),
        note: valueOf(sheet.el, 'note'), paid: find<HTMLInputElement>(sheet.el, '[name=paid]').checked,
      };
      await assign(fair.id, spot.id, { manual });
      sheet.close();
      await refresh();
    },
  });
}

function spotSheet(fair: Fair, spot: Spot, here: Assignment | undefined, all: readonly Participation[], homeless: readonly Participation[]): void {
  const type = fair.types.find((t) => t.id === spot.type);
  const sub = dots(type && dots(type.code, type.name), type && sizeText(type.widthCm, type.depthCm), here ? 'תפוס' : 'פנוי');
  const p = here?.participationId ? all.find((x) => x.id === here.participationId) : undefined;
  const m = here?.manual;
  const leave = html`<button type="button" class="link link--danger self-center" data-do="free">פינוי המקום</button>`;
  const sheet: Sheet = openSheet(
    `מקום ${spot.label}`,
    p
      ? html`<a class="card row" href="/request/${p.id}">${avatar(p.stall)}<span class="flex-1"><span class="heading block">${p.stall.name}</span><span class="small muted">${p.typeLabel}</span></span>${chip(statusChip(p, 'producer'))}</a>${leave}`
      : m
        ? html`<div class="card card--pad flex flex-col gap-1"><p class="heading">${m.name}</p><p class="small muted">${dots('ידני', m.category, m.paid ? 'שילם' : 'לא שילם')}</p>${m.note && html`<p>${m.note}</p>`}
              <div class="flex gap-2 pt-2">${m.phone && html`<a class="btn btn--soft btn--s" href="${whatsappLink(m.phone, `היי, בקשר ל${fair.title}`)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_ICON}וואטסאפ</a>`}${m.instagram && html`<a class="btn btn--quiet btn--s" href="${instagramUrl(m.instagram)}" target="_blank" rel="noopener noreferrer">אינסטגרם</a>`}</div></div>
            <button type="button" class="btn btn--line" data-do="manual">עריכה</button>${leave}`
        : html`<h3 class="heading">מי עומד כאן?</h3>
            ${homeless.length ? homeless.map((x) => html`<button type="button" class="card row" data-do="put" data-id="${x.id}">${avatar(x.stall)}<span class="flex-1 min-w-0"><span class="heading block">${x.stall.name}</span><span class="small muted">${dots(categoryList(x.stall)[0], x.typeLabel)}</span></span><span class="link">לשים כאן</span></button>`) : html`<p class="muted">לכל הדוכנים שאושרו כבר יש מקום.</p>`}
            <button type="button" class="btn btn--line" data-do="manual">+ דוכן שלא מהאפליקציה</button>`,
    { sub },
  );
  const done = async () => {
    sheet.close();
    await refresh();
  };
  actions(sheet.el, {
    free() {
      if (!m) return unassign(fair.id, spot.id).then(done);
      sheet.close(); // a stall from outside the app is written down only here
      confirmSheet({ title: `פינוי מקום ${spot.label}`, text: `הפרטים של ${m.name} יימחקו. הם לא שמורים בשום מקום אחר.`, confirm: 'פינוי המקום', tone: 'danger', act: () => unassign(fair.id, spot.id).then(refresh) });
    },
    put: (el) => assign(fair.id, spot.id, { participationId: Number(el.dataset.id) }).then(done),
    manual() {
      sheet.close();
      manualSheet(fair, spot, m ?? null);
    },
  });
}

export async function manageMap({ id }: Params): Promise<Screen> {
  const fair = await load(id);
  if (fair.externalUrl) throw new Redirect(`/manage/${fair.id}`);
  const [map, spots, all] = await Promise.all([getMap(fair.id), assignments(fair.id), participationsOf([fair.id])]);
  const homeless = all.filter((p) => p.status === 'approved' && !spots.some((a) => a.participationId === p.id));
  const block = fair.blocks.find((b) => b.type === 'map');
  const visible = !!block && !block.hidden;
  return {
    title: `מפה · ${fair.title}`,
    tab: 'fairs',
    body: html`<div class="flex flex-col gap-4">${head(fair, 'map', all.filter((p) => waitsForProducer(p)).length)}
      ${map.spots.length || map.areas.length
        ? html`<div>${mapView(map, { types: fair.types, assigned: spots, mode: 'pick' })}</div>
            ${homeless.length > 0 && fairIsLive(fair) && html`<p class="panel"><span class="strong">עוד אין להם מקום: </span>${homeless.map((p) => p.stall.name).join(', ')}</p>`}
            ${fair.status !== 'cancelled' && html`<a class="btn btn--line" href="/manage/${fair.id}/map/edit">עריכת המפה</a>`}
            ${fairIsLive(fair) && html`<label class="flex items-center gap-3 min-h-[2.75rem]"><input type="checkbox" data-visible ${flag(visible, 'checked')}><span><span class="strong block">להציג את המפה בעמוד היריד</span><span class="hint">דוכנים רואים את המקומות, לא מי עומד איפה</span></span></label>`}`
        : empty('עוד אין מפה ליריד הזה. היא לא חובה.', fairIsLive(fair) ? html`<a class="btn btn--main" href="/manage/${fair.id}/map/edit">בניית מפה</a>` : undefined)}</div>`,
    mount(root) {
      on(root, 'click', '[data-place]', (el) => {
        const spot = map.spots.find((s) => s.id === el.dataset.place);
        const here = spots.find((a) => a.spotId === spot?.id);
        if (spot && (here || fair.status !== 'cancelled')) spotSheet(fair, spot, here, all, homeless);
      });
      on(root, 'change', '[data-visible]', (el) => {
        const on = (el as HTMLInputElement).checked;
        (el as HTMLInputElement).disabled = true; // one change at a time
        const blocks = block ? fair.blocks.map((b) => (b === block ? { ...b, hidden: !on } : b)) : [...fair.blocks, { id: uid(), type: 'map' as const }];
        saveFair(fair.id, { blocks }).then(() => toast(on ? 'המפה מוצגת בעמוד' : 'המפה מוסתרת מהדוכנים'), showError).then(refresh);
      });
      return followLive();
    },
  };
}

/* ---------- page ---------- */
export async function managePage({ id }: Params): Promise<Screen> {
  const fair = await load(id);
  const waiting = (await participationsOf([fair.id])).filter((p) => waitsForProducer(p)).length;
  const state = fairState(fair);
  const live = state === 'open' || state === 'closed';
  const edit = (step: string, title: string, text: string) =>
    html`<a class="row" href="/fair/${fair.id}/edit/${step}"><span class="flex-1"><span class="strong block">${title}</span><span class="small muted">${text}</span></span><span class="muted">${icon('chevronLeft')}</span></a>`;
  const change = async (status: 'open' | 'closed', done: string) => {
    await setFairStatus(fair.id, status);
    toast(done);
    await refresh();
  };
  return {
    title: `עמוד · ${fair.title}`,
    tab: 'fairs',
    body: html`<div class="flex flex-col gap-4">${head(fair, 'page', waiting)}
      <div class="flex gap-2"><a class="btn btn--line flex-1" href="/fair/${fair.id}">איך זה נראה לדוכנים</a>${live && html`<button type="button" class="btn btn--quiet" data-do="share" aria-label="שיתוף קישור ליריד">${icon('share')}</button>`}</div>
      ${live &&
      html`<section class="flex flex-col gap-2"><h2 class="over">עריכה</h2><div class="card rows">
          ${edit('details', 'פרטים', 'שם, תאריך, שעות, מקום ותמונה')}${edit('page', fair.externalUrl ? 'קישור להרשמה' : 'עמוד היריד', fair.externalUrl ? 'הטופס או האתר שלך' : 'קוביות וסוגי דוכנים')}
          ${!fair.externalUrl && html`${edit('questions', 'שאלות לדוכן', `${fair.questions.length || 'אין'} שאלות`)}${edit('publish', 'תשלום', 'איך משלמים ועד מתי')}`}</div>
          <p class="hint">שינוי בתאריך, בשעות או במקום נשלח לדוכנים כהודעה. מי שכבר אושר משלם את המחיר שאושר לו.</p></section>
        <section class="flex flex-col gap-2"><h2 class="over">מצב היריד</h2>
          ${state === 'open'
            ? html`<button type="button" class="btn btn--quiet" data-do="close">סגירת הרשמה</button><p class="hint">היריד יורד מהפיד. בקשות שכבר מחכות נשארות, ואפשר עדיין להזמין.</p>`
            : html`<button type="button" class="btn btn--ok" data-do="open">פתיחת ההרשמה מחדש</button>`}
          <button type="button" class="link link--danger self-start" data-do="cancel">ביטול היריד</button></section>`}
      ${!live && html`<p class="panel">${state === 'ended' ? 'היריד הסתיים ונשמר בהיסטוריה.' : 'היריד בוטל ונשמר בהיסטוריה.'}</p>`}</div>`,
    mount(root) {
      actions(root, {
        share: () => share(fair.title, `/fair/${fair.id}`),
        close: () => change('closed', 'ההרשמה נסגרה'),
        open: () => change('open', 'ההרשמה נפתחה'),
        cancel: () =>
          confirmSheet({
            title: 'ביטול היריד',
            text: 'כל הדוכנים שבקשר עם היריד יקבלו הודעה שהוא בוטל. אי אפשר לחזור מזה.',
            confirm: 'ביטול היריד',
            tone: 'danger',
            act: async () => {
              await setFairStatus(fair.id, 'cancelled');
              await refresh();
            },
          }),
      });
      return followLive();
    },
  };
}
