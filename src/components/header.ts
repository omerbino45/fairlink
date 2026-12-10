import { html } from '../lib/dom';
import { icon } from '../lib/icons';
import { setRole, type AppStore } from '../state/appStore';

const ACTIVE = ['bg-ink', 'text-paper', 'shadow-card'];
const IDLE = ['text-ink-soft', 'hover:text-ink', 'hover:bg-white'];

interface HeaderOptions {
  onOpenFair: () => void;
}

/** Sticky top bar: logo, producer/vendor switch and the "new fair" button. */
export function mountHeader(parent: HTMLElement, store: AppStore, { onOpenFair }: HeaderOptions): void {
  const el = html(`
    <header class="site-header sticky z-30 bg-paper/90 backdrop-blur-md">
      <div class="wrap py-3 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-x-4 gap-y-3">
        <a href="#" data-home class="group flex items-center gap-2.5 justify-self-start min-h-[44px]" aria-label="FairLink – דף הבית">
          <span class="w-10 h-10 rounded-xl bg-accent text-paper flex items-center justify-center transition-transform duration-300 group-hover:-rotate-6">${icon('stall', 'w-[22px] h-[22px]')}</span>
          <span class="font-display text-2xl leading-none text-ink" dir="ltr">FairLink</span>
        </a>

        <div role="group" aria-label="בחירת תפקיד" class="col-span-2 md:col-span-1 row-start-2 md:row-start-1 md:col-start-2 bg-sand p-1 rounded-2xl flex items-center ring-1 ring-inset ring-line">
          <button type="button" data-role="producer" class="flex-1 md:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 rounded-xl text-[15px] font-bold transition duration-200">
            ${icon('calendar')}
            <span>מפיק/ת יריד</span>
          </button>
          <button type="button" data-role="vendor" class="flex-1 md:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 rounded-xl text-[15px] font-bold transition duration-200">
            ${icon('bag')}
            <span>בעל/ת דוכן</span>
            <span class="text-[11px] leading-none px-1.5 py-1 rounded-md bg-sun text-ink font-extrabold">חינם</span>
          </button>
        </div>

        <button type="button" data-open-fair class="btn btn-accent btn-sm justify-self-end">
          ${icon('plus')}
          <span>יריד חדש</span>
        </button>
      </div>
      <div class="awning-edge absolute inset-x-0 top-full pointer-events-none" aria-hidden="true"></div>
    </header>`);
  parent.append(el);

  const roleButtons = [...el.querySelectorAll<HTMLButtonElement>('[data-role]')];
  roleButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      setRole(store, btn.dataset.role === 'vendor' ? 'vendor' : 'producer');
      window.scrollTo({ top: 0 });
    }),
  );
  el.querySelector('[data-home]')!.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  el.querySelectorAll('[data-open-fair]').forEach((btn) => btn.addEventListener('click', () => onOpenFair()));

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
