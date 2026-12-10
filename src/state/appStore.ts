import { EMPTY_FAIR_FILTERS, EMPTY_FILTERS } from '../lib/filters';
import type {
  AppState,
  Business,
  BusinessPrivate,
  Fair,
  FairCounts,
  FairFilters,
  FairPrivate,
  Filters,
  Participation,
  ProducerTab,
  Role,
  VendorTab,
} from '../types';
import { createStore, type Store } from './store';

export type AppStore = Store<AppState>;

export function initialState(): AppState {
  return {
    role: 'producer',
    loading: true,
    loadError: null,
    userId: null,
    businesses: [],
    fairs: [],
    counts: {},
    participations: [],
    fairPrivate: {},
    businessPrivate: {},
    filters: EMPTY_FILTERS,
    fairFilters: EMPTY_FAIR_FILTERS,
    producerTab: 'catalog',
    vendorTab: 'board',
    selectedFairId: null,
  };
}

export function createAppStore(state: AppState = initialState()): AppStore {
  return createStore(state);
}

/* ---------- Selectors ---------- */

export function findBusiness(s: AppState, id: number): Business | undefined {
  return s.businesses.find((b) => b.id === id);
}

export function findFair(s: AppState, id: number): Fair | undefined {
  return s.fairs.find((f) => f.id === id);
}

/** The signed-in user's stall profile (one per user). */
export function myBusiness(s: AppState): Business | undefined {
  return s.userId ? s.businesses.find((b) => b.ownerId === s.userId) : undefined;
}

/** Fairs this user organizes, soonest first. */
export function myFairs(s: AppState): Fair[] {
  return s.fairs.filter((f) => s.userId !== null && f.organizerId === s.userId).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function selectedFair(s: AppState): Fair | undefined {
  const mine = myFairs(s);
  return mine.find((f) => f.id === s.selectedFairId) ?? mine[0];
}

export function participationFor(s: AppState, fairId: number, businessId: number): Participation | undefined {
  return s.participations.find((p) => p.fairId === fairId && p.businessId === businessId);
}

export function participationsOfFair(s: AppState, fairId: number): Participation[] {
  return s.participations.filter((p) => p.fairId === fairId);
}

export function countsFor(s: AppState, fairId: number): FairCounts {
  return s.counts[fairId] ?? { approved: 0, pending: 0 };
}

/* ---------- Actions: the only places that change state ---------- */

export function setRole(store: AppStore, role: Role): void {
  store.set({ role });
}

export function setProducerTab(store: AppStore, producerTab: ProducerTab): void {
  store.set({ role: 'producer', producerTab });
}

export function setVendorTab(store: AppStore, vendorTab: VendorTab): void {
  store.set({ role: 'vendor', vendorTab });
}

export function selectFair(store: AppStore, selectedFairId: number): void {
  store.set({ selectedFairId });
}

export function setFilter<K extends keyof Filters>(store: AppStore, key: K, value: Filters[K]): void {
  store.set((s) => ({ filters: { ...s.filters, [key]: value } }));
}

export function clearFilters(store: AppStore): void {
  store.set({ filters: EMPTY_FILTERS });
}

export function setFairFilter<K extends keyof FairFilters>(store: AppStore, key: K, value: FairFilters[K]): void {
  store.set((s) => ({ fairFilters: { ...s.fairFilters, [key]: value } }));
}

export function clearFairFilters(store: AppStore): void {
  store.set({ fairFilters: EMPTY_FAIR_FILTERS });
}

/** Puts a business into the list (new ones first, existing ones replaced in place). */
export function upsertBusiness(store: AppStore, business: Business): void {
  store.set((s) => ({
    businesses: s.businesses.some((b) => b.id === business.id)
      ? s.businesses.map((b) => (b.id === business.id ? business : b))
      : [business, ...s.businesses],
  }));
}

export function upsertFair(store: AppStore, fair: Fair): void {
  store.set((s) => ({
    fairs: s.fairs.some((f) => f.id === fair.id) ? s.fairs.map((f) => (f.id === fair.id ? fair : f)) : [...s.fairs, fair],
  }));
}

export function removeFair(store: AppStore, fairId: number): void {
  store.set((s) => ({
    fairs: s.fairs.filter((f) => f.id !== fairId),
    participations: s.participations.filter((p) => p.fairId !== fairId),
    selectedFairId: s.selectedFairId === fairId ? null : s.selectedFairId,
  }));
}

/** Adds or replaces a participation and keeps the public counts in step. */
export function upsertParticipation(store: AppStore, p: Participation): void {
  store.set((s) => {
    const before = s.participations.find((x) => x.id === p.id);
    const participations = before ? s.participations.map((x) => (x.id === p.id ? p : x)) : [...s.participations, p];
    return { participations, counts: adjustCounts(s.counts, before, p) };
  });
}

export function removeParticipation(store: AppStore, id: number): void {
  store.set((s) => {
    const before = s.participations.find((x) => x.id === id);
    return { participations: s.participations.filter((x) => x.id !== id), counts: adjustCounts(s.counts, before, undefined) };
  });
}

export function setFairPrivate(store: AppStore, value: FairPrivate): void {
  store.set((s) => ({ fairPrivate: { ...s.fairPrivate, [value.fairId]: value } }));
}

export function setBusinessPrivate(store: AppStore, value: BusinessPrivate): void {
  store.set((s) => ({ businessPrivate: { ...s.businessPrivate, [value.businessId]: value } }));
}

function adjustCounts(
  counts: Readonly<Record<number, FairCounts>>,
  before: Participation | undefined,
  after: Participation | undefined,
): Record<number, FairCounts> {
  const next = { ...counts };
  const bump = (p: Participation | undefined, by: number) => {
    if (!p || (p.status !== 'approved' && p.status !== 'pending')) return;
    const c = { ...(next[p.fairId] ?? { approved: 0, pending: 0 }) };
    c[p.status] = Math.max(0, c[p.status] + by);
    next[p.fairId] = c;
  };
  bump(before, -1);
  bump(after, 1);
  return next;
}
