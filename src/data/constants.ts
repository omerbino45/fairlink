/** Fixed lists the whole app shares. */
import { CITIES_BY_REGION } from './cities';

export const REGIONS = ['תל אביב והמרכז', 'השרון', 'ירושלים והסביבה', 'חיפה והצפון', 'הדרום', 'יהודה ושומרון'] as const;
export type Region = (typeof REGIONS)[number];

/** Every category and its picture in public/art/categories, in the order they are shown. The names are also what is saved. */
const CATEGORY_ART = {
  'ביגוד והנעלה': 'fashion',
  'תכשיטים': 'jewelry',
  'תיקים ואקססוריז': 'accessories',
  'תינוקות וילדים': 'kids',
  'קרמיקה וכלי אוכל': 'tableware',
  'טקסטיל ועיצוב לבית': 'decor',
  'אמנות והדפסים': 'art',
  'עבודות יד': 'crafts',
  'טיפוח וקוסמטיקה': 'beauty',
  'נרות וריחות': 'scents',
  'קונדיטוריה ומאפים': 'bakery',
  'אוכל': 'food',
  'מעדנים ומזווה': 'pantry',
  'משקאות': 'soft-drinks',
  'יין ואלכוהול': 'alcohol',
  'פירות וירקות': 'produce',
  'צמחים ופרחים': 'plants',
  'ספרים ומוזיקה': 'books-music',
  "וינטג' ויד שנייה": 'vintage-secondhand',
  'ספורט ופנאי': 'leisure',
  'יודאיקה וחגים': 'judaica-holidays',
  'חיות מחמד': 'pets',
  'סדנאות והפעלות': 'workshops',
} as const;
export type Category = keyof typeof CATEGORY_ART;
export const CATEGORIES = Object.keys(CATEGORY_ART) as Category[];
export const categoryArt = (category: Category): string => `/art/categories/${CATEGORY_ART[category]}.webp`;

/** Most categories a stall can pick from the list (plus an optional free "other"). The database checks it too. */
export const MAX_CATEGORIES = 6;

/** The most visitors a fair can expect. The database checks it too. */
export const MAX_VISITORS = 1_000_000;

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
  return Object.hasOwn(CATEGORY_ART, value);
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
