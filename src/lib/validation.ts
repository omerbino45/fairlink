import { CATEGORY_EMOJI, CATEGORY_TINT, MAX_PHOTOS } from '../data/constants';
import type { FairDraft, Vendor, VendorDraft } from '../types';
import { normalizePhone } from './whatsapp';

/** Names of the required vendor fields that are still empty, in form order. */
export function missingVendorFields(draft: VendorDraft): string[] {
  const missing: string[] = [];
  if (!draft.name.trim()) missing.push('שם העסק');
  if (!draft.table.trim()) missing.push('מפרט שולחן');
  if (!draft.desc.trim()) missing.push('תיאור הדוכן');
  if (draft.photos.length === 0) missing.push('לפחות תמונה אחת');
  return missing;
}

/** Names of the required fair fields that are still empty. */
export function missingFairFields(draft: FairDraft): string[] {
  const missing: string[] = [];
  if (!draft.title.trim()) missing.push('שם היריד');
  if (!draft.when.trim()) missing.push('תאריך ושעות');
  return missing;
}

/** Turns a completed sign-up form into a new stall. */
export function vendorFromDraft(draft: VendorDraft, id: number): Vendor {
  return {
    id,
    name: draft.name.trim(),
    category: draft.category,
    city: draft.city.trim() || draft.region.split(' ')[0] || draft.region,
    region: draft.region,
    rating: null,
    reviews: 0,
    emoji: CATEGORY_EMOJI[draft.category],
    tint: CATEGORY_TINT[draft.category],
    price: draft.price,
    power: draft.power,
    table: draft.table.trim(),
    desc: draft.desc.trim(),
    phone: normalizePhone(draft.phone),
    photos: draft.photos.slice(0, MAX_PHOTOS),
    isNew: true,
  };
}
