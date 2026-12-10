import { CATEGORIES, MAX_PHOTOS, REGIONS, isCategory, isRegion } from '../data/constants';
import { inviteToFair } from '../lib/api';
import { asOptions, esc, fillSelect, html } from '../lib/dom';
import { filterBusinesses, hasActiveFilters } from '../lib/filters';
import { icon } from '../lib/icons';
import {
  clearFilters,
  countsFor,
  findBusiness,
  myBusiness,
  myFairs,
  participationFor,
  participationsOfFair,
  selectFair,
  selectedFair,
  setFilter,
  setProducerTab,
  type AppStore,
} from '../state/appStore';
import type { AppState, Fair, Filters } from '../types';
import { businessCardHTML } from './businessCard';
import { mountFairDashboard } from './fairDashboard';
import type { ShowToast } from './toast';
import { attempt, buntingSVG, fairFactsHTML, markTabs, setBadge, tabsHTML, waitsOn } from './ui';

interface ProducerViewOptions {
  toast: ShowToast;
  onOpenGallery: (businessId: number, photoIndex: number) => void;
  /** Opens the fair form, empty or for editing a fair */
  onOpenFair: (fair?: Fair) => void;
}

const TABS = [
  { id: 'catalog', label: 'קטלוג דוכנים', icon: 'search' },
  { id: 'fairs', label: 'הירידים שלי', icon: 'calendar' },
] as const;

/** The fair producer's screen: hero with their fair, the stall catalog and the fair dashboard. */
export function mountProducerView(parent: HTMLElement, store: AppStore, { toast, onOpenGallery, onOpenFair }: ProducerViewOptions): void {
  const el = html(`
    <div>
      <section class="wrap pt-8 sm:pt-12 lg:pt-14 pb-14 lg:pb-20 grid gap-10 lg:gap-14 lg:grid-cols-12 lg:items-center">
        <div class="lg:col-span-6 flex flex-col gap-6">
          <div class="enter -mb-2 max-w-md opacity-90">${buntingSVG(10)}</div>
          <span class="eyebrow enter">למפיקי ירידים ופופ-אפים</span>
          <h1 class="enter text-[2.5rem] leading-[1.08] sm:text-6xl sm:leading-[1.04] xl:text-7xl xl:leading-[1.02]">דוכנים ליריד הבא שלך, עם תמונות אמיתיות מהשטח</h1>
          <p class="enter-2 text-ink-soft text-lg sm:text-xl max-w-xl leading-relaxed">פותחים יריד, מזמינים דוכנים מהקטלוג, ומנהלים במקום אחד מי אושר ומי שילם.</p>
          <div class="enter-2 flex flex-wrap items-center gap-3">
            <button type="button" data-go="catalog" class="btn btn-accent">${icon('search')}לקטלוג הדוכנים</button>
            <button type="button" data-open-fair class="btn btn-quiet">${icon('plus')}פתיחת יריד חדש</button>
          </div>
          <dl class="enter-3 grid grid-cols-3 gap-3 pt-2 max-w-xl">
            <div class="flex flex-col gap-1 border-s-2 border-accent-bright ps-3">
              <dd data-stat-stalls class="tabnums font-display text-3xl sm:text-4xl leading-none text-ink">0</dd>
              <dt class="text-sm text-ink-muted">דוכנים במאגר</dt>
            </div>
            <div class="flex flex-col gap-1 border-s-2 border-line-strong ps-3">
              <dd data-stat-fairs class="tabnums font-display text-3xl sm:text-4xl leading-none text-ink">0</dd>
              <dt class="text-sm text-ink-muted">ירידים קרובים</dt>
            </div>
            <div class="flex flex-col gap-1 border-s-2 border-line-strong ps-3">
              <dd class="font-display text-3xl sm:text-4xl leading-none text-ink">עד ${MAX_PHOTOS}</dd>
              <dt class="text-sm text-ink-muted">תמונות לכל דוכן</dt>
            </div>
          </dl>
        </div>

        <div class="lg:col-span-6 relative lg:ps-6">
          <div class="enter-photo relative rounded-4xl overflow-hidden aspect-[4/3] lg:aspect-[5/6] bg-sand">
            <img src="/photos/hero-1.jpg" alt="טיילת על שפת הים עם קיוסקים לבנים של יוצרים ומוכרי צעיפים צבעוניים" class="w-full h-full object-cover" fetchpriority="high" width="1200" height="900">
          </div>
          <div class="hidden sm:block absolute -top-6 end-0 lg:-end-4 w-[38%] max-w-[230px] aspect-square rounded-3xl overflow-hidden border-[6px] border-paper shadow-lift enter-3">
            <img src="/photos/hero-2.jpg" alt="יריד יוצרים עם דוכנים תחת סככות לבנות בכיכר אבן" class="w-full h-full object-cover" width="600" height="600">
          </div>
          <div data-ticket class="enter-3 relative -mt-16 mx-4 sm:mx-10 lg:mx-0 lg:mt-0 lg:absolute lg:bottom-10 lg:-start-10 lg:w-[330px]"></div>
        </div>
      </section>

      <section id="producer-panel" class="bg-white border-b border-line scroll-mt-24 awning-top">
        <div class="awning-edge" aria-hidden="true"></div>
        <div class="wrap py-12 sm:py-16 flex flex-col gap-8">
          <div data-tabs>${tabsHTML('אזור המפיק', TABS)}</div>

          <div data-panel="catalog" class="flex flex-col gap-8">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div class="flex flex-col gap-2">
                <h2 class="text-4xl sm:text-5xl leading-tight">דוכנים במאגר</h2>
                <p data-results class="text-ink-muted text-[15px]" aria-live="polite"></p>
              </div>
              <div data-target class="flex flex-wrap items-center gap-3"></div>
            </div>
            <div class="flex flex-col gap-5">
              <div role="group" aria-label="סינון לפי קטגוריה" data-cats class="flex flex-wrap gap-2"></div>
              <div class="flex flex-col sm:flex-row gap-3 rounded-3xl bg-paper ring-1 ring-inset ring-line p-3 sm:p-4">
                <div data-filters class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1"></div>
                <button type="button" data-clear class="link self-end sm:mb-3" hidden>${icon('reset', 'w-4 h-4')}ניקוי</button>
              </div>
            </div>
            <div data-grid class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"></div>
            <div data-empty class="rounded-3xl border-2 border-dashed border-line-strong bg-paper p-10 sm:p-14 text-center flex flex-col items-center gap-3" hidden>
              <p class="font-display text-2xl">אין דוכנים שמתאימים לכל הסינונים</p>
              <p class="text-ink-muted">אפשר להרחיב את האזור או את טווח המחירים.</p>
              <button type="button" data-clear class="btn btn-primary mt-2">ניקוי סינונים</button>
            </div>
          </div>

          <div data-panel="fairs"></div>
        </div>
      </section>
    </div>`);
  parent.append(el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const tabs = q('[data-tabs]');
  const catalog = q('[data-panel="catalog"]');
  const fairsPanel = q('[data-panel="fairs"]');
  const grid = q('[data-grid]');
  const empty = q('[data-empty]');
  const ticket = q('[data-ticket]');
  const target = q('[data-target]');

  mountFairDashboard(fairsPanel, store, { toast, onOpenFair, onOpenGallery });

  const goTo = (tab: 'catalog' | 'fairs') => {
    setProducerTab(store, tab);
    q('#producer-panel').scrollIntoView({ behavior: 'smooth' });
  };
  tabs.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (b) setProducerTab(store, b.dataset.tab === 'fairs' ? 'fairs' : 'catalog');
  });
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const go = t.closest<HTMLElement>('[data-go]');
    if (go) goTo(go.dataset.go === 'fairs' ? 'fairs' : 'catalog');
    if (t.closest('[data-open-fair]')) onOpenFair();
  });

  /* ---------- Category pills ---------- */
  const catsBox = q('[data-cats]');
  catsBox.innerHTML = ['all', ...CATEGORIES]
    .map((c) => `<button type="button" class="pill" data-cat="${esc(c)}" aria-pressed="false">${c === 'all' ? 'כל הקטגוריות' : esc(c)}</button>`)
    .join('');
  catsBox.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cat]');
    if (btn) setFilter(store, 'category', isCategory(btn.dataset.cat ?? '') ? (btn.dataset.cat as Filters['category']) : 'all');
  });

  /* ---------- Search, region, price and power ---------- */
  const filtersBox = q('[data-filters]');
  filtersBox.insertAdjacentHTML(
    'beforeend',
    `<label class="field-label" for="filter-query">חיפוש
       <input id="filter-query" type="search" class="field" placeholder="שם, עיר או מוצר">
     </label>
     <label class="field-label" for="filter-region">אזור<select id="filter-region" class="field"></select></label>
     <label class="field-label" for="filter-price">מוצר זול עד (₪)
       <input id="filter-price" type="number" min="0" inputmode="numeric" class="field tabnums" placeholder="כל מחיר">
     </label>
     <label class="field-label" for="filter-power">חשמל
       <select id="filter-power" class="field"><option value="all">הכל</option><option value="no">בלי חשמל</option><option value="yes">צריך חשמל</option></select>
     </label>`,
  );
  const fQuery = q<HTMLInputElement>('#filter-query');
  const fRegion = q<HTMLSelectElement>('#filter-region');
  const fPrice = q<HTMLInputElement>('#filter-price');
  const fPower = q<HTMLSelectElement>('#filter-power');
  fillSelect(fRegion, asOptions(REGIONS), true);
  fQuery.addEventListener('input', () => setFilter(store, 'query', fQuery.value));
  fRegion.addEventListener('change', () => setFilter(store, 'region', isRegion(fRegion.value) ? fRegion.value : 'all'));
  fPrice.addEventListener('input', () => setFilter(store, 'maxPrice', fPrice.value.trim() === '' ? null : Math.max(0, Number(fPrice.value))));
  fPower.addEventListener('change', () => setFilter(store, 'power', fPower.value === 'yes' || fPower.value === 'no' ? fPower.value : 'all'));
  el.querySelectorAll('[data-clear]').forEach((btn) => btn.addEventListener('click', () => clearFilters(store)));

  target.addEventListener('change', (e) => {
    const s = e.target as HTMLSelectElement;
    if (s.matches('[data-fair-select]')) selectFair(store, Number(s.value));
  });

  grid.addEventListener('click', (event) => {
    const t = event.target as HTMLElement;
    const invite = t.closest<HTMLButtonElement>('[data-invite]');
    if (invite) {
      const s = store.get();
      const fair = selectedFair(s);
      const business = findBusiness(s, Number(invite.dataset.invite));
      if (!business) return;
      if (!fair) {
        toast('קודם פותחים יריד, ואז מזמינים אליו דוכנים');
        onOpenFair();
        return;
      }
      void attempt(invite, toast, async () => {
        await inviteToFair(store, fair.id, business.id);
        toast(`הזמנה נשלחה אל "${business.name}" ליריד "${fair.title}"`);
      });
      return;
    }
    const photo = t.closest<HTMLElement>('[data-photo]');
    if (photo) onOpenGallery(Number(photo.dataset.photo), Number(photo.dataset.idx));
  });

  const renderTicket = (s: AppState) => {
    const fair = selectedFair(s);
    if (!fair) {
      ticket.innerHTML = `
        <div class="rounded-3xl bg-primary text-paper shadow-ticket p-5 flex flex-col gap-3">
          <span class="text-[13px] font-bold text-paper/80">עוד אין לך יריד</span>
          <strong class="font-display font-normal text-xl leading-snug">פותחים יריד בדקה, ומזמינים אליו דוכנים מהקטלוג</strong>
          <button type="button" data-open-fair class="btn bg-sun text-ink hover:bg-sun/90 btn-sm self-start">${icon('plus')}פתיחת יריד</button>
        </div>`;
      return;
    }
    const c = countsFor(s, fair.id);
    const waiting = participationsOfFair(s, fair.id).filter((p) => waitsOn(p, 'producer')).length;
    ticket.innerHTML = `
      <div class="rounded-3xl bg-primary text-paper shadow-ticket overflow-hidden">
        <div class="p-5 flex flex-col gap-3">
          <span class="inline-flex items-center gap-2 text-[13px] font-bold text-paper/80">
            <span class="relative flex w-2.5 h-2.5" aria-hidden="true"><span class="absolute inset-0 rounded-full bg-sun motion-safe:animate-ping opacity-60"></span><span class="relative w-2.5 h-2.5 rounded-full bg-sun"></span></span>
            היריד שלך
          </span>
          <strong class="font-display font-normal text-xl leading-snug">${esc(fair.title)}</strong>
          ${fairFactsHTML(fair, 'text-[15px] text-paper/85')}
        </div>
        <div class="border-t-2 border-dashed border-paper/25 px-5 py-4 flex items-center justify-between gap-3">
          <span class="flex items-baseline gap-4 text-[15px]">
            <span><span class="tabnums font-display text-3xl leading-none text-sun">${c.approved}</span> מאושרים</span>
            ${waiting ? `<span class="font-bold text-sun">${waiting} מחכים לך</span>` : ''}
          </span>
          <button type="button" data-go="fairs" class="btn btn-sm bg-white/10 text-paper hover:bg-white/20">ניהול</button>
        </div>
      </div>`;
  };

  const render = () => {
    const s = store.get();
    el.hidden = s.role !== 'producer';
    if (el.hidden) return;
    markTabs(tabs, s.producerTab);
    catalog.hidden = s.producerTab !== 'catalog';
    fairsPanel.hidden = s.producerTab !== 'fairs';
    const mine = myFairs(s);
    setBadge(tabs, 'fairs', s.participations.filter((p) => mine.some((f) => f.id === p.fairId) && waitsOn(p, 'producer')).length);
    q('[data-stat-stalls]').textContent = String(s.businesses.length);
    q('[data-stat-fairs]').textContent = String(s.fairs.filter((f) => new Date(f.startsAt).getTime() > Date.now() - 864e5).length);
    renderTicket(s);

    const fair = selectedFair(s);
    target.innerHTML = fair
      ? `<label class="text-[15px] font-bold text-ink-soft flex items-center gap-2">מזמינים ל:
           ${
             mine.length > 1
               ? `<select data-fair-select class="field min-h-[44px] py-0 w-auto">${mine.map((f) => `<option value="${f.id}" ${f.id === fair.id ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}</select>`
               : `<span class="chip bg-primary-light text-primary-dark">${esc(fair.title)}</span>`
           }</label>`
      : `<button type="button" data-open-fair class="btn btn-quiet btn-sm">${icon('plus')}פתיחת יריד כדי להזמין</button>`;

    if (document.activeElement !== fQuery) fQuery.value = s.filters.query;
    fRegion.value = s.filters.region;
    if (document.activeElement !== fPrice) fPrice.value = s.filters.maxPrice === null ? '' : String(s.filters.maxPrice);
    fPower.value = s.filters.power;
    catsBox.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === s.filters.category)));
    const own = myBusiness(s);
    const list = filterBusinesses(s.businesses, s.filters);
    grid.innerHTML = list
      .map((b) => {
        const p = fair ? participationFor(s, fair.id, b.id) : undefined;
        return businessCardHTML(b, {
          fair,
          participation: p,
          whatsapp: p?.status === 'approved' ? s.businessPrivate[b.id]?.whatsapp : undefined,
          isMine: own?.id === b.id,
        });
      })
      .join('');
    empty.hidden = list.length > 0;
    grid.hidden = list.length === 0;
    q('[data-results]').textContent =
      list.length === s.businesses.length ? `כל ${s.businesses.length} הדוכנים` : `מוצגים ${list.length} מתוך ${s.businesses.length} דוכנים`;
    q('[data-clear]').hidden = !hasActiveFilters(s.filters);
  };

  store.subscribe((s, p) => {
    if (
      s.role !== p.role ||
      s.producerTab !== p.producerTab ||
      s.businesses !== p.businesses ||
      s.fairs !== p.fairs ||
      s.filters !== p.filters ||
      s.participations !== p.participations ||
      s.counts !== p.counts ||
      s.selectedFairId !== p.selectedFairId ||
      s.businessPrivate !== p.businessPrivate ||
      s.userId !== p.userId
    )
      render();
  });
  render();
}
