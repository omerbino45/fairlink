import { describe, expect, it, vi } from 'vitest';
import type { VendorDraft } from '../types';
import {
  clearFilters,
  createAppStore,
  openFair,
  publishVendor,
  resetBookings,
  setFilter,
  setRole,
  toggleBooking,
} from './appStore';

const draft: VendorDraft = {
  name: 'דוכן חדש',
  region: 'הדרום',
  city: 'באר שבע',
  category: 'אמנות וקרמיקה',
  price: 'low',
  power: 'no',
  table: 'שולחן',
  phone: '',
  desc: 'קרמיקה',
  photos: ['p1'],
};

describe('app store', () => {
  it('starts in the producer view with 8 sample stalls and no bookings', () => {
    const s = createAppStore().get();
    expect(s.role).toBe('producer');
    expect(s.vendors).toHaveLength(8);
    expect(s.bookedIds.size).toBe(0);
  });

  it('notifies listeners on every change', () => {
    const store = createAppStore();
    const listener = vi.fn();
    store.subscribe(listener);
    setRole(store, 'vendor');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get().role).toBe('vendor');
  });

  it('toggles and resets bookings', () => {
    const store = createAppStore();
    expect(toggleBooking(store, 1)).toBe(true);
    expect(toggleBooking(store, 2)).toBe(true);
    expect(toggleBooking(store, 1)).toBe(false);
    expect([...store.get().bookedIds]).toEqual([2]);
    resetBookings(store);
    expect(store.get().bookedIds.size).toBe(0);
  });

  it('sets and clears filters', () => {
    const store = createAppStore();
    setFilter(store, 'price', 'high');
    expect(store.get().filters.price).toBe('high');
    clearFilters(store);
    expect(store.get().filters.price).toBe('all');
  });

  it('opening a fair makes it active, clears bookings and filters by its region', () => {
    const store = createAppStore();
    toggleBooking(store, 1);
    setRole(store, 'vendor');
    openFair(store, { title: ' יריד חורף ', region: 'ירושלים והסביבה', when: 'שבת', categories: ["אופנה וינטג'"] });
    const s = store.get();
    expect(s.activeEvent.title).toBe('יריד חורף');
    expect(s.role).toBe('producer');
    expect(s.bookedIds.size).toBe(0);
    expect(s.filters).toEqual({ region: 'ירושלים והסביבה', category: "אופנה וינטג'", price: 'all', power: 'all' });
  });

  it('publishing a stall puts it first and adds it to "my stalls"', () => {
    const store = createAppStore();
    const first = publishVendor(store, draft);
    const second = publishVendor(store, { ...draft, name: 'עוד דוכן' });
    const s = store.get();
    expect(first.id).toBe(101);
    expect(second.id).toBe(102);
    expect(s.vendors[0]?.id).toBe(102);
    expect(s.myVendorIds).toEqual([102, 101]);
  });
});
