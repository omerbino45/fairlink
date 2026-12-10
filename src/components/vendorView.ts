import { CATEGORIES, DAYS, REGIONS, isCategory, isDayKey, isRegion } from '../data/constants';
import { applyToFair, setParticipationStatus, setStallSpec, withdrawParticipation } from '../lib/api';
import { isUpcoming } from '../lib/dates';
import { asOptions, esc, fillSelect, html } from '../lib/dom';
import { EMPTY_FAIR_FILTERS, filterFairs, hasActiveFilters } from '../lib/filters';
import { WHATSAPP_ICON, icon } from '../lib/icons';
import { whatsappLink } from '../lib/whatsapp';
import {
  clearFairFilters,
  countsFor,
  findFair,
  myBusiness,
  participationFor,
  setFairFilter,
  setVendorTab,
  type AppStore,
} from '../state/appStore';
import type { AppState, Business, Fair, FairFilters, Participation, StallSpec } from '../types';
import { mountProfileForm } from './profileForm';
import type { SpecModal } from './specModal';
import type { ShowToast } from './toast';
import { attempt, buntingSVG, dayChip, emptyBox, fairFactsHTML, markTabs, paymentChip, setBadge, stallSpecText, statusChip, tabsHTML, waitsOn } from './ui';

interface VendorViewOptions {
  toast: ShowToast;
  specModal: SpecModal;
}

const TABS = [
  { id: 'board', label: 'לוח ירידים', icon: 'calendar' },
  { id: 'myfairs', label: 'הירידים שלי', icon: 'check' },
  { id: 'profile', label: 'הפרופיל שלי', icon: 'stall' },
] as const;

const defaultSpec = (b: Business): StallSpec => ({ widthCm: b.widthCm, depthCm: b.depthCm, needsPower: b.needsPower });

function fairCardHTML(s: AppState, fair: Fair, business: Business | undefined): string {
  const c = countsFor(s, fair.id);
  const p = business ? participationFor(s, fair.id, business.id) : undefined;
  const isMine = fair.organizerId !== null && fair.organizerId === s.userId;
  const spots = fair.stallCount ? Math.max(0, fair.stallCount - c.approved) : null;
  let action: string;
  if (isMine) action = '<span class="chip bg-sun-light text-ink">היריד שלך</span>';
  else if (p) action = `<span class="flex items-center gap-2 min-h-[44px]">${statusChip(p, 'business')}</span><button type="button" data-tab-go="myfairs" class="link text-[15px]">לפרטים</button>`;
  else if (spots === 0) action = '<span class="chip bg-sand text-ink-muted">כל המקומות תפוסים</span>';
  else action = `<button type="button" data-apply="${fair.id}" class="btn btn-accent flex-1">הגשת מועמדות</button>`;
  return `
    <article class="stall card overflow-hidden flex flex-col awning-top">
      <div class="awning-edge awning-edge-sm" aria-hidden="true"></div>
      <div class="relative aspect-[16/9] overflow-hidden bg-sand">
        ${fair.coverPhoto ? `<img src="${esc(fair.coverPhoto)}" alt="" loading="lazy" class="w-full h-full object-cover">` : ''}
        <span class="absolute top-6 start-3">${dayChip(fair)}</span>
        <span class="absolute bottom-3 end-3 chip bg-ink/80 text-white backdrop-blur-sm">${esc(fair.region)}</span>
      </div>
      <div class="p-5 flex flex-col gap-4 flex-1">
        <h3 class="text-xl leading-snug">${esc(fair.title)}</h3>
        ${fairFactsHTML(fair)}
        ${fair.description ? `<p class="text-[15px] text-ink-soft leading-relaxed line-clamp-2">${esc(fair.description)}</p>` : ''}
        ${fair.categories.length ? `<div class="flex flex-wrap gap-1.5">${fair.categories.map((cat) => `<span class="chip bg-paper text-ink-soft ring-1 ring-inset ring-line text-[13px] h-7">${esc(cat)}</span>`).join('')}</div>` : ''}
        <p class="text-[14px] text-ink-muted tabnums">${c.approved} דוכנים מאושרים${spots !== null ? ` · נשארו ${spots} מקומות` : ''}</p>
        <div class="mt-auto flex flex-wrap items-center gap-3 pt-1">${action}</div>
      </div>
    </article>`;
}

function myFairRowHTML(s: AppState, p: Participation, b: Business): string {
  const fair = findFair(s, p.fairId);
  if (!fair) return '';
  const spec = p.stall ?? defaultSpec(b);
  const priv = s.fairPrivate[fair.id];
  let actions = '';
  if (waitsOn(p, 'business')) {
    actions = `<button type="button" data-act="accept" data-id="${p.id}" class="btn btn-accent btn-sm">${icon('check')}אישור השתתפות</button>
               <button type="button" data-act="decline" data-id="${p.id}" class="btn btn-quiet btn-sm">לא מתאים לי</button>`;
  } else if (p.status === 'pending') {
    actions = `<button type="button" data-act="withdraw" data-id="${p.id}" class="btn btn-quiet btn-sm">ביטול הבקשה</button>`;
  } else if (p.status === 'approved' && isUpcoming(fair.startsAt, fair.endsAt)) {
    actions = [
      priv?.paymentLink && p.payment === 'unpaid' ? `<a href="${esc(priv.paymentLink)}" target="_blank" rel="noopener" class="btn btn-accent btn-sm">לתשלום על הדוכן</a>` : '',
      priv?.contactPhone ? `<a href="${esc(whatsappLink(priv.contactPhone, `היי, כאן ${b.name} לגבי "${fair.title}"`))}" target="_blank" rel="noopener" class="btn btn-quiet btn-sm">${WHATSAPP_ICON}למפיק/ה</a>` : '',
      `<button type="button" data-act="spec" data-id="${p.id}" class="btn btn-quiet btn-sm">${icon('ruler')}שינוי גודל או הודעה</button>`,
      `<button type="button" data-act="cancel" data-id="${p.id}" class="link text-[14px]">ביטול השתתפות</button>`,
    ].join('');
  }
  return `
    <li class="card p-4 sm:p-5 flex flex-col gap-4">
      <div class="flex flex-col sm:flex-row sm:items-start gap-4">
        <div class="shrink-0 w-full sm:w-36 aspect-[16/9] sm:aspect-[4/3] rounded-2xl overflow-hidden bg-sand">${fair.coverPhoto ? `<img src="${esc(fair.coverPhoto)}" alt="" loading="lazy" class="w-full h-full object-cover">` : ''}</div>
        <div class="flex-1 min-w-0 flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">${statusChip(p, 'business')}${paymentChip(p)}</div>
          <h3 class="text-xl leading-snug">${esc(fair.title)}</h3>
          ${fairFactsHTML(fair)}
        </div>
      </div>
      <dl class="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-2xl bg-paper p-3.5 text-[15px]">
        <div class="flex flex-col gap-0.5"><dt class="text-[13px] text-ink-muted">הדוכן שלי ביריד</dt><dd class="font-bold">${stallSpecText(spec)}</dd></div>
        <div class="flex flex-col gap-0.5"><dt class="text-[13px] text-ink-muted">${p.initiatedBy === 'producer' ? 'הוזמנתי ע"י המפיק/ה' : 'הגשתי מועמדות'}</dt><dd class="font-bold">${esc(fair.region)}</dd></div>
        ${
          p.status === 'approved'
            ? `<div class="flex flex-col gap-0.5 col-span-2 sm:col-span-1"><dt class="text-[13px] text-ink-muted">טלפון המפיק/ה</dt><dd class="font-bold tabnums" dir="ltr">${priv?.contactPhone ? `+${esc(priv.contactPhone)}` : '—'}</dd></div>`
            : '<div class="flex flex-col gap-0.5 col-span-2 sm:col-span-1"><dt class="text-[13px] text-ink-muted">פרטי קשר ותשלום</dt><dd class="text-ink-soft">יופיעו אחרי האישור</dd></div>'
        }
      </dl>
      ${p.note ? `<p class="text-[14px] text-ink-soft">${icon('chat', 'w-4 h-4 inline -mt-0.5 opacity-60')} ההודעה שלי: ${esc(p.note)}</p>` : ''}
      ${actions ? `<div class="flex flex-wrap items-center gap-2">${actions}</div>` : ''}
    </li>`;
}

/** The stall owner's screen: the fair board, their fairs and their profile. */
export function mountVendorView(parent: HTMLElement, store: AppStore, { toast, specModal }: VendorViewOptions): void {
  const el = html(`
    <div>
      <section class="wrap pt-8 sm:pt-12 lg:pt-14 pb-12 lg:pb-16 grid gap-10 lg:gap-14 lg:grid-cols-12 lg:items-center">
        <div class="lg:col-span-7 flex flex-col gap-6">
          <div class="enter -mb-2 max-w-md opacity-90">${buntingSVG(10)}</div>
          <span class="eyebrow enter">לבעלי דוכנים ועסקים קטנים</span>
          <h1 class="enter text-[2.5rem] leading-[1.08] sm:text-6xl sm:leading-[1.04] xl:text-7xl xl:leading-[1.02]">כל הירידים במקום אחד, בלי לרדוף אחרי מפיקים</h1>
          <p class="enter-2 text-ink-soft text-lg sm:text-xl max-w-xl leading-relaxed">מסננים לפי אזור ויום, מגישים מועמדות בלחיצה, ורואים מה אושר, מה שולם ואיך מגיעים.</p>
          <div class="enter-2 flex flex-wrap items-center gap-3">
            <button type="button" data-tab-go="board" class="btn btn-accent">${icon('calendar')}ללוח הירידים</button>
            <button type="button" data-tab-go="profile" data-profile-cta class="btn btn-quiet">${icon('plus')}פתיחת פרופיל דוכן</button>
          </div>
        </div>
        <div class="lg:col-span-5">
          <div class="enter-photo rounded-4xl overflow-hidden aspect-[4/3] bg-sand">
            <img src="/photos/v4-2.jpg" alt="מדפי עץ בדוכן קרמיקה עם קערות, ספלים וכדים תחת סככת בד" class="w-full h-full object-cover" width="1200" height="900">
          </div>
        </div>
      </section>

      <section id="vendor-panel" class="bg-white border-b border-line scroll-mt-24 awning-top">
        <div class="awning-edge" aria-hidden="true"></div>
        <div class="wrap py-12 sm:py-16 flex flex-col gap-8">
          <div data-tabs>${tabsHTML('אזור בעל הדוכן', TABS)}</div>

          <div data-panel="board" class="flex flex-col gap-8">
            <div class="flex flex-col gap-2">
              <h2 class="text-4xl sm:text-5xl leading-tight">ירידים קרובים</h2>
              <p data-results class="text-ink-muted text-[15px]" aria-live="polite"></p>
            </div>
            <div class="flex flex-col gap-5">
              <div role="group" aria-label="סינון לפי יום" data-days class="flex flex-wrap gap-2"></div>
              <div class="flex flex-col sm:flex-row gap-3 rounded-3xl bg-paper ring-1 ring-inset ring-line p-3 sm:p-4">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                  <label class="field-label" for="ff-query">חיפוש<input id="ff-query" type="search" class="field" placeholder="שם יריד או עיר"></label>
                  <label class="field-label" for="ff-region">אזור<select id="ff-region" class="field"></select></label>
                  <label class="field-label" for="ff-cat">קטגוריה שלי<select id="ff-cat" class="field"></select></label>
                </div>
                <button type="button" data-clear class="link self-end sm:mb-3" hidden>${icon('reset', 'w-4 h-4')}ניקוי</button>
              </div>
            </div>
            <div data-grid class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"></div>
            <div data-empty hidden></div>
          </div>

          <div data-panel="myfairs" class="flex flex-col gap-8"></div>
          <div data-panel="profile"></div>
        </div>
      </section>
    </div>`);
  parent.append(el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const tabs = q('[data-tabs]');
  const board = q('[data-panel="board"]');
  const mine = q('[data-panel="myfairs"]');
  const profile = q('[data-panel="profile"]');
  const grid = q('[data-grid]');
  const empty = q('[data-empty]');
  const region = q<HTMLSelectElement>('#ff-region');
  const cat = q<HTMLSelectElement>('#ff-cat');
  const days = q('[data-days]');
  const query = q<HTMLInputElement>('#ff-query');
  query.addEventListener('input', () => setFairFilter(store, 'query', query.value));
  fillSelect(region, asOptions(REGIONS), true);
  fillSelect(cat, asOptions(CATEGORIES), true);
  days.innerHTML = [{ id: 'all', label: 'כל הימים' }, ...DAYS]
    .map((d) => `<button type="button" class="pill" data-day="${d.id}" aria-pressed="false">${d.label}</button>`)
    .join('');

  mountProfileForm(profile, store, toast);

  const goTo = (tab: 'board' | 'myfairs' | 'profile', scroll = true) => {
    setVendorTab(store, tab);
    if (scroll) q('#vendor-panel').scrollIntoView({ behavior: 'smooth' });
  };

  region.addEventListener('change', () => setFairFilter(store, 'region', isRegion(region.value) ? region.value : 'all'));
  cat.addEventListener('change', () => setFairFilter(store, 'category', isCategory(cat.value) ? cat.value : 'all'));
  days.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-day]');
    if (b) setFairFilter(store, 'day', isDayKey(b.dataset.day ?? '') ? (b.dataset.day as FairFilters['day']) : 'all');
  });
  el.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', () => clearFairFilters(store)));

  const apply = (button: HTMLButtonElement, fair: Fair) => {
    const business = myBusiness(store.get());
    if (!business) {
      toast('קודם פותחים פרופיל דוכן (שתי דקות), ואז מגישים מועמדות');
      goTo('profile');
      return;
    }
    specModal.open({
      title: `הגשת מועמדות ל"${fair.title}"`,
      subtitle: fair.region,
      submitLabel: 'שליחת הבקשה',
      initial: defaultSpec(business),
      note: '',
      onSubmit: async (spec, note) => {
        await applyToFair(store, fair.id, business.id, spec, note);
        toast(`הבקשה נשלחה למפיק/ת "${fair.title}". נעדכן כאן כשתאושר`);
      },
    });
    void button;
  };

  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tab = t.closest<HTMLElement>('[data-tab]') ?? t.closest<HTMLElement>('[data-tab-go]');
    if (tab) {
      const id = (tab.dataset.tab ?? tab.dataset.tabGo) as 'board' | 'myfairs' | 'profile';
      goTo(id, !tab.dataset.tab);
      return;
    }
    const applyBtn = t.closest<HTMLButtonElement>('[data-apply]');
    if (applyBtn) {
      const fair = findFair(store.get(), Number(applyBtn.dataset.apply));
      if (fair) apply(applyBtn, fair);
      return;
    }
    const act = t.closest<HTMLButtonElement>('[data-act]');
    if (!act) return;
    const s = store.get();
    const p = s.participations.find((x) => x.id === Number(act.dataset.id));
    const business = myBusiness(s);
    const fair = p ? findFair(s, p.fairId) : undefined;
    if (!p || !business || !fair) return;
    const kind = act.dataset.act;
    if (kind === 'accept' || kind === 'spec') {
      specModal.open({
        title: kind === 'accept' ? `השתתפות ב"${fair.title}"` : 'הדוכן שלי ביריד',
        subtitle: fair.title,
        submitLabel: kind === 'accept' ? 'אישור השתתפות' : 'שמירה',
        initial: p.stall ?? defaultSpec(business),
        note: p.note,
        onSubmit: async (spec, note) => {
          await setStallSpec(store, p.id, spec, note);
          if (kind === 'accept') {
            await setParticipationStatus(store, p.id, 'approved');
            toast(`אישרת השתתפות ב"${fair.title}". פרטי הקשר והתשלום מחכים כאן`);
          } else toast('גודל הדוכן עודכן');
        },
      });
      return;
    }
    if (kind === 'cancel' && !window.confirm(`לבטל את ההשתתפות ב"${fair.title}"? המפיק/ה יראה שביטלת.`)) return;
    void attempt(act, toast, async () => {
      if (kind === 'decline') {
        await setParticipationStatus(store, p.id, 'declined');
        toast('ההזמנה נדחתה');
      } else if (kind === 'withdraw') {
        await withdrawParticipation(store, p.id);
        toast('הבקשה בוטלה');
      } else if (kind === 'cancel') {
        await setParticipationStatus(store, p.id, 'cancelled');
        toast('ההשתתפות בוטלה');
      }
    });
  });

  const renderMine = (s: AppState, business: Business | undefined) => {
    if (!business) {
      mine.innerHTML = emptyBox(
        'עוד אין לך פרופיל דוכן',
        'אחרי שפותחים פרופיל אפשר להגיש מועמדות לירידים, ומפיקים יכולים להזמין אתכם. כאן תראו הכל: הזמנות, אישורים ותשלומים.',
        '<button type="button" data-tab-go="profile" class="btn btn-accent mt-2">פתיחת פרופיל דוכן</button>',
      );
      return;
    }
    const list = s.participations
      .filter((p) => p.businessId === business.id)
      .sort((a, b) => (findFair(s, a.fairId)?.startsAt ?? '').localeCompare(findFair(s, b.fairId)?.startsAt ?? ''));
    const upcoming = (p: Participation) => {
      const f = findFair(s, p.fairId);
      return !!f && isUpcoming(f.startsAt, f.endsAt);
    };
    const section = (title: string, items: Participation[], hint = '') =>
      items.length
        ? `<section class="flex flex-col gap-3"><h3 class="text-2xl flex items-center gap-2">${title}<span class="tabnums text-ink-muted text-base font-sans font-bold">${items.length}</span></h3>${hint ? `<p class="text-[14px] text-ink-muted -mt-1">${hint}</p>` : ''}<ul class="grid gap-4 lg:grid-cols-2">${items.map((p) => myFairRowHTML(s, p, business)).join('')}</ul></section>`
        : '';
    mine.innerHTML = list.length
      ? [
          section('הזמנות חדשות', list.filter((p) => waitsOn(p, 'business') && upcoming(p)), 'מפיקים שרוצים אתכם ביריד שלהם'),
          section('אושרתי', list.filter((p) => p.status === 'approved' && upcoming(p))),
          section('ממתין לאישור המפיק/ה', list.filter((p) => p.status === 'pending' && p.initiatedBy === 'business' && upcoming(p))),
          section('היסטוריה', list.filter((p) => !upcoming(p) || p.status === 'declined' || p.status === 'cancelled')),
        ].join('')
      : emptyBox('עוד לא הגשת מועמדות', 'בלוח הירידים מגישים מועמדות בלחיצה. כשמפיק יזמין אתכם, ההזמנה תופיע כאן.', '<button type="button" data-tab-go="board" class="btn btn-accent mt-2">ללוח הירידים</button>');
  };

  const render = () => {
    const s = store.get();
    el.hidden = s.role !== 'vendor';
    if (el.hidden) return;
    const business = myBusiness(s);
    markTabs(tabs, s.vendorTab);
    board.hidden = s.vendorTab !== 'board';
    mine.hidden = s.vendorTab !== 'myfairs';
    profile.hidden = s.vendorTab !== 'profile';
    q('[data-profile-cta]').hidden = !!business;
    setBadge(tabs, 'myfairs', business ? s.participations.filter((p) => p.businessId === business.id && waitsOn(p, 'business')).length : 0);

    region.value = s.fairFilters.region;
    cat.value = s.fairFilters.category;
    days.querySelectorAll<HTMLElement>('[data-day]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.day === s.fairFilters.day)));
    q('[data-clear]').hidden = !hasActiveFilters(s.fairFilters);
    const fairs = filterFairs(s.fairs, s.fairFilters);
    const total = filterFairs(s.fairs, EMPTY_FAIR_FILTERS).length;
    if (document.activeElement !== query) query.value = s.fairFilters.query;
    grid.innerHTML = fairs.map((f) => fairCardHTML(s, f, business)).join('');
    grid.hidden = fairs.length === 0;
    empty.hidden = fairs.length > 0;
    empty.innerHTML = emptyBox('אין ירידים שמתאימים לסינון', 'אפשר להרחיב את האזור או לבחור יום אחר.', '<button type="button" data-clear-empty class="btn btn-primary mt-2">ניקוי סינונים</button>');
    empty.querySelector('[data-clear-empty]')?.addEventListener('click', () => clearFairFilters(store));
    q('[data-results]').textContent = fairs.length === total ? `${total} ירידים קרובים` : `מוצגים ${fairs.length} מתוך ${total} ירידים`;
    renderMine(s, business);
  };

  store.subscribe((s, p) => {
    if (
      s.role !== p.role ||
      s.vendorTab !== p.vendorTab ||
      s.fairs !== p.fairs ||
      s.businesses !== p.businesses ||
      s.fairFilters !== p.fairFilters ||
      s.participations !== p.participations ||
      s.counts !== p.counts ||
      s.fairPrivate !== p.fairPrivate ||
      s.userId !== p.userId
    )
      render();
  });
  render();
}
