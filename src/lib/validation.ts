import type { BusinessDraft, FairDraft } from '../types';

/** Names of the required stall profile fields that are still empty or wrong, in form order. */
export function missingBusinessFields(d: BusinessDraft): string[] {
  const missing: string[] = [];
  if (!d.name.trim()) missing.push('שם העסק');
  if (d.categories.length === 0 && !d.categoryOther.trim()) missing.push('קטגוריה');
  if (!d.description.trim()) missing.push('תיאור הדוכן');
  if (!(d.priceMin >= 0) || !(d.priceMax >= 0) || Number.isNaN(d.priceMin) || Number.isNaN(d.priceMax)) missing.push('טווח מחירים');
  else if (d.priceMax < d.priceMin) missing.push('מחיר מקסימום לא קטן מהמינימום');
  if (!(d.widthCm >= 20) || !(d.depthCm >= 20)) missing.push('גודל הדוכן');
  if (d.photoCount === 0) missing.push('לפחות תמונה אחת');
  return missing;
}

/** Names of the required fair fields that are still empty or wrong. */
export function missingFairFields(d: FairDraft): string[] {
  const missing: string[] = [];
  if (!d.title.trim()) missing.push('שם היריד');
  if (!d.address.trim()) missing.push('כתובת');
  if (!d.startDate) missing.push('תאריך');
  if (!d.startTime) missing.push('שעת פתיחה');
  if (d.endDate && d.startDate && d.endDate < d.startDate) missing.push('תאריך סיום אחרי ההתחלה');
  if (d.endTime && d.startTime && d.endTime <= d.startTime) missing.push('שעת סיום אחרי הפתיחה');
  return missing;
}

/** Accepts an http(s) link or nothing. */
export function isValidLink(value: string): boolean {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** "2 מ'" / "1.5 מ'" / "80 ס״מ" */
export function formatCm(cm: number): string {
  return cm >= 100 ? `${Number((cm / 100).toFixed(2))} מ'` : `${cm} ס״מ`;
}
