/** Fixed lists the whole app shares. */
import { CITIES_BY_REGION } from './cities';

export const REGIONS = ['תל אביב והמרכז', 'השרון', 'ירושלים והסביבה', 'חיפה והצפון', 'הדרום', 'יהודה ושומרון'] as const;
export type Region = (typeof REGIONS)[number];

export const CATEGORIES = [
  'תכשיטים',
  'אוכל וקינוחים',
  'אמנות וקרמיקה',
  "אופנה וינטג'",
  'נרות וטיפוח',
  'עור ואקססוריז',
  'צמחים ובית',
  'ספרים ותקליטים',
  'מוצרי מזווה',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Most categories a stall can pick from the list (plus an optional free "other"). */
export const MAX_CATEGORIES = 3;

/** In audience lists: stalls that wrote a category of their own. */
export const OTHER_CATEGORY = 'אחר';

export const WEEKDAY_OPTIONS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;

/** The highest price, in shekels, that anybody types on purpose. */
export const MAX_PRICE = 1_000_000;

/** Most photos a single stall can show. */
export const MAX_PHOTOS = 8;

/** Longest side, in pixels, that uploaded photos are scaled down to. */
export const PHOTO_MAX_SIDE = 1280;

export function isRegion(value: string): value is Region {
  return (REGIONS as readonly string[]).includes(value);
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

/* ---------- Cities ---------- */

/** Every locality, A–Z, for the city autocomplete. */
export const ALL_CITIES: readonly string[] = Object.values(CITIES_BY_REGION)
  .flat()
  .sort((a, b) => a.localeCompare(b, 'he'));

/** Ignores spaces, hyphens, quotes and apostrophes, so "תל אביב" finds "תל אביב - יפו". */
const normalize = (s: string) => s.replace(/[\s\-–"'״׳`]/g, '');

const CITY_REGION = new Map<string, { name: string; region: Region }>();
for (const [region, names] of Object.entries(CITIES_BY_REGION) as [Region, readonly string[]][]) {
  for (const name of names) CITY_REGION.set(normalize(name), { name, region });
}

/** The official name and region of a city the user typed, or undefined when it is not a known locality. */
export function lookupCity(typed: string): { name: string; region: Region } | undefined {
  const key = normalize(typed.trim());
  if (!key) return undefined;
  const exact = CITY_REGION.get(key);
  if (exact) return exact;
  const starts = [...CITY_REGION.entries()].filter(([k]) => k.startsWith(key));
  return starts.length === 1 ? starts[0]![1] : undefined;
}
