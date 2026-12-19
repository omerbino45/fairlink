import { describe, expect, it } from 'vitest';
import { ago, dayText, hoursText, shortDay, today, weekdaysOf } from './dates';

describe('dates', () => {
  it('uses the Israeli day, also after midnight', () => {
    expect(today(new Date('2027-01-07T22:30:00Z'))).toBe('2027-01-08');
  });
  it('writes days and ranges', () => {
    expect(dayText('2027-01-08', null, '2026-12-18')).toBe('יום שישי 8.1');
    expect(dayText('2027-01-08', '2027-01-09', '2026-12-18')).toBe('שישי 8.1 עד שבת 9.1');
    expect(dayText(null, null)).toBe('עוד אין תאריך');
    expect(shortDay('2026-03-13', '2026-12-18')).toBe('13.3.2026');
  });
  it('writes hours', () => {
    expect(hoursText('10:00:00', '16:00:00').replace(/[\u2060\u2066-\u2069]/g, '')).toBe('10:00–16:00');
    expect(hoursText('10:00', null)).toBe('10:00');
    expect(hoursText(null, null)).toBe('');
  });
  it('lists the weekdays of a fair of several days', () => {
    expect(weekdaysOf('2027-01-08', '2027-01-09')).toEqual([5, 6]);
    expect(weekdaysOf('2027-01-08', null)).toEqual([5]);
  });
  it('says how long ago', () => {
    const now = new Date('2027-01-08T12:00:00Z');
    expect(ago('2027-01-08T11:59:40Z', now)).toBe('עכשיו');
    expect(ago('2027-01-08T11:30:00Z', now)).toBe('לפני 30 דקות');
    expect(ago('2027-01-08T08:30:00Z', now)).toBe('10:30');
    expect(ago('2027-01-07T08:30:00Z', now)).toBe('אתמול');
  });
});
