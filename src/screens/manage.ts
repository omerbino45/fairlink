/** Running one fair: the stalls, the map, and the page itself. */
import { assign, assignments, getFair, getMap, payDetails, saveFair, setFairStatus, unassign } from '../api/fairs';
import { participationsOf } from '../api/participations';
import { session } from '../api/session';
import { CATEGORIES } from '../data/constants';
import { categoryList, FAIR_STATUS, fairState, whenText } from '../domain/fairs';
import { asksProducer, countLines, fairIsLive, GROUPS, needsPayment, statusOf, toLines, waitsForProducer, type GroupId, type Line } from '../domain/participations';
import { summarize, uid } from '../domain/questions';
import { sizeLabel, stallText, typeName } from '../domain/sizes';
import type { Assignment, Fair, ManualStall, Participation, Spot } from '../domain/types';
import { ago } from '../lib/dates';
import { find, flag, html, on, type Html } from '../lib/html';
import { icon, logo } from '../lib/icons';
import { orLater } from '../lib/memory';
import { handle, instagramUrl, listed, plain, sizeText } from '../lib/text';
import { normalizePhone, whatsappLink } from '../lib/whatsapp';
import { Redirect, refresh, type Params, type Screen } from '../nav';
import { actions, backLink, badge, complain, copy, dayPlace, empty, field, hero, isPhone, share, showError, stallPhoto, status, valueOf } from '../ui/kit';
import { mapView } from '../ui/mapView';
import { confirmSheet, openSheet, type Sheet } from '../ui/sheet';
import { toast } from '../ui/toast';
import { followLive } from './myFairs';
import { approve, cancelTheirs, decline, pay } from './request';
import { chosen, look } from './manageView';

type TabId = 'stalls' | 'map' | 'page';

async function load(id: string | undefined): Promise<Fair> {
  const fair = await getFair(Number(id));
  if (!fair || fair.producerId !== session().producer?.id) throw new Redirect('/my');
  if (fair.status === 'draft') throw new Redirect(`/fair/${fair.id}/edit/details`);
  return fair;
}

const head = (fair: Fair, tab: TabId, waiting = 0): Html => {
  const item = (id: TabId, href: string, label: string, extra?: Html | null | false) => html`<a href="${href}" aria-current="${String(id === tab)}" class="gap-1.5">${label}${extra}</a>`;
  const state = fairState(fair);
  return html`${hero({
    title: fair.title,
    sub: listed(dayPlace(fair), state !== 'open' && FAIR_STATUS[state].text),
    back: backLink('/my', 'הירידים שלי'),
    side: fairIsLive(fair) && html`<button type="button" class="square square--text" data-do="share">${icon('share')}שיתוף</button>`,
  })}
    <nav class="tabs" aria-label="ניהול היריד">${item('stalls', `/manage/${fair.id}`, 'דוכנים', tab !== 'stalls' && badge(waiting))}${!fair.externalUrl && item('map', `/manage/${fair.id}/map`, 'מפה')}${item('page', `/manage/${fair.id}/page`, 'עמוד')}</nav>`;
};

/* ---------- stalls ---------- */
/** The three numbers that are always there; the other groups wait behind "עוד". */
const MAIN: readonly GroupId[] = ['waiting', 'approved', 'paid'];
let more = false;

function appLine(p: Participation, spot?: Assignment): Html {
  const asks = asksProducer(p);
  return html`<article class="py-3 flex flex-col gap-3">
    <a class="flex items-center gap-3" href="/request/${p.id}">${stallPhoto(p.stall)}
      <span class="flex-1 min-w-0"><span class="heading block">${p.stall.name}</span><span class="small muted block">${listed(categoryList(p.stall)[0], p.typeLabel && stallText(p.typeLabel), spot && `מקום ${spot.label}`)}</span>
        ${!asks && html`<span class="small block">${status(statusOf(p, 'producer'), p.id)}</span>`}</span><span class="tiny muted">${ago(p.updatedAt)}</span><span class="muted">${icon('chevronLeft')}</span></a>
    ${asks && html`<div class="flex gap-2"><button type="button" class="btn btn--main flex-1" data-do="approve" data-id="${p.id}">אישור</button><button type="button" class="btn flex-1" data-do="decline" data-id="${p.id}">דחייה</button></div>`}
    ${p.status === 'approved' && p.fair.status !== 'cancelled' && needsPayment(p) && p.payment !== 'paid' && html`<button type="button" class="btn ${p.payment === 'reported' && 'btn--main'}" data-do="paid" data-id="${p.id}">${p.payment === 'reported' ? 'אישור תשלום' : 'סימון כשולם'}</button>`}
    ${p.status === 'pending' && p.initiatedBy === 'producer' && fairIsLive(p.fair) && html`<button type="button" class="link link--danger small self-start -my-2" data-do="cancel" data-id="${p.id}">ביטול ההזמנה</button>`}
  </article>`;
}

const manualLine = (fair: Fair, a: Assignment): Html => html`<a class="row" href="/manage/${fair.id}/map">${stallPhoto({ name: a.manual!.name, logo: '', photos: [] })}
  <span class="flex-1 min-w-0"><span class="heading block">${a.manual!.name}</span><span class="small muted block">${listed(a.manual!.category, `מקום ${a.label}`)}</span><span class="small block">${status({ text: a.manual!.paid ? 'דוכן ידני, שילם' : 'דוכן ידני', tone: '' })}</span></span><span class="muted">${icon('chevronLeft')}</span></a>`;

const TITLES: Record<GroupId, string> = {
  waiting: 'מחכים לתשובה שלך', reported: 'דיווחו ששילמו', approved: 'אושרו', unpaid: 'עוד לא שילמו', paid: 'שילמו', manual: 'דוכנים ידניים', invited: 'הוזמנו', ended: 'לא יצא לפועל',
};

function groupMessage(fair: Fair, approved: readonly Participation[], payText: string): string {
  return plain(
    [`שלום לכולם, ברוכים הבאים ל"${fair.title}"!`, whenText(fair), [fair.address, fair.city].filter(Boolean).join(', '), '', 'הדוכנים המאושרים:', ...approved.map((p) => `• ${p.stall.name}`), ...(payText ? ['', payText] : [])].join('\n'),
  );
}

export async function manageStalls({ id }: Params): Promise<Screen> {
  const fair = await load(id);
  const [all, spots, details] = await Promise.all([participationsOf([fair.id]), orLater(assignments(fair.id), []), orLater(payDetails(fair.id), null)]);
  const lines = toLines(all, spots);
  const waiting = all.filter((p) => waitsForProducer(p)).length;
  if (chosen.fair !== fair.id) look(fair.id);
  const approved = all.filter((p) => p.status === 'approved');
  const summary = summarize(fair.questions, approved.map((p) => p.answers));
  const phones = [...approved.map((p) => p.stall.contact?.whatsapp ?? ''), ...spots.map((a) => a.manual?.phone ?? '')].filter(Boolean);

  const list = (): Html => {
    const { groups } = countLines(lines, '');
    if (!['', 'all'].includes(chosen.group) && !groups.has(chosen.group as GroupId)) chosen.group = ''; // the last one there has moved on
    const group = chosen.group === 'all' ? '' : chosen.group || (groups.has('waiting') ? 'waiting' : '');
    const { categories } = countLines(lines, group);
    if (chosen.category && !categories.has(chosen.category)) chosen.category = '';
    const fits = (l: Line) => (!group || l.groups.includes(group)) && (!chosen.category || l.categories.includes(chosen.category));
    // Whoever waits for the producer comes first
    const shown = lines.filter(fits).sort((a, b) => Number(!!b.participation && waitsForProducer(b.participation)) - Number(!!a.participation && waitsForProducer(a.participation)));
    const others = GROUPS.filter((g) => !MAIN.includes(g.id) && groups.has(g.id));
    const open = more || (!!group && !MAIN.includes(group));
    const stat = (id: GroupId) => html`<button type="button" class="stat" data-pick="${id}" aria-pressed="${String(group === id)}" ${flag(!groups.has(id), 'disabled')}><b>${groups.get(id) ?? 0}</b>${GROUPS.find((g) => g.id === id)!.label}</button>`;
    return html`
      <div class="cells cells--soft" role="group" aria-label="לפי מצב" style="grid-template-columns:1fr 1fr 1fr .62fr">${MAIN.map(stat)}
        <button type="button" class="stat stat--more" data-do="more" aria-expanded="${String(open)}">עוד${icon(open ? 'up' : 'down', 'icon icon--s')}</button></div>
      ${open && html`<div class="cells cells--soft mt-2" role="group" aria-label="עוד מצבים" style="grid-template-columns:repeat(2,1fr)">
        <button type="button" data-pick="all" aria-pressed="${String(!group)}">כל הדוכנים ${lines.length}</button>${others.map((g) => html`<button type="button" data-pick="${g.id}" aria-pressed="${String(group === g.id)}">${g.label} ${groups.get(g.id)}</button>`)}</div>`}
      <div class="flex items-center justify-between gap-3 pt-2"><h2 class="title-s">${group ? TITLES[group] : 'כל הדוכנים'}</h2>
        ${categories.size > 0 && html`<label class="quiet-select"><span class="truncate">${chosen.category || 'כל הקטגוריות'}</span>${icon('down', 'icon icon--s')}<select data-category aria-label="לפי קטגוריה"><option value="">כל הקטגוריות</option>${[...categories].sort((a, b) => b[1] - a[1]).map(([c, n]) => html`<option value="${c}" ${flag(c === chosen.category, 'selected')}>${c} (${n})</option>`)}</select></label>`}</div>
      <div class="rows">${shown.map((l) => (l.participation ? appLine(l.participation, l.assignment) : manualLine(fair, l.assignment!)))}</div>`;
  };
  const redraw = (root: HTMLElement) => void (find(root, '[data-list]').innerHTML = String(list()));

  const get = (el: HTMLElement) => all.find((p) => p.id === Number(el.dataset.id))!;
  return {
    title: fair.title,
    tab: 'fairs',
    body: html`${head(fair, 'stalls', waiting)}
      <section class="group">${
        fair.externalUrl
          ? html`<p class="notice">הבקשות ליריד הזה מגיעות לקישור שלך, לא לכאן.</p>`
          : lines.length ? html`<div data-list>${list()}</div>` : empty('עוד אין דוכנים ביריד הזה.', html`<a class="btn" href="/">לדוכנים שאפשר להזמין</a>`, 'no-stalls')
      }</section>
      ${summary.length > 0 && html`<section class="group"><h2 class="title-s">תשובות של המאושרים</h2>${summary.map((s) => html`<p class="pair"><span>${s.question}</span><span>${s.counts.map((c) => `${c.value} ${c.n}`).join(', ')}</span></p>`)}</section>`}
      ${phones.length > 0 && html`<section class="group flex flex-wrap gap-2"><button type="button" class="btn flex-1" data-do="phones">${icon('copy')}העתקת הטלפונים (${phones.length})</button>
        ${fairIsLive(fair) && html`<a class="btn flex-1" href="${whatsappLink('', groupMessage(fair, approved, details?.payText ?? ''))}" target="_blank" rel="noopener noreferrer">${logo('whatsapp')}הודעת פתיחה לקבוצה</a>`}</section>`}`,
    mount(root) {
      on(root, 'click', '[data-pick]', (el) => {
        Object.assign(chosen, { group: el.dataset.pick, category: '' });
        redraw(root);
      });
      on(root, 'change', '[data-category]', (el) => {
        chosen.category = (el as HTMLSelectElement).value;
        redraw(root);
      });
      actions(root, {
        more() {
          more = !more;
          if (!more && chosen.group !== 'all' && !MAIN.includes(chosen.group as GroupId)) chosen.group = '';
          redraw(root);
        },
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
const typeOf = (fair: Fair, spot: Spot): string => {
  const type = fair.types.find((t) => t.id === spot.type);
  return type ? typeName(type) : '';
};
function manualSheet(fair: Fair, spot: Spot, now: ManualStall | null): void {
  const m = now ?? { name: '', category: '', phone: '', instagram: '', note: '', paid: false };
  const sheet = openSheet(
    'דוכן ידני',
    html`${field({ name: 'name', label: 'שם הדוכן', value: m.name, required: true, max: 80 })}
      <p class="rule pt-4 muted">לא חובה</p>
      <label class="flex flex-col gap-1.5"><span class="label">קטגוריה</span><select class="field" name="category"><option value=""></option>${[...CATEGORIES, 'אחר'].map((c) => html`<option ${flag(c === m.category, 'selected')}>${c}</option>`)}</select></label>
      ${field({ name: 'phone', label: 'טלפון', type: 'tel', value: m.phone, placeholder: '050-0000000', max: 30 })}
      ${field({ name: 'instagram', label: 'אינסטגרם', icon: logo('instagram'), value: m.instagram, placeholder: '@name', max: 60, attrs: html`dir="ltr"` })}
      ${field({ name: 'note', label: 'הערה', value: m.note, placeholder: 'למשל: מביאים מקרר', max: 300 })}
      <label class="check"><input type="checkbox" name="paid" ${flag(m.paid, 'checked')}>שילם</label>
      <button type="button" class="btn btn--main" data-do="save">${now ? 'שמירה' : 'הוספה למפה'}</button>`,
    { sub: listed(`מקום ${spot.label}`, typeOf(fair, spot)), close: 'חזרה' },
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
  const sub = listed(type && typeName(type), type && sizeText(type.widthCm, type.depthCm));
  const p = here?.participationId ? all.find((x) => x.id === here.participationId) : undefined;
  const m = here?.manual;
  const leave = html`<button type="button" class="link link--danger self-center" data-do="free">פינוי המקום</button>`;
  const sheet: Sheet = openSheet(
    `מקום ${spot.label}${here ? '' : ' פנוי'}`,
    p
      ? html`<a class="row" href="/request/${p.id}">${stallPhoto(p.stall)}<span class="flex-1 min-w-0"><span class="heading block">${p.stall.name}</span><span class="small muted block">${listed(categoryList(p.stall)[0], p.typeLabel && stallText(p.typeLabel))}</span><span class="small block">${status(statusOf(p, 'producer'))}</span></span><span class="muted">${icon('chevronLeft')}</span></a>${leave}`
      : m
        ? html`<div class="flex flex-col gap-1"><p class="heading">${m.name}</p><p class="muted">${listed('דוכן ידני', m.category, m.paid ? 'שילם' : 'לא שילם')}</p>${m.note && html`<p>${m.note}</p>`}
              <div class="flex gap-2 pt-2 empty:hidden">${m.phone && html`<a class="btn flex-1" href="${whatsappLink(m.phone, `היי, בקשר ל${fair.title}`)}" target="_blank" rel="noopener noreferrer">${logo('whatsapp')}וואטסאפ</a>`}${m.instagram && html`<a class="btn flex-1" href="${instagramUrl(m.instagram)}" target="_blank" rel="noopener noreferrer">${logo('instagram')}אינסטגרם</a>`}</div></div>
            <button type="button" class="btn" data-do="manual">עריכה</button>${leave}`
        : html`<h3 class="heading">מי עומד כאן?</h3>
            ${homeless.length ? html`<div class="rows -mt-2">${homeless.map((x) => html`<button type="button" class="row" data-do="put" data-id="${x.id}">${stallPhoto(x.stall)}<span class="flex-1 min-w-0"><span class="heading block">${x.stall.name}</span><span class="small muted">${listed(categoryList(x.stall)[0], x.typeLabel && `ביקשו ${sizeLabel(x.typeLabel)}`)}</span></span><span class="link">לשים כאן</span></button>`)}</div>` : html`<p class="muted">לכל הדוכנים שאושרו כבר יש מקום.</p>`}
            <button type="button" class="btn" data-do="manual">דוכן שלא מהאפליקציה</button>`,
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
    title: `מפה, ${fair.title}`,
    tab: 'fairs',
    body: html`${head(fair, 'map', all.filter((p) => waitsForProducer(p)).length)}
      <div class="pt-3.5">${map.spots.length || map.areas.length
        ? html`${mapView(map, { types: fair.types, assigned: spots, mode: 'pick' })}
            <div class="rule mt-3.5 pt-3.5 flex items-center gap-3"><div class="flex-1 min-w-0">${homeless.length > 0 && fairIsLive(fair) && html`<p class="heading">עוד אין להם מקום</p><p class="small muted">${homeless.map((p) => p.stall.name).join(', ')}</p>`}</div>
              ${fair.status !== 'cancelled' && html`<a class="btn shrink-0" href="/manage/${fair.id}/map/edit">עריכת המפה</a>`}</div>
            ${fairIsLive(fair) && html`<label class="check mt-2"><input type="checkbox" data-visible ${flag(visible, 'checked')}>דוכנים רואים את המפה בעמוד היריד</label>`}`
        : empty('עוד אין מפה ליריד הזה.', fairIsLive(fair) ? html`<a class="btn btn--main" href="/manage/${fair.id}/map/edit">בניית מפה</a>` : undefined, 'no-map')}</div>`,
    mount(root) {
      on(root, 'click', '[data-place]', (el) => {
        const spot = map.spots.find((s) => s.id === el.dataset.place);
        const here = spots.find((a) => a.spotId === spot?.id);
        if (spot && (here || fair.status !== 'cancelled')) spotSheet(fair, spot, here, all, homeless);
      });
      actions(root, { share: () => share(fair.title, `/fair/${fair.id}`) });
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
    title: `עמוד, ${fair.title}`,
    tab: 'fairs',
    body: html`${head(fair, 'page', waiting)}
      <section class="group"><a class="btn w-full" href="/fair/${fair.id}">איך זה נראה לדוכנים</a>
        ${live
          ? html`<div class="rows pt-2">
          ${edit('details', 'פרטים', 'שם, תאריך, שעות ומקום')}${edit('page', fair.externalUrl ? 'קישור להרשמה' : 'עמוד היריד', fair.externalUrl ? 'הטופס או האתר שלך, ותמונה' : 'תמונה, קוביות וגודלי דוכנים')}
          ${!fair.externalUrl && html`${edit('questions', 'שאלות לדוכן', fair.questions.length === 1 ? 'שאלה אחת' : `${fair.questions.length || 'אין'} שאלות`)}${edit('publish', 'תשלום', 'איך משלמים ועד מתי')}`}</div>`
          : html`<p class="notice mt-3">${state === 'ended' ? 'היריד הסתיים' : 'היריד בוטל'}</p>`}</section>
      ${live && html`<section class="group flex flex-col gap-2"><h2 class="title-s">${state === 'open' ? 'ההרשמה פתוחה' : 'ההרשמה סגורה'}</h2>
          ${state === 'open' ? html`<button type="button" class="btn" data-do="close">סגירת הרשמה</button>` : html`<button type="button" class="btn btn--main" data-do="open">פתיחת ההרשמה מחדש</button>`}
          <button type="button" class="link link--danger self-start" data-do="cancel">ביטול היריד</button></section>`}`,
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
