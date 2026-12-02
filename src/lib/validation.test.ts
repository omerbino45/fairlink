import { describe, expect, it } from 'vitest';
import type { VendorDraft } from '../types';
import { missingFairFields, missingVendorFields, vendorFromDraft } from './validation';
import { normalizePhone, whatsappLink } from './whatsapp';

const draft: VendorDraft = {
  name: '  סטודיו גלי  ',
  region: 'השרון',
  city: '',
  category: 'תכשיטים',
  price: 'mid',
  power: 'no',
  table: "שולחן 2 מ'",
  phone: '+972-50-123 4567',
  desc: 'תכשיטי כסף',
  photos: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
};

describe('missingVendorFields', () => {
  it('passes a complete form', () => {
    expect(missingVendorFields(draft)).toEqual([]);
  });

  it('lists empty required fields, including photos', () => {
    expect(missingVendorFields({ ...draft, name: ' ', desc: '', photos: [] })).toEqual([
      'שם העסק',
      'תיאור הדוכן',
      'לפחות תמונה אחת',
    ]);
  });
});

describe('missingFairFields', () => {
  it('requires a name and a date', () => {
    expect(missingFairFields({ title: '', region: 'השרון', when: ' ', categories: [] })).toEqual(['שם היריד', 'תאריך ושעות']);
  });
});

describe('vendorFromDraft', () => {
  const vendor = vendorFromDraft(draft, 101);

  it('trims text, marks the stall as new and keeps at most 5 photos', () => {
    expect(vendor.name).toBe('סטודיו גלי');
    expect(vendor.isNew).toBe(true);
    expect(vendor.rating).toBeNull();
    expect(vendor.photos).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });

  it('falls back to the region name when no city was given', () => {
    expect(vendor.city).toBe('השרון');
  });

  it('stores the phone as digits only', () => {
    expect(vendor.phone).toBe('972501234567');
  });
});

describe('whatsapp', () => {
  it('normalizes phone numbers', () => {
    expect(normalizePhone('+972 (50) 123-4567')).toBe('972501234567');
  });

  it('builds a wa.me link with the fair in the message', () => {
    const link = whatsappLink({ name: 'דוכן', phone: '972501234567' }, { title: 'יריד אביב', when: 'שבת' });
    expect(link.startsWith('https://wa.me/972501234567?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1] ?? '')).toContain('יריד אביב');
  });
});
