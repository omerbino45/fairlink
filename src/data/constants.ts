/** Fixed lists the whole app shares: regions, categories, price ranges, power needs and colors. */

export const REGIONS = ['תל אביב והמרכז', 'השרון', 'ירושלים והסביבה', 'חיפה והצפון', 'הדרום'] as const;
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

export const DAYS = [
  { id: 'fri', label: 'שישי' },
  { id: 'sat', label: 'שבת' },
  { id: 'weekday', label: 'אמצע שבוע' },
] as const;
export type DayKey = (typeof DAYS)[number]['id'];

export function dayLabel(id: DayKey): string {
  return DAYS.find((d) => d.id === id)?.label ?? '';
}

export function isDayKey(value: string): value is DayKey {
  return DAYS.some((d) => d.id === value);
}

/** Most photos a single stall can show. */
export const MAX_PHOTOS = 5;

/** Longest side, in pixels, that uploaded photos are scaled down to. */
export const PHOTO_MAX_SIDE = 1200;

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
