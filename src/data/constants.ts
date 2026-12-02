/** Fixed lists the whole app shares: regions, categories, price ranges, power needs and colors. */

export const REGIONS = ['תל אביב והמרכז', 'השרון', 'ירושלים והסביבה', 'חיפה והצפון', 'הדרום'] as const;
export type Region = (typeof REGIONS)[number];

export const CATEGORIES = ['תכשיטים', 'אוכל וקינוחים', 'אמנות וקרמיקה', "אופנה וינטג'"] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRICE_RANGES = [
  { id: 'low', label: 'עד 150 ₪' },
  { id: 'mid', label: '150–400 ₪' },
  { id: 'high', label: '+400 ₪' },
] as const;
export type PriceRangeId = (typeof PRICE_RANGES)[number]['id'];

export const POWER_NEEDS = [
  { id: 'no', label: 'ללא חשמל' },
  { id: 'yes', label: 'דורש חיבור חשמל' },
] as const;
export type PowerNeedId = (typeof POWER_NEEDS)[number]['id'];

/** Most photos a single stall can show. */
export const MAX_PHOTOS = 5;

/** Longest side, in pixels, that uploaded photos are scaled down to. */
export const PHOTO_MAX_SIDE = 1200;

export const TINTS = ['rose', 'amber', 'teal', 'mint', 'yellow', 'clay', 'sky', 'peach'] as const;
export type Tint = (typeof TINTS)[number];

/** Two gradient stops used to draw the example photos of each tint. */
export const TINT_COLORS: Record<Tint, readonly [string, string]> = {
  rose: ['#FFE4E6', '#F9A8D4'],
  amber: ['#FEF3C7', '#FDBA74'],
  teal: ['#CCFBF1', '#5EEAD4'],
  mint: ['#D1FAE5', '#6EE7B7'],
  yellow: ['#FEF9C3', '#FCD34D'],
  clay: ['#F3E8DC', '#D6B49A'],
  sky: ['#E0F2FE', '#93C5D9'],
  peach: ['#FFEDD5', '#FDA4AF'],
};

export const CATEGORY_EMOJI: Record<Category, readonly [string, string]> = {
  'תכשיטים': ['💍', '✨'],
  'אוכל וקינוחים': ['🧁', '🍰'],
  'אמנות וקרמיקה': ['🏺', '🎨'],
  "אופנה וינטג'": ['👗', '🕶️'],
};

export const CATEGORY_TINT: Record<Category, Tint> = {
  'תכשיטים': 'rose',
  'אוכל וקינוחים': 'amber',
  'אמנות וקרמיקה': 'clay',
  "אופנה וינטג'": 'teal',
};

export function priceLabel(id: PriceRangeId): string {
  return PRICE_RANGES.find((p) => p.id === id)?.label ?? '';
}

export function powerLabel(id: PowerNeedId): string {
  return POWER_NEEDS.find((p) => p.id === id)?.label ?? '';
}

export function isRegion(value: string): value is Region {
  return (REGIONS as readonly string[]).includes(value);
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

export function isPriceRangeId(value: string): value is PriceRangeId {
  return PRICE_RANGES.some((p) => p.id === value);
}

export function isPowerNeedId(value: string): value is PowerNeedId {
  return POWER_NEEDS.some((p) => p.id === value);
}
