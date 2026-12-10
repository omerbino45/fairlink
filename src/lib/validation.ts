import type { BusinessDraft, FairDraft } from '../types';

/** Names of the required stall profile fields that are still empty, in form order. */
export function missingBusinessFields(d: BusinessDraft): string[] {
  const missing: string[] = [];
  if (!d.name.trim()) missing.push('שם העסק');
  if (!d.description.trim()) missing.push('תיאור הדוכן');
  if (!(d.stallWidth > 0) || !(d.stallDepth > 0)) missing.push('גודל הדוכן');
  if (d.photoCount === 0) missing.push('לפחות תמונה אחת');
  return missing;
}

/** Names of the required fair fields that are still empty. */
export function missingFairFields(d: FairDraft): string[] {
  const missing: string[] = [];
  if (!d.title.trim()) missing.push('שם היריד');
  if (!d.address.trim()) missing.push('כתובת');
  if (!d.date) missing.push('תאריך');
  if (!d.startTime) missing.push('שעת פתיחה');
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
