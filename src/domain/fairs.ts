/** Rules about fairs: state, prices, and what each side's feed shows first. */
import { OTHER_CATEGORY } from '../data/constants';
import { dayText, hoursText, today, weekdaysOf } from '../lib/dates';
import { listed, ltr, shekels } from '../lib/text';
import type { Fair, Stall } from './types';

export type FairState = 'draft' | 'open' | 'closed' | 'cancelled' | 'ended';

/** "הסתיים" is not stored: it starts by itself the day after the last day. */
export function fairState(fair: Pick<Fair, 'status' | 'startDate' | 'endDate'>, now = today()): FairState {
  if (fair.status === 'draft' || fair.status === 'cancelled') return fair.status;
  const last = fair.endDate ?? fair.startDate;
  return last && last < now ? 'ended' : fair.status;
}

export const FAIR_STATUS: Record<FairState, { text: string; tone: string }> = {
  draft: { text: 'טיוטה', tone: 'you' },
  open: { text: 'פתוח להרשמה', tone: 'open' },
  closed: { text: 'הרשמה סגורה', tone: 'them' },
  cancelled: { text: 'בוטל', tone: '' },
  ended: { text: 'הסתיים', tone: '' },
};

export const whenText = (fair: Fair): string => listed(dayText(fair.startDate, fair.endDate), hoursText(fair.startTime, fair.endTime));
export const whenWhere = (fair: Fair): string => listed(whenText(fair), fair.city);

/** 17:00–16:00 on one day is a mistake. A night fair that ends by 06:00 is not, and neither is Friday 18:00 to Saturday 14:00. */
export const endsBeforeStart = (f: Pick<Fair, 'startDate' | 'endDate' | 'startTime' | 'endTime'>): boolean =>
  (!f.endDate || f.endDate === f.startDate) && !!f.startTime && !!f.endTime && f.endTime.slice(0, 5) <= f.startTime.slice(0, 5) && f.endTime.slice(0, 5) > '06:00';

export const soldOut = (fair: Pick<Fair, 'types'>): boolean => fair.types.length > 0 && fair.types.every((t) => t.soldOut);

/** "400–800 ₪", "350 ₪", "חינם". Types that are sold out do not count unless all of them are. */
export function priceRange(fair: Pick<Fair, 'types'>): string {
  const on = fair.types.filter((t) => !t.soldOut);
  const prices = (on.length ? on : fair.types).map((t) => t.price);
  if (prices.length === 0) return '';
  const [min, max] = [Math.min(...prices), Math.max(...prices)];
  if (min === max) return shekels(min);
  return `${ltr(`${min.toLocaleString('en-US')}–${max.toLocaleString('en-US')}`)} ₪`;
}

export interface FairFilters {
  query: string;
  region: string;
  category: string;
  weekday: string;
}
export const NO_FAIR_FILTERS: FairFilters = { query: '', region: '', category: '', weekday: '' };

const has = (query: string, ...texts: string[]) => {
  const q = query.trim().toLowerCase();
  return !q || texts.some((t) => t.toLowerCase().includes(q));
};

/** A stall's feed: open fairs only; fairs with nothing left last; then own regions first; then the nearest date. */
export function fairFeed(fairs: readonly Fair[], regions: readonly string[], f: FairFilters, now = today()): Fair[] {
  const rank = (x: Fair) => (soldOut(x) ? 2 : regions.includes(x.region) ? 0 : 1);
  return fairs
    .filter(
      (x) =>
        fairState(x, now) === 'open' &&
        has(f.query, x.title, x.city, x.address, x.producer.name) &&
        (!f.region || x.region === f.region) &&
        (!f.category || x.categories.length === 0 || x.categories.includes(f.category)) &&
        (!f.weekday || (x.startDate !== null && weekdaysOf(x.startDate, x.endDate).includes(Number(f.weekday)))),
    )
    .sort((a, b) => rank(a) - rank(b) || (a.startDate ?? '').localeCompare(b.startDate ?? '') || a.id - b.id);
}

/** The producer's next fair: the nearest one that is published and not over. */
export function nextFair(fairs: readonly Fair[], now = today()): Fair | undefined {
  return fairs
    .filter((x) => ['open', 'closed'].includes(fairState(x, now)))
    .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))[0];
}

export const categoryList = (s: Pick<Stall, 'categories' | 'categoryOther'>): string[] =>
  s.categoryOther.trim() ? [...s.categories, s.categoryOther.trim()] : [...s.categories];

export interface StallFilters {
  query: string;
  region: string;
  category: string;
}
export const NO_STALL_FILTERS: StallFilters = { query: '', region: '', category: '' };

/** A producer's feed: stalls that fit the next fair's region and categories first, and the newest first inside that. */
export function stallFeed(stalls: readonly Stall[], fair: Fair | undefined, f: StallFilters): Stall[] {
  const fit = (s: Stall) => {
    if (!fair) return 0;
    const category = fair.categories.length === 0 || s.categories.some((c) => fair.categories.includes(c));
    return (s.regions.includes(fair.region) ? 2 : 0) + (category ? 1 : 0);
  };
  return stalls
    .filter(
      (s) =>
        has(f.query, s.name, s.description, ...categoryList(s)) &&
        (!f.region || s.regions.includes(f.region)) &&
        (!f.category || (f.category === OTHER_CATEGORY ? s.categoryOther !== '' : s.categories.includes(f.category))),
    )
    .sort((a, b) => fit(b) - fit(a) || b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}
