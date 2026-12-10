import { describe, expect, it } from 'vitest';
import { business, fair } from '../test/fixtures';
import { EMPTY_FAIR_FILTERS, EMPTY_FILTERS, filterBusinesses, filterFairs, hasActiveFilters } from './filters';

const stalls = [
  business({ id: 1, region: 'השרון', category: 'תכשיטים', priceRange: 'low', needsPower: false }),
  business({ id: 2, region: 'הדרום', category: 'אוכל וקינוחים', priceRange: 'low', needsPower: true }),
  business({ id: 3, region: 'השרון', category: 'אוכל וקינוחים', priceRange: 'high', needsPower: true }),
];

describe('filterBusinesses', () => {
  it('returns every stall when no filter is set', () => {
    expect(filterBusinesses(stalls, EMPTY_FILTERS)).toHaveLength(3);
  });

  it('combines region, category, price and power', () => {
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, region: 'השרון' }).map((b) => b.id)).toEqual([1, 3]);
    expect(filterBusinesses(stalls, { region: 'all', category: 'אוכל וקינוחים', price: 'low', power: 'yes' }).map((b) => b.id)).toEqual([2]);
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, power: 'no' }).map((b) => b.id)).toEqual([1]);
  });
});

describe('filterFairs', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const fairs = [
    fair({ id: 1, startsAt: '2026-12-19T09:00:00Z', endsAt: null, categories: ['תכשיטים'] }), // Saturday
    fair({ id: 2, startsAt: '2026-12-18T08:00:00Z', endsAt: null, region: 'הדרום' }), // Friday, any category
    fair({ id: 3, startsAt: '2026-12-15T16:00:00Z', endsAt: null, categories: ['אוכל וקינוחים'] }), // Tuesday
    fair({ id: 4, startsAt: '2026-12-01T08:00:00Z', endsAt: null }), // past
  ];

  it('drops past fairs and sorts soonest first', () => {
    expect(filterFairs(fairs, EMPTY_FAIR_FILTERS, now).map((f) => f.id)).toEqual([3, 2, 1]);
  });

  it('filters by day in Israel time', () => {
    expect(filterFairs(fairs, { ...EMPTY_FAIR_FILTERS, day: 'sat' }, now).map((f) => f.id)).toEqual([1]);
    expect(filterFairs(fairs, { ...EMPTY_FAIR_FILTERS, day: 'weekday' }, now).map((f) => f.id)).toEqual([3]);
  });

  it('treats a fair with no wanted categories as open to all', () => {
    expect(filterFairs(fairs, { ...EMPTY_FAIR_FILTERS, category: 'תכשיטים' }, now).map((f) => f.id)).toEqual([2, 1]);
  });
});

describe('hasActiveFilters', () => {
  it('is false for the empty filters and true once one is set', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FAIR_FILTERS, day: 'fri' })).toBe(true);
  });
});
