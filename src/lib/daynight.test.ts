import { describe, expect, it } from 'vitest';
import { dayOrNight, sunset } from './daynight';

const at = (hour: string) => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3));
const hour = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

describe('day or night', () => {
  it('knows the sunset in Tel Aviv, in winter and in summer time', () => {
    expect(Math.abs(sunset('2026-12-21') - at('16:40'))).toBeLessThanOrEqual(3);
    expect(Math.abs(sunset('2026-06-21') - at('19:50'))).toBeLessThanOrEqual(3);
  });
  it('a winter evening is night, the same hour in summer is day', () => {
    expect(dayOrNight('2027-01-14', '18:00')).toBe('night');
    expect(dayOrNight('2027-07-15', '18:00')).toBe('day');
    expect(dayOrNight('2027-07-15', '20:30:00')).toBe('night');
  });
  it('a fair that starts in daylight stays day, also when it ends after dark', () => {
    expect(dayOrNight('2027-01-08', '10:00')).toBe('day');
  });
  it('exactly at sunset is night, a minute before is day', () => {
    const s = sunset('2027-01-14');
    expect(dayOrNight('2027-01-14', hour(s))).toBe('night');
    expect(dayOrNight('2027-01-14', hour(s - 1))).toBe('day');
  });
  it('the clock change moves sunset by an hour', () => {
    expect(sunset('2027-03-27') - sunset('2027-03-25')).toBeGreaterThan(55);
  });
  it('no hour or no date yet means day', () => {
    expect(dayOrNight('2027-01-14', '')).toBe('day');
    expect(dayOrNight(null, '20:00')).toBe('day');
  });
});
