import { samplePhotos } from '../lib/photos';
import type { Vendor } from '../types';

type SampleSeed = Omit<Vendor, 'photos' | 'isNew' | 'phone'> & { photoCount: number };

const SEEDS: readonly SampleSeed[] = [
  {
    id: 1, photoCount: 5, name: 'נועה לוי – תכשיטי כסף וזהב', category: 'תכשיטים', city: 'תל אביב', region: 'תל אביב והמרכז',
    rating: 4.9, reviews: 28, emoji: ['💍', '✨'], tint: 'rose', price: 'mid', power: 'no', table: "שולחן 1.8 מ' + מגשי קטיפה",
    desc: 'הקמת דוכן תכשיטים בעבודת יד בשדרות רוטשילד – תצוגה מסודרת, תאורה טבעית וקהל מתעניין.',
  },
  {
    id: 2, photoCount: 4, name: 'רועי כהן – פטיסרי וקינוחי בוטיק', category: 'אוכל וקינוחים', city: 'ראשון לציון', region: 'תל אביב והמרכז',
    rating: 4.8, reviews: 34, emoji: ['🥐', '🍰'], tint: 'amber', price: 'low', power: 'yes', table: "שולחן 2.4 מ' + מקרר תצוגה נייד",
    desc: 'סידור טארטים, פחזניות ומקרונים טריים בבוקר היריד, כולל עמדת טעימות ואריזות ממותגות.',
  },
  {
    id: 3, photoCount: 5, name: "שירה – וינטג' ופריטי אופנה נבחרים", category: "אופנה וינטג'", city: 'גבעתיים', region: 'תל אביב והמרכז',
    rating: 4.9, reviews: 19, emoji: ['👗', '🕶️'], tint: 'teal', price: 'mid', power: 'no', table: '2 סטנדים לבגדים + שולחן אקססוריז',
    desc: "סטנדים מסודרים של פריטי וינטג' נבחרים – ז'קטים, שמלות ותיקים שמורים במצב מעולה.",
  },
  {
    id: 4, photoCount: 5, name: 'מיכל – קרמיקה וכלי בית בעבודת אובניים', category: 'אמנות וקרמיקה', city: 'כפר סבא', region: 'השרון',
    rating: 5.0, reviews: 22, emoji: ['🏺', '🌿'], tint: 'mint', price: 'mid', power: 'no', table: "שולחן 2 מ' מרופד + מדפי עץ מדורגים",
    desc: 'פריסת קערות, ספלים ואגרטלי קרמיקה בגווני אדמה ותכלת – דוכן נקי, מואר ומזמין.',
  },
  {
    id: 5, photoCount: 3, name: "עידן – פוקאצ'ות טאבון וממרחים ביתיים", category: 'אוכל וקינוחים', city: 'חולון', region: 'תל אביב והמרכז',
    rating: 4.7, reviews: 16, emoji: ['🫓', '🫒'], tint: 'yellow', price: 'low', power: 'yes', table: "שולחן 2 מ' + פלטת חימום",
    desc: "הגשת פוקאצ'ות חמות עם שמן זית, עגבניות צלויות וממרחים טריים היישר למבקרים.",
  },
  {
    id: 6, photoCount: 4, name: 'גל – אמנות מקורית, הדפסים ומוצרי נייר', category: 'אמנות וקרמיקה', city: 'הרצליה', region: 'השרון',
    rating: 4.8, reviews: 14, emoji: ['🎨', '🖼️'], tint: 'violet', price: 'low', power: 'no', table: "שולחן 1.5 מ' + מעמד גלויות והדפסים",
    desc: 'הצגת סדרת איורים מקומיים, פוסטרים ממוסגרים ומחברות מאוירות ביריד סופ"ש בשרון.',
  },
  {
    id: 7, photoCount: 3, name: 'סטודיו תכשיטי כרמל – זהב 14K ואבני חן', category: 'תכשיטים', city: 'חיפה', region: 'חיפה והצפון',
    rating: 4.9, reviews: 12, emoji: ['💎', '✨'], tint: 'sky', price: 'high', power: 'no', table: "שולחן 1.6 מ' + ויטרינת תצוגה נעולה",
    desc: 'תצוגת טבעות ושרשראות בעבודת צורפות מוקפדת ביריד אמנים בחיפה.',
  },
  {
    id: 8, photoCount: 4, name: 'רחל – סריגה עילית וטקסטיל לבית', category: "אופנה וינטג'", city: 'ירושלים', region: 'ירושלים והסביבה',
    rating: 4.8, reviews: 11, emoji: ['🧶', '🧣'], tint: 'peach', price: 'high', power: 'no', table: "שולחן 2 מ' + מתלה כרבוליות וצעיפים",
    desc: 'סריגים חמים מצמר טבעי וכריות רקומות – מושלם לירידי חורף וסופ"ש בירושלים.',
  },
];

/** Example stalls the app opens with. Their photos are illustrations, not real pictures. */
export const SAMPLE_VENDORS: readonly Vendor[] = SEEDS.map(({ photoCount, ...seed }) => ({
  ...seed,
  phone: '',
  isNew: false,
  photos: samplePhotos({ tint: seed.tint, emoji: seed.emoji, count: photoCount }),
}));
