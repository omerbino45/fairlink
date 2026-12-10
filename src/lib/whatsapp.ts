/** Keeps digits only, so "+972-50-123 4567" becomes "972501234567". A leading 0 becomes the Israeli 972 prefix. */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('0') ? `972${digits.slice(1)}` : digits;
}

/** A wa.me link with a ready-made message. Without a number WhatsApp lets the user pick the chat. */
export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}`;
}
