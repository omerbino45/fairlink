/** Fixed lists the whole app shares: regions, categories and days. */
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

export const DAYS = [
  { id: 'sun', label: 'ראשון', short: "א'" },
  { id: 'mon', label: 'שני', short: "ב'" },
  { id: 'tue', label: 'שלישי', short: "ג'" },
  { id: 'wed', label: 'רביעי', short: "ד'" },
  { id: 'thu', label: 'חמישי', short: "ה'" },
  { id: 'fri', label: 'שישי', short: "ו'" },
  { id: 'sat', label: 'שבת', short: "ש'" },
] as const;
export type DayKey = (typeof DAYS)[number]['id'];

export function dayLabel(id: DayKey): string {
  return DAYS.find((d) => d.id === id)?.label ?? '';
}

export function isDayKey(value: string): value is DayKey {
  return DAYS.some((d) => d.id === value);
}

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
