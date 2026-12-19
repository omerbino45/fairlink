/** The wording of system messages. The database stores what happened; each side reads it from its own point of view. */
import { dayText, hoursText } from '../lib/dates';
import { iso, shekels } from '../lib/text';
import { stallText } from './sizes';
import type { Change, InboxRow, Message, Role } from './types';

const pair = (v: unknown): [string | null, string | null] => (Array.isArray(v) ? [v[0] ?? null, v[1] ?? null] : [null, null]);

export function changeText(c: Change): { title: string; now: string; before: string } {
  const read = (v: unknown): string => {
    if (c.field === 'date') return dayText(...pair(v));
    if (c.field === 'hours') return hoursText(...pair(v)) || 'בלי שעות';
    if (c.field === 'price') return shekels(Number(v));
    return String(v ?? '');
  };
  const title = { date: 'התאריך השתנה', hours: 'השעות השתנו', place: 'המקום השתנה', price: 'המחיר השתנה' }[c.field];
  return { title, now: read(c.to), before: read(c.from) };
}
/** "השעות השתנו ל-10:00–16:00", "התאריך השתנה ליום שישי 8.1", "המקום השתנה: הנמל, חיפה" */
export function changeLine(c: Change): string {
  const { title, now } = changeText(c);
  if (c.field === 'date' && pair(c.to)[0]) return `${title} ל${now}`;
  return /^[\u2060-\u2069]*\d/.test(now) && c.field !== 'place' ? `${title} ל-${now}` : `${title}: ${iso(now)}`;
}

export function eventText(m: Pick<Message, 'side' | 'kind' | 'data'>, reader: Role): string {
  const mine = m.side === reader;
  const price = m.data.price ? shekels(m.data.price) : '';
  const reason = m.data.reason ? `: ${iso(m.data.reason)}` : '';
  const other = m.side === 'stall' ? 'הדוכן' : 'המפיק';
  switch (m.kind) {
    case 'requested':
      return `${mine ? 'שלחת בקשה' : 'בקשה להצטרף'}${m.data.type ? ` ל${stallText(m.data.type)}` : ''}${m.data.price ? ` ב-${price}` : ''}`;
    case 'invited':
      return mine ? 'שלחת הזמנה ליריד' : 'הוזמנת ליריד';
    case 'approved':
      if (m.data.auto) return mine ? 'הדוכן קיבל את ההזמנה ואושר' : 'אושרת ליריד';
      return mine ? 'אישרת את הבקשה' : 'אושרת ליריד';
    case 'declined':
      if (m.side === 'stall') return mine ? 'סימנת שזה לא מתאים לך' : 'הדוכן ענה שזה לא מתאים לו';
      return mine ? 'דחית את הבקשה' : 'המפיק דחה את הבקשה';
    case 'cancelled':
      return mine ? `ביטלת${reason}` : `${other} ביטל${reason}`;
    case 'paid_reported':
      return `${mine ? 'דיווחת ששילמת' : 'הדוכן דיווח ששילם'}${price && ` ${price}`}`;
    case 'paid':
      return mine ? 'אישרת את התשלום' : 'המפיק אישר את התשלום';
    case 'unpaid':
      return mine ? 'סימנת שהתשלום עוד לא התקבל' : 'המפיק סימן שהתשלום עוד לא התקבל';
    case 'fair_changed':
      return (m.data.changes ?? []).map(changeLine).join('\n') || 'פרטי היריד השתנו';
    case 'fair_cancelled':
      return 'היריד בוטל';
    case 'stall_left': {
      const paid = { paid: `סומן שהוא שילם ${price}.`, reported: `הוא דיווח ששילם ${price}.`, unpaid: '' }[m.data.payment ?? 'unpaid'];
      return ['הדוכן מחק את החשבון, וההשתתפות שלו בוטלה.', m.data.spot && `מקום ${iso(m.data.spot)} במפה התפנה.`, paid].filter(Boolean).join(' ');
    }
    case 'fair_gone':
      return 'היריד בוטל, והמפיק מחק את החשבון.';
    default:
      return '';
  }
}

/** One line for the list of conversations. */
export const previewText = (m: InboxRow, reader: Role): string =>
  m.kind === 'text' ? `${m.side === reader ? 'ממך: ' : ''}${m.body}` : eventText(m, reader);
