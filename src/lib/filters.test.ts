import { describe, expect, it } from 'vitest';
import { business, fair } from '../test/fixtures';
import { EMPTY_FAIR_FILTERS, EMPTY_FILTERS, filterBusinesses, filterFairs, hasActiveFilters } from './filters';

const stalls = [
  business({ id: 1, name: 'כסף וזהב', region: 'השרון', categories: ['תכשיטים'], priceMin: 50, priceMax: 120, needsPower: false }),
  business({ id: 2, region: 'הדרום', categories: ['אוכל וקינוחים', 'מוצרי מזווה'], priceMin: 20, priceMax: 90, needsPower: true }),
  business({ id: 3, region: 'השרון', categories: ['אוכל וקינוחים'], priceMin: 300, priceMax: 900, needsPower: true }),
];

describe('filterBusinesses', () => {
  it('returns every stall when no filter is set', () => {
    expect(filterBusinesses(stalls, EMPTY_FILTERS)).toHaveLength(3);
  });

  it('combines region, any of the categories, max price and power', () => {
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, region: 'השרון' }).map((b) => b.id)).toEqual([1, 3]);
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, category: 'אוכל וקינוחים', maxPrice: 100, power: 'yes' }).map((b) => b.id)).toEqual([2]);
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, category: 'מוצרי מזווה' }).map((b) => b.id)).toEqual([2]);
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, power: 'no' }).map((b) => b.id)).toEqual([1]);
  });

  it('searches by name', () => {
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, query: 'זהב' }).map((b) => b.id)).toEqual([1]);
  });

  it('searches the categories too', () => {
    expect(filterBusinesses(stalls, { ...EMPTY_FILTERS, query: 'מזווה' }).map((b) => b.id)).toEqual([2]);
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
    expect(filterFairs(fairs, { ...EMPTY_FAIR_FILTERS, day: 'tue' }, now).map((f) => f.id)).toEqual([3]);
  });

  it('matches a multi-day fair on every day it is open', () => {
    const weekend = fair({ id: 5, startsAt: '2026-12-18T08:00:00Z', endsAt: '2026-12-19T15:00:00Z' }); // Fri–Sat
    expect(filterFairs([weekend], { ...EMPTY_FAIR_FILTERS, day: 'sat' }, now).map((f) => f.id)).toEqual([5]);
    expect(filterFairs([weekend], { ...EMPTY_FAIR_FILTERS, day: 'sun' }, now)).toEqual([]);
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
