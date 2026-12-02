import { mountBanner } from './components/banner';
import { mountFairModal } from './components/fairModal';
import { mountGallery } from './components/galleryModal';
import { mountHeader } from './components/header';
import { mountProducerView } from './components/producerView';
import { mountToast } from './components/toast';
import { mountVendorView } from './components/vendorView';
import { html } from './lib/dom';
import { createAppStore, type AppStore } from './state/appStore';

/** Builds the whole page inside `root` and returns the store that drives it. */
export function createApp(root: HTMLElement, store: AppStore = createAppStore()): AppStore {
  root.innerHTML = '';
  const shell = html('<div class="min-h-screen flex flex-col"></div>');
  const main = html('<main class="flex-1 w-full"></main>');
  root.append(shell);

  const toast = mountToast(root);
  const gallery = mountGallery(root, store, toast);
  const fairModal = mountFairModal(root, store, toast);

  mountHeader(shell, store, { onOpenFair: fairModal.open });
  mountBanner(shell, store, toast);
  shell.append(main);
  mountProducerView(main, store, { toast, onOpenGallery: gallery.open });
  mountVendorView(main, store, toast);

  shell.append(
    html(`
      <footer class="border-t border-line">
        <div class="gutter max-w-6xl mx-auto py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] text-ink-muted">
          <span><strong class="font-display font-semibold text-ink">FairLink</strong> · פרויקט גמר ביזמות, יצירתיות וחדשנות (אב-טיפוס)</span>
          <span>חיבור ישיר בין מפיקי ירידים לעסקים קטנים ודוכנים בישראל</span>
        </div>
      </footer>`),
  );

  return store;
}
