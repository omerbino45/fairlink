import { html } from '../lib/dom';
import { setRole, type AppStore } from '../state/appStore';

const ACTIVE = ['bg-brand-teal', 'text-white', 'shadow-sm'];
const IDLE = ['text-slate-600', 'hover:text-slate-900'];

interface HeaderOptions {
  onOpenFair: () => void;
}

/** Sticky top bar: logo, producer/vendor switch and the "new fair" button. */
export function mountHeader(parent: HTMLElement, store: AppStore, { onOpenFair }: HeaderOptions): void {
  const el = html(`
    <header class="site-header sticky z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div class="gutter max-w-7xl mx-auto py-3 flex flex-col md:flex-row items-center justify-between gap-3">
        <div class="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-teal to-brand-tealDark flex items-center justify-center text-white shadow-md">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M4 10l1.5-5h13L20 10M6 10v9m12-9v9M3 19h18M9 14h6"/></svg>
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xl font-extrabold tracking-tight text-slate-900">FairLink</span>
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-tealLight text-brand-tealDark">B2B2C MVP</span>
              </div>
              <p class="text-xs text-slate-500 hidden sm:block">חיבור ישיר מבוסס מיקום ותמונות בין מפיקי ירידים לדוכנים</p>
            </div>
          </div>
          <button type="button" data-open-fair class="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-coral hover:bg-brand-coralDark text-white text-xs font-bold shadow transition active:scale-95">+ יריד חדש</button>
        </div>

        <div class="bg-slate-100 p-1 rounded-2xl border border-slate-200 flex items-center w-full md:w-auto">
          <button type="button" data-role="producer" class="flex-1 md:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
            <span>מפיק יריד</span>
          </button>
          <button type="button" data-role="vendor" class="flex-1 md:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
            <span>בעל/ת דוכן</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">חינם</span>
          </button>
        </div>

        <div class="hidden md:flex items-center gap-3">
          <button type="button" data-open-fair class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-coral hover:bg-brand-coralDark text-white text-sm font-bold shadow-sm hover:shadow transition active:scale-95">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
            <span>פתיחת יריד חדש</span>
          </button>
        </div>
      </div>
    </header>`);
  parent.append(el);

  const roleButtons = [...el.querySelectorAll<HTMLButtonElement>('[data-role]')];
  roleButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      setRole(store, btn.dataset.role === 'vendor' ? 'vendor' : 'producer');
      window.scrollTo({ top: 0 });
    }),
  );
  el.querySelectorAll('[data-open-fair]').forEach((btn) => btn.addEventListener('click', onOpenFair));

  const render = () => {
    const { role } = store.get();
    roleButtons.forEach((btn) => {
      const active = btn.dataset.role === role;
      btn.classList.remove(...ACTIVE, ...IDLE);
      btn.classList.add(...(active ? ACTIVE : IDLE));
      btn.setAttribute('aria-pressed', String(active));
    });
  };
  store.subscribe((s, prev) => {
    if (s.role !== prev.role) render();
  });
  render();
}
