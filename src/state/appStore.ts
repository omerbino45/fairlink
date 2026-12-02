import { SAMPLE_VENDORS } from '../data/sampleVendors';
import { EMPTY_FILTERS } from '../lib/filters';
import { vendorFromDraft } from '../lib/validation';
import type { AppState, FairDraft, Filters, Role, Vendor, VendorDraft } from '../types';
import { createStore, type Store } from './store';

export type AppStore = Store<AppState>;

export const DEFAULT_EVENT = {
  title: 'יריד עיצוב וקינוחים – שדרות רוטשילד',
  region: 'תל אביב והמרכז',
  when: 'שישי הקרוב, 10:00–16:00',
  categories: ['תכשיטים', 'אוכל וקינוחים'],
} as const satisfies FairDraft;

export function initialState(): AppState {
  return {
    role: 'producer',
    vendors: SAMPLE_VENDORS,
    bookedIds: new Set(),
    myVendorIds: [],
    activeEvent: DEFAULT_EVENT,
    filters: EMPTY_FILTERS,
  };
}

export function createAppStore(state: AppState = initialState()): AppStore {
  return createStore(state);
}

/* ---------- Actions: the only places that change state ---------- */

export function setRole(store: AppStore, role: Role): void {
  store.set({ role });
}

export function setFilter<K extends keyof Filters>(store: AppStore, key: K, value: Filters[K]): void {
  store.set((s) => ({ filters: { ...s.filters, [key]: value } }));
}

export function clearFilters(store: AppStore): void {
  store.set({ filters: EMPTY_FILTERS });
}

/** Books a stall for the active fair, or cancels the booking. Returns true when it is now booked. */
export function toggleBooking(store: AppStore, vendorId: number): boolean {
  const booked = new Set(store.get().bookedIds);
  const nowBooked = !booked.delete(vendorId);
  if (nowBooked) booked.add(vendorId);
  store.set({ bookedIds: booked });
  return nowBooked;
}

export function resetBookings(store: AppStore): void {
  store.set({ bookedIds: new Set() });
}

/**
 * Opens a new fair: it becomes the active event, earlier bookings are cleared,
 * and the stall list is narrowed to the fair's region (and category, when exactly one was picked).
 */
export function openFair(store: AppStore, draft: FairDraft): void {
  const [onlyCategory, ...rest] = draft.categories;
  store.set({
    role: 'producer',
    activeEvent: { ...draft, title: draft.title.trim(), when: draft.when.trim() },
    bookedIds: new Set(),
    filters: {
      ...EMPTY_FILTERS,
      region: draft.region,
      category: onlyCategory && rest.length === 0 ? onlyCategory : 'all',
    },
  });
}

/** Publishes a stall from the sign-up form. It goes first in the producer's list. */
export function publishVendor(store: AppStore, draft: VendorDraft): Vendor {
  const { vendors, myVendorIds } = store.get();
  const id = Math.max(100, ...vendors.map((v) => v.id)) + 1;
  const vendor = vendorFromDraft(draft, id);
  store.set({ vendors: [vendor, ...vendors], myVendorIds: [id, ...myVendorIds] });
  return vendor;
}

export function findVendor(state: AppState, id: number): Vendor | undefined {
  return state.vendors.find((v) => v.id === id);
}
