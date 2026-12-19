/** Small text helpers. Numbers and Latin words inside Hebrew get invisible direction marks, so nothing flips order. */

/** Keeps a run left-to-right: hour ranges, sizes, phones, @names. */
export const ltr = (text: string): string => (text ? `\u2066${text.replace(/–/g, '\u2060–\u2060')}\u2069` : ''); // \u2060: "10:00–16:00" is never split between two lines
/**
 * Isolates a piece of text from the text around it. Anything with Hebrew, or built from isolated pieces, reads
 * right-to-left even when it starts with a Latin letter ("M, 2×2.5 מ'"); the rest follows its own first letter.
 */
export const iso = (text: string): string => (text ? `${/[\u0590-\u05ff\u2066-\u2069]/.test(text) ? '\u2067' : '\u2068'}${text}\u2069` : '');
/** Joins the parts that exist: "שישי 8.1, 10:00–16:00, חיפה" */
export const listed = (...parts: (string | null | undefined | false)[]): string =>
  parts.filter((p): p is string => !!p).map(iso).join(', ');

export const shekels = (amount: number): string => (amount === 0 ? 'חינם' : `${ltr(amount.toLocaleString('en-US'))} ₪`);

const metres = (cm: number) => String(Number((cm / 100).toFixed(2)));
/** "2×2.5 מ'", or "רוחב 2 מ'" when only one of them is known */
export const sizeText = (width: number | null, depth: number | null): string =>
  width && depth ? `${ltr(`${metres(width)}×${metres(depth)}`)} מ'` : width ? `רוחב ${metres(width)} מ'` : depth ? `עומק ${metres(depth)} מ'` : '';

/** "3 ירידים", "יריד אחד" */
export const count = (n: number, one: string, many: string): string => (n === 1 ? one : `${n} ${many}`);

export const initial = (name: string): string => [...name.trim()][0] ?? '?';
export const handle = (instagram: string): string => instagram.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
export const instagramUrl = (name: string): string => `https://www.instagram.com/${encodeURIComponent(handle(name))}/`;

/** Removes the direction marks, for text that leaves the app (WhatsApp, clipboard). */
export const plain = (text: string): string => text.replace(/[\u2060\u2066-\u2069]/g, '');
