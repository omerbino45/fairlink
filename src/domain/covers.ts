/**
 * A fair's picture. `fairs.cover` holds the address of a photo the producer uploaded, or "art:<place>" for one of ours.
 * Ours come in a day and a night version, chosen when the picture is shown, so a new hour changes the picture by itself.
 */
import { dayOrNight } from '../lib/daynight';
import type { Fair } from './types';

export const PLACES = {
  home: 'בית', backyard: 'חצר בית', bar: 'בר', roofbar: 'גג של בר', warehouse: 'מחסן', popup: 'פופ-אפ', plaza: 'מרכז העיר', gallery: 'גלריה',
  square: 'כיכר', boulevard: 'שדרה', alley: 'עיר עתיקה', port: 'נמל', beach: 'חוף', park: 'פארק', village: 'מושב', rooftop: 'גג', yard: 'רחבה',
  hall: 'האנגר', mall: 'קניון',
} as const;
export type Place = keyof typeof PLACES;
/** Shown until the producer chooses. */
const ANY: Place = 'square';

export const coverOf = (place: Place): string => `art:${place}`;

/** The place in one of our pictures; null when the producer uploaded a photo. */
export function placeOf(cover: string): Place | null {
  if (cover && !cover.startsWith('art:')) return null;
  const place = cover.slice(4);
  return place in PLACES ? (place as Place) : ANY;
}

export function coverUrl(fair: Pick<Fair, 'cover' | 'startDate'> & { startTime?: string | null }): string {
  const place = placeOf(fair.cover);
  return place ? `/art/covers/${place}-${dayOrNight(fair.startDate, fair.startTime)}.webp` : fair.cover;
}
