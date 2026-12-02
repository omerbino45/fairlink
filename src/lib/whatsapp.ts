import type { FairEvent, Vendor } from '../types';

/** Keeps digits only, so "+972-50-123 4567" becomes "972501234567". */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/**
 * Builds a wa.me link with a ready-made invitation.
 * Without a phone number WhatsApp lets the user pick the chat.
 */
export function whatsappLink(vendor: Pick<Vendor, 'name' | 'phone'>, event: Pick<FairEvent, 'title' | 'when'>): string {
  const text = `היי, ראיתי את הדוכן "${vendor.name}" ב-FairLink ואשמח להזמין אותך ל"${event.title}" (${event.when}).`;
  return `https://wa.me/${normalizePhone(vendor.phone)}?text=${encodeURIComponent(text)}`;
}
