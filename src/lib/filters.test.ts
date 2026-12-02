import { describe, expect, it } from 'vitest';
import { SAMPLE_VENDORS } from '../data/sampleVendors';
import { EMPTY_FILTERS, filterVendors, hasActiveFilters } from './filters';

describe('filterVendors', () => {
  it('returns every stall when no filter is set', () => {
    expect(filterVendors(SAMPLE_VENDORS, EMPTY_FILTERS)).toHaveLength(SAMPLE_VENDORS.length);
  });

  it('filters by region', () => {
    const result = filterVendors(SAMPLE_VENDORS, { ...EMPTY_FILTERS, region: 'השרון' });
    expect(result.map((v) => v.id)).toEqual([4, 6]);
  });

  it('combines filters', () => {
    const result = filterVendors(SAMPLE_VENDORS, {
      region: 'תל אביב והמרכז',
      category: 'אוכל וקינוחים',
      price: 'low',
      power: 'yes',
    });
    expect(result.map((v) => v.id)).toEqual([2, 5]);
  });

  it('returns nothing when no stall matches', () => {
    expect(filterVendors(SAMPLE_VENDORS, { ...EMPTY_FILTERS, region: 'הדרום' })).toEqual([]);
  });
});

describe('hasActiveFilters', () => {
  it('is false for the empty filters and true once one is set', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, power: 'no' })).toBe(true);
  });
});
