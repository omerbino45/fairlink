import type { Business, Fair, FairFilters, Filters } from '../types';
import { dayKeyOf, isUpcoming } from './dates';

export const EMPTY_FILTERS: Filters = { region: 'all', category: 'all', price: 'all', power: 'all' };
export const EMPTY_FAIR_FILTERS: FairFilters = { region: 'all', category: 'all', day: 'all' };

/** Keeps the stalls that match every filter that is not set to "all". */
export function filterBusinesses(list: readonly Business[], f: Filters): Business[] {
  return list.filter(
    (b) =>
      (f.region === 'all' || b.region === f.region) &&
      (f.category === 'all' || b.category === f.category) &&
      (f.price === 'all' || b.priceRange === f.price) &&
      (f.power === 'all' || b.needsPower === (f.power === 'yes')),
  );
}

/** Upcoming fairs that match the filters, soonest first. A fair with no wanted categories matches any category. */
export function filterFairs(list: readonly Fair[], f: FairFilters, now = new Date()): Fair[] {
  return list
    .filter(
      (fair) =>
        isUpcoming(fair.startsAt, fair.endsAt, now) &&
        (f.region === 'all' || fair.region === f.region) &&
        (f.category === 'all' || fair.categories.length === 0 || fair.categories.includes(f.category)) &&
        (f.day === 'all' || dayKeyOf(fair.startsAt) === f.day),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function hasActiveFilters(filters: Filters | FairFilters): boolean {
  return Object.values(filters).some((value) => value !== 'all');
}
