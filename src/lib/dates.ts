import type { DayKey } from '../data/constants';

/** Fairs happen in Israel: every date is read and written in Israel time. */
export const TZ = 'Asia/Jerusalem';

const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: TZ });
const dateFmt = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const shortDateFmt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });

const WEEKDAYS: Record<string, DayKey> = { Sun: 'sun', Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat' };

/** Day of the week in Israel time. */
export function dayKeyOf(iso: string): DayKey {
  return WEEKDAYS[weekdayFmt.format(new Date(iso))] ?? 'sun';
}

const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** "2026-12-18" (Israel date) of an ISO timestamp. */
export function israelDate(iso: string): string {
  return ymdFmt.format(new Date(iso));
}

/** "10:00" (Israel time) of an ISO timestamp. */
export function israelTime(iso: string): string {
  return timeFmt.format(new Date(iso));
}

/** True when the fair ends on a later Israel date than it starts. */
export function isMultiDay(startIso: string, endIso: string | null): boolean {
  return !!endIso && israelDate(endIso) > israelDate(startIso);
}

/** Every day of the week the fair is open on (one entry per date, at most 7). */
export function fairDays(startIso: string, endIso: string | null): DayKey[] {
  const days: DayKey[] = [];
  const end = new Date(endIso ?? startIso).getTime();
  for (let t = new Date(startIso).getTime(); t <= end + 3600 * 1000 && days.length < 7; t += 24 * 3600 * 1000) {
    const d = dayKeyOf(new Date(t).toISOString());
    if (!days.includes(d)) days.push(d);
  }
  return days;
}

/** "יום שישי, 12 בדצמבר" or, for several days, "12.12–14.12" */
export function formatFairDates(startIso: string, endIso: string | null): string {
  return isMultiDay(startIso, endIso) ? `${formatShortDate(startIso)}–${formatShortDate(endIso!)}` : formatDate(startIso);
}

/** "יום שישי, 12 בדצמבר" */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

/** "12.12" */
export function formatShortDate(iso: string): string {
  return shortDateFmt.format(new Date(iso)).replace('/', '.');
}

/** Daily hours, "10:00–16:00" (or just the opening time) */
export function formatHours(startIso: string, endIso: string | null): string {
  const start = israelTime(startIso);
  return endIso ? `${start}–${israelTime(endIso)}` : start;
}

/** Offset of Israel time from UTC on a given date, in minutes (120 in winter, 180 in summer). */
function israelOffsetMinutes(utcGuess: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(utcGuess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((asUtc - utcGuess.getTime()) / 60000);
}

/** "2026-12-18" + "10:00" in Israel time -> ISO timestamp in UTC. */
export function israelToIso(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const naive = Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0);
  const offset = israelOffsetMinutes(new Date(naive));
  return new Date(naive - offset * 60000).toISOString();
}

/** True when the fair has not ended yet. */
export function isUpcoming(startIso: string, endIso: string | null, now = new Date()): boolean {
  return new Date(endIso ?? startIso).getTime() >= now.getTime() - 6 * 3600 * 1000;
}
