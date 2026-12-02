import type { Filters, Vendor } from '../types';

export const EMPTY_FILTERS: Filters = { region: 'all', category: 'all', price: 'all', power: 'all' };

/** Keeps the stalls that match every filter that is not set to "all". */
export function filterVendors(vendors: readonly Vendor[], filters: Filters): Vendor[] {
  return vendors.filter(
    (v) =>
      (filters.region === 'all' || v.region === filters.region) &&
      (filters.category === 'all' || v.category === filters.category) &&
      (filters.price === 'all' || v.price === filters.price) &&
      (filters.power === 'all' || v.power === filters.power),
  );
}

export function hasActiveFilters(filters: Filters): boolean {
  return Object.values(filters).some((value) => value !== 'all');
}
