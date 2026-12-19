import { ltr } from './text';

/** Fairs happen in Israel. Days are plain "2027-01-08" strings and hours plain "10:00" strings, so no time-zone maths. */
export const TZ = 'Asia/Jerusalem';

const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hm = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;

export const today = (now = new Date()): string => ymd.format(now);

const utc = (day: string) => new Date(`${day}T00:00:00Z`);

/** 0 = Sunday */
export const weekday = (day: string): number => utc(day).getUTCDay();

/** "8.1", with the year when it is not this year or the next few months: "8.1.2026" */
export function shortDay(day: string, now = today()): string {
  const [y, m, d] = day.split('-').map(Number);
  const months = (y! - Number(now.slice(0, 4))) * 12 + m! - Number(now.slice(5, 7));
  return months < -1 || months > 10 ? `${d}.${m}.${y}` : `${d}.${m}`;
}

/** "יום שישי 8.1" or "שישי 8.1 עד שבת 9.1" */
export function dayText(start: string | null, end: string | null, now = today()): string {
  if (!start) return 'עוד אין תאריך';
  const one = (d: string) => `${WEEKDAYS[weekday(d)]} ${shortDay(d, now)}`;
  return end && end > start ? `${one(start)} עד ${one(end)}` : `יום ${one(start)}`;
}
/** The same in two lines, for the block of facts on a fair's page: "יום שישי" and "8.1" */
export function dayParts(start: string, end: string | null, now = today()): { label: string; value: string } {
  const several = !!end && end > start;
  return several
    ? { label: `${WEEKDAYS[weekday(start)]} עד ${WEEKDAYS[weekday(end)]}`, value: ltr(`${shortDay(start, now)}–${shortDay(end, now)}`) }
    : { label: `יום ${WEEKDAYS[weekday(start)]}`, value: shortDay(start, now) };
}
/** Days from today; negative when it has passed. */
export const daysTo = (day: string, now = today()): number => Math.round((utc(day).getTime() - utc(now).getTime()) / 86_400_000);

const hour = (t: string) => t.slice(0, 5);
/** "10:00–16:00", "10:00" or "" */
export function hoursText(start: string | null, end: string | null): string {
  if (!start) return end ? `עד ${hour(end)}` : '';
  return end ? ltr(`${hour(start)}–${hour(end)}`) : hour(start);
}

/** Every weekday (0–6) a fair is open on. */
export function weekdaysOf(start: string, end: string | null): number[] {
  const days = new Set<number>();
  const last = utc(end ?? start).getTime();
  for (let t = utc(start).getTime(); t <= last && days.size < 7; t += 86_400_000) days.add(new Date(t).getUTCDay());
  return [...days];
}

/** "עכשיו", "לפני 5 דקות", "14:30", "אתמול", "8.1" */
export function ago(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return 'עכשיו';
  if (minutes < 60) return minutes === 1 ? 'לפני דקה' : `לפני ${minutes} דקות`;
  if (today(then) === today(now)) return hm.format(then);
  if (today(then) === today(new Date(now.getTime() - 86_400_000))) return 'אתמול';
  return shortDay(today(then), today(now));
}
export const clock = (iso: string): string => hm.format(new Date(iso));
