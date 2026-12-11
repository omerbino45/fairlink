import { describe, expect, it, vi } from 'vitest';
import { business, fair, participation } from '../test/fixtures';
import {
  countsFor,
  createAppStore,
  initialState,
  myBusiness,
  myFairs,
  removeParticipation,
  selectedFair,
  setFilter,
  setRole,
  upsertParticipation,
} from './appStore';

describe('app store', () => {
  it('starts loading, in the producer view', () => {
    const s = createAppStore().get();
    expect(s.loading).toBe(true);
    expect(s.role).toBe('producer');
  });

  it('notifies listeners on every change', () => {
    const store = createAppStore();
    const listener = vi.fn();
    store.subscribe(listener);
    setRole(store, 'vendor');
    setFilter(store, 'maxPrice', 200);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.get().filters.maxPrice).toBe(200);
  });

  it('finds the user’s own stall and fairs', () => {
    const store = createAppStore({
      ...initialState(),
      userId: 'me',
      businesses: [business({ id: 1 }), business({ id: 2, ownerId: 'me' })],
      fairs: [fair({ id: 5, organizerId: 'me', startsAt: '2027-01-02T08:00:00Z' }), fair({ id: 6 }), fair({ id: 7, organizerId: 'me' })],
    });
    expect(myBusiness(store.get())?.id).toBe(2);
    expect(myFairs(store.get()).map((f) => f.id)).toEqual([7, 5]);
    expect(selectedFair(store.get())?.id).toBe(7);
  });

  it('keeps public counts in step with participation changes', () => {
    const store = createAppStore({ ...initialState(), counts: { 1: { approved: 3, pending: 0 } } });
    upsertParticipation(store, participation({ id: 9 }));
    expect(countsFor(store.get(), 1)).toEqual({ approved: 3, pending: 1 });
    upsertParticipation(store, participation({ id: 9, status: 'approved' }));
    expect(countsFor(store.get(), 1)).toEqual({ approved: 4, pending: 0 });
    removeParticipation(store, 9);
    expect(countsFor(store.get(), 1)).toEqual({ approved: 3, pending: 0 });
  });
});
