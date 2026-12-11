import { describe, expect, it } from 'vitest';
import type { BusinessDraft, FairDraft } from '../types';
import { dayKeyOf, israelToIso } from './dates';
import { businessColumns, fairColumns } from './mappers';
import { isValidLink, missingBusinessFields, missingFairFields } from './validation';
import { normalizePhone, whatsappLink } from './whatsapp';

const draft: BusinessDraft = {
  name: '  סטודיו גלי  ',
  categories: ['תכשיטים'],
  categoryOther: '',
  region: 'תל אביב והמרכז',
  city: 'רעננה',
  description: 'תכשיטי כסף',
  priceMin: 80,
  priceMax: 400,
  needsPower: false,
  powerNote: 'לא אמור להישמר',
  hasFittingRoom: null,
  widthCm: 200,
  depthCm: 80,
  tableNotes: '',
  instagram: '@gali.studio',
  availableDays: ['fri', 'sat'],
  evenings: false,
  whatsapp: '050-123 4567',
  photoCount: 2,
};

const fairDraft: FairDraft = {
  title: 'יריד חורף',
  region: 'השרון',
  city: 'רעננה',
  address: 'אחוזה 1',
  startDate: '2026-12-18',
  endDate: '2026-12-18',
  startTime: '10:00',
  endTime: '16:00',
  categories: [],
  stallCount: 20,
  stallPrice: 0,
  priceNote: '',
  description: '',
  contactPhone: '',
  paymentLink: '',
};

describe('missingBusinessFields', () => {
  it('passes a complete profile', () => {
    expect(missingBusinessFields(draft)).toEqual([]);
  });
  it('lists empty required fields, size and photos', () => {
    expect(missingBusinessFields({ ...draft, name: ' ', widthCm: 0, photoCount: 0 })).toEqual(['שם העסק', 'גודל הדוכן', 'לפחות תמונה אחת']);
  });
  it('needs a category from the list or a free one, and max ≥ min', () => {
    expect(missingBusinessFields({ ...draft, categories: [] })).toEqual(['קטגוריה']);
    expect(missingBusinessFields({ ...draft, categories: [], categoryOther: 'סבונים' })).toEqual([]);
    expect(missingBusinessFields({ ...draft, priceMin: 500, priceMax: 100 })).toEqual(['מחיר מקסימום לא קטן מהמינימום']);
    expect(missingBusinessFields({ ...draft, priceMin: NaN })).toEqual(['טווח מחירים']);
  });
});

describe('missingFairFields', () => {
  it('requires name, address, date and an end after the start', () => {
    expect(missingFairFields(fairDraft)).toEqual([]);
    expect(missingFairFields({ ...fairDraft, title: '', address: ' ', endTime: '09:00' })).toEqual(['שם היריד', 'כתובת', 'שעת סיום אחרי הפתיחה']);
  });
});

describe('mappers', () => {
  it('trims text and strips the @ from instagram', () => {
    const cols = businessColumns(draft);
    expect(cols.name).toBe('סטודיו גלי');
    expect(cols.instagram).toBe('gali.studio');
  });
  it('takes the region from a known city and drops the power note when no power is needed', () => {
    const cols = businessColumns(draft);
    expect(cols.region).toBe('השרון');
    expect(cols.power_note).toBe('');
    expect(businessColumns({ ...draft, city: 'כפר קטן שלא קיים', region: 'הדרום' }).region).toBe('הדרום');
  });
  it('writes a multi-day fair to its last day', () => {
    const cols = fairColumns({ ...fairDraft, endDate: '2026-12-19' });
    expect(cols.ends_at).toBe('2026-12-19T14:00:00.000Z');
  });
  it('writes fair times in Israel time', () => {
    const cols = fairColumns(fairDraft);
    expect(cols.starts_at).toBe('2026-12-18T08:00:00.000Z');
    expect(cols.ends_at).toBe('2026-12-18T14:00:00.000Z');
  });
});

describe('dates', () => {
  it('handles summer time', () => {
    expect(israelToIso('2026-07-03', '10:00')).toBe('2026-07-03T07:00:00.000Z');
  });
  it('reads the day of the week in Israel, not UTC', () => {
    // 23:30 UTC on Thursday is already Friday in Israel
    expect(dayKeyOf('2026-12-17T23:30:00Z')).toBe('fri');
  });
});

describe('links and phones', () => {
  it('accepts only http(s) payment links, or none', () => {
    expect(isValidLink('')).toBe(true);
    expect(isValidLink('https://www.bitpay.co.il/x')).toBe(true);
    expect(isValidLink('javascript:alert(1)')).toBe(false);
    expect(isValidLink('http://pay.example')).toBe(false); // payment links must be secure, as the forms say
  });
  it('normalizes Israeli numbers to 972', () => {
    expect(normalizePhone('050-123 4567')).toBe('972501234567');
    expect(normalizePhone('+972 (50) 123-4567')).toBe('972501234567');
  });
  it('builds a wa.me link with the message', () => {
    const link = whatsappLink('0501234567', 'יריד אביב');
    expect(link.startsWith('https://wa.me/972501234567?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1] ?? '')).toBe('יריד אביב');
  });
});
