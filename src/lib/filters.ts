import type { Business, Fair, FairFilters, Filters } from '../types';
import { fairDays, isUpcoming } from './dates';

export const EMPTY_FILTERS: Filters = { query: '', region: 'all', category: 'all', maxPrice: null, power: 'all' };
export const EMPTY_FAIR_FILTERS: FairFilters = { query: '', region: 'all', category: 'all', day: 'all' };

const matches = (query: string, ...texts: string[]) => {
  const q = query.trim().toLowerCase();
  return !q || texts.some((t) => t.toLowerCase().includes(q));
};

/** Keeps the stalls that match every filter that is set. */
export function filterBusinesses(list: readonly Business[], f: Filters): Business[] {
  return list.filter(
    (b) =>
      matches(f.query, b.name, b.description, b.city, b.categoryOther, ...b.categories) &&
      (f.region === 'all' || b.region === f.region) &&
      (f.category === 'all' || b.categories.includes(f.category)) &&
      (f.maxPrice === null || b.priceMin <= f.maxPrice) &&
      (f.power === 'all' || b.needsPower === (f.power === 'yes')),
  );
}

/** Upcoming fairs that match the filters, soonest first. A fair with no wanted categories matches any category. */
export function filterFairs(list: readonly Fair[], f: FairFilters, now = new Date()): Fair[] {
  return list
    .filter(
      (fair) =>
        isUpcoming(fair.startsAt, fair.endsAt, now) &&
        matches(f.query, fair.title, fair.city, fair.address, fair.description) &&
        (f.region === 'all' || fair.region === f.region) &&
        (f.category === 'all' || fair.categories.length === 0 || fair.categories.includes(f.category)) &&
        (f.day === 'all' || fairDays(fair.startsAt, fair.endsAt).includes(f.day)),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function hasActiveFilters(filters: Filters | FairFilters): boolean {
  return Object.values(filters).some((value) => value !== 'all' && value !== null && value !== '');
}
