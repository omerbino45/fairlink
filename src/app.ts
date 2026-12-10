import type { Fair } from './types';
import { mountFairModal } from './components/fairModal';
import { mountGallery } from './components/galleryModal';
import { mountHeader } from './components/header';
import { mountProducerView } from './components/producerView';
import { mountSpecModal } from './components/specModal';
import { mountToast } from './components/toast';
import { mountVendorView } from './components/vendorView';
import { PHOTO_CREDITS } from './data/photoCredits';
import { loadAll } from './lib/api';
import { esc, html } from './lib/dom';
import { icon } from './lib/icons';
import { createAppStore, setRole, type AppStore } from './state/appStore';

/** Builds the whole page inside `root`, loads the data and returns the store that drives it. */
export function createApp(root: HTMLElement, store: AppStore = createAppStore()): AppStore {
  root.innerHTML = '';
  const shell = html('<div class="min-h-screen flex flex-col"></div>');
  const main = html('<main id="main" class="flex-1 w-full"></main>');
  root.append(shell);

  const toast = mountToast(root);
  const gallery = mountGallery(root, store);
  const fairModal = mountFairModal(root, store, toast);
  const specModal = mountSpecModal(root);
  const openFair = (fair?: Fair) => {
    setRole(store, 'producer');
    fairModal.open(fair);
  };

  shell.append(html('<a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-[70] btn btn-primary btn-sm">דילוג לתוכן</a>'));
  mountHeader(shell, store, { onOpenFair: openFair });
  shell.append(main);

  const status = html(`
    <div class="wrap py-24 flex flex-col items-center gap-4 text-center" aria-live="polite">
      <span data-spin class="spinner w-8 h-8 border-[3px]" aria-hidden="true"></span>
      <p data-msg class="text-ink-muted">טוענים ירידים ודוכנים…</p>
      <button type="button" data-retry class="btn btn-primary" hidden>לנסות שוב</button>
    </div>`);
  const views = html('<div></div>');
  main.append(status, views);
  mountProducerView(views, store, { toast, onOpenGallery: gallery.open, onOpenFair: openFair });
  mountVendorView(views, store, { toast, specModal });

  status.querySelector('[data-retry]')!.addEventListener('click', () => {
    store.set({ loading: true, loadError: null });
    void loadAll(store);
  });
  const renderStatus = () => {
    const { loading, loadError } = store.get();
    status.hidden = !loading && !loadError;
    views.hidden = loading || !!loadError;
    status.querySelector<HTMLElement>('[data-spin]')!.hidden = !loading;
    status.querySelector<HTMLElement>('[data-retry]')!.hidden = !loadError;
    status.querySelector('[data-msg]')!.textContent = loadError ?? 'טוענים ירידים ודוכנים…';
  };
  store.subscribe((s, p) => {
    if (s.loading !== p.loading || s.loadError !== p.loadError) renderStatus();
  });
  renderStatus();

  shell.append(
    html(`
      <footer class="bg-ink text-paper/75">
        <div class="awning-edge" aria-hidden="true"></div>
        <div class="wrap py-10 flex flex-col gap-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span class="flex items-center gap-2.5">
              <span class="w-9 h-9 rounded-xl bg-accent text-paper flex items-center justify-center">${icon('stall', 'w-5 h-5')}</span>
              <span class="font-display text-xl text-paper" dir="ltr">FairLink</span>
            </span>
            <span class="text-[15px]">חיבור ישיר בין מפיקי ירידים לעסקים קטנים ודוכנים בישראל</span>
          </div>
          <div class="border-t border-white/10 pt-5 flex flex-col gap-1.5 text-[13px] text-paper/55">
            <span>פרויקט גמר ביזמות, יצירתיות וחדשנות · אב-טיפוס</span>
            <span>${esc(PHOTO_CREDITS)}</span>
          </div>
        </div>
      </footer>`),
  );

  void loadAll(store);
  return store;
}
