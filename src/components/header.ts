import { html } from '../lib/dom';
import { icon } from '../lib/icons';
import { setRole, type AppStore } from '../state/appStore';

const ACTIVE = ['bg-white', 'text-ink', 'shadow-card'];
const IDLE = ['text-ink-muted', 'hover:text-ink'];

interface HeaderOptions {
  onOpenFair: () => void;
}

/** Sticky top bar: logo, producer/vendor switch and the "new fair" button. */
export function mountHeader(parent: HTMLElement, store: AppStore, { onOpenFair }: HeaderOptions): void {
  const el = html(`
    <header class="site-header sticky z-30 bg-paper/90 backdrop-blur-md border-b border-line">
      <div class="gutter max-w-6xl mx-auto py-3 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-x-4 gap-y-3">
        <a href="#" data-home class="flex items-center gap-2.5 justify-self-start min-h-[44px]" aria-label="FairLink – דף הבית">
          <span class="w-9 h-9 rounded-[10px] bg-ink text-paper flex items-center justify-center">${icon('stall', 'w-5 h-5')}</span>
          <span class="font-display text-xl font-bold tracking-tight text-ink">FairLink</span>
        </a>

        <div role="group" aria-label="בחירת תפקיד" class="col-span-2 md:col-span-1 row-start-2 md:row-start-1 md:col-start-2 bg-line/60 p-1 rounded-xl flex items-center">
          <button type="button" data-role="producer" class="flex-1 md:flex-initial min-h-[40px] inline-flex items-center justify-center gap-2 px-4 rounded-[10px] text-sm font-bold transition">
            ${icon('calendar')}
            <span>מפיק יריד</span>
          </button>
          <button type="button" data-role="vendor" class="flex-1 md:flex-initial min-h-[40px] inline-flex items-center justify-center gap-2 px-4 rounded-[10px] text-sm font-bold transition">
            ${icon('bag')}
            <span>בעל/ת דוכן</span>
            <span class="text-[11px] leading-none px-1.5 py-1 rounded-md bg-ok-light text-ok font-bold">חינם</span>
          </button>
        </div>

        <button type="button" data-open-fair class="btn btn-accent btn-sm justify-self-end">
          ${icon('plus')}
          <span>יריד חדש</span>
        </button>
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
  el.querySelector('[data-home]')!.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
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
