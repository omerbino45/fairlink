-- Sample data: 16 stalls and 6 upcoming fairs. Re-running replaces the previous sample rows.
-- Written for the original columns: run it before migration-002-flexible-fields.sql, then seed-002-samples.sql.
-- Sample rows have no owner, so nobody can edit them from the app. Photos are the site's own files under /photos
-- (licensed stand-ins, credits in public/photos/CREDITS.md); move them to Storage later.

delete from public.fairs where is_sample;
delete from public.businesses where is_sample;

insert into public.businesses
  (owner_id, is_sample, name, category, region, city, description, price_range, needs_power, has_fitting_room,
   stall_width_m, stall_depth_m, table_notes, available_days, photos)
values
  (null, true, 'נועה לוי – תכשיטי כסף וזהב', 'תכשיטים', 'תל אביב והמרכז', 'תל אביב',
   'תכשיטים בעבודת יד מכסף וזהב, תצוגה מסודרת על מגשי קטיפה ותאורה טבעית.', 'mid', false, false,
   1.8, 0.8, 'שולחן + מגשי קטיפה', '{fri,sat}', '{/photos/v1-1.jpg,/photos/v1-2.jpg,/photos/v1-3.jpg}'),
  (null, true, 'רועי כהן – פטיסרי וקינוחי בוטיק', 'אוכל וקינוחים', 'תל אביב והמרכז', 'ראשון לציון',
   'טארטים, פחזניות ומקרונים טריים מהבוקר, עם עמדת טעימות ואריזות ממותגות.', 'low', true, false,
   2.4, 1.0, 'מקרר תצוגה נייד', '{fri}', '{/photos/v2-1.jpg,/photos/v2-2.jpg,/photos/v2-3.jpg}'),
  (null, true, 'שירה – וינטג'' ופריטי אופנה נבחרים', 'אופנה וינטג''', 'תל אביב והמרכז', 'גבעתיים',
   'ז''קטים, שמלות ותיקים שמורים במצב מעולה על שני סטנדים מסודרים.', 'mid', false, true,
   3.0, 2.0, '2 סטנדים לבגדים + שולחן אקססוריז', '{sat,weekday}', '{/photos/v3-1.jpg,/photos/v3-2.jpg,/photos/v3-3.jpg}'),
  (null, true, 'מיכל – קרמיקה בעבודת אובניים', 'אמנות וקרמיקה', 'השרון', 'כפר סבא',
   'קערות, ספלים ואגרטלים בגווני אדמה ותכלת, על מדפי עץ מדורגים.', 'mid', false, false,
   2.0, 1.0, 'שולחן מרופד + מדפי עץ', '{fri,sat}', '{/photos/v4-1.jpg,/photos/v4-2.jpg,/photos/v4-3.jpg}'),
  (null, true, 'עידן – פוקאצ''ות טאבון וממרחים', 'אוכל וקינוחים', 'תל אביב והמרכז', 'חולון',
   'פוקאצ''ות חמות עם שמן זית, עגבניות צלויות וממרחים טריים.', 'low', true, false,
   2.0, 1.0, 'פלטת חימום', '{sat}', '{/photos/v5-1.jpg,/photos/v5-2.jpg,/photos/v5-3.jpg}'),
  (null, true, 'גל – הדפסים, גלויות ומוצרי נייר', 'אמנות וקרמיקה', 'השרון', 'הרצליה',
   'איורים מקוריים, פוסטרים ממוסגרים ומחברות מאוירות.', 'low', false, false,
   1.5, 0.8, 'מעמד גלויות והדפסים', '{fri,weekday}', '{/photos/v6-1.jpg,/photos/v6-2.jpg,/photos/v6-3.jpg}'),
  (null, true, 'סטודיו כרמל – זהב 14K ואבני חן', 'תכשיטים', 'חיפה והצפון', 'חיפה',
   'טבעות ושרשראות בעבודת צורפות מוקפדת, בוויטרינה נעולה.', 'high', false, false,
   1.6, 0.8, 'ויטרינת תצוגה נעולה', '{fri}', '{/photos/v7-1.jpg,/photos/v7-2.jpg,/photos/v7-3.jpg}'),
  (null, true, 'רחל – סריגה וטקסטיל לבית', 'אופנה וינטג''', 'ירושלים והסביבה', 'ירושלים',
   'סריגים חמים מצמר טבעי, צעיפים וכריות רקומות.', 'high', false, false,
   2.0, 1.0, 'מתלה צעיפים', '{weekday,fri}', '{/photos/v8-1.jpg,/photos/v8-2.jpg,/photos/v8-3.jpg}'),
  (null, true, 'יעל – וינטג'' משנות ה-80 וה-90', 'אופנה וינטג''', 'תל אביב והמרכז', 'תל אביב',
   'מעילים, ג''ינסים וחולצות מותג משומשות, ממוינות לפי מידה.', 'mid', false, true,
   3.0, 2.0, 'מתלה + מראה + תא מדידה', '{sat}', '{/photos/v9-1.jpg,/photos/v9-2.jpg,/photos/v9-3.jpg}'),
  (null, true, 'בוהו בידס – תכשיטי חרוזים', 'תכשיטים', 'הדרום', 'באר שבע',
   'צמידים ושרשראות חרוזים צבעוניים, גם בהזמנה אישית במקום.', 'low', false, false,
   1.2, 0.8, 'שולחן קטן + מעמד צמידים', '{fri,sat,weekday}', '{/photos/v10-1.jpg,/photos/v10-2.jpg,/photos/v10-3.jpg}'),
  (null, true, 'אור – נרות יוצקים וסבונים טבעיים', 'נרות וטיפוח', 'השרון', 'רעננה',
   'נרות סויה בריחות עדינים וסבונים משמן זית, באריזות מתנה.', 'mid', false, false,
   1.5, 0.8, 'שולחן + מדף קטן', '{fri}', '{/photos/v11-1.jpg,/photos/v11-2.jpg,/photos/v11-3.jpg}'),
  (null, true, 'עור ועוד – תיקים וארנקים', 'עור ואקססוריז', 'חיפה והצפון', 'קריית טבעון',
   'תיקים, ארנקים וחגורות מעור, תפורים ביד בסטודיו.', 'high', false, false,
   2.0, 1.0, 'שולחן + מתלה תיקים', '{sat}', '{/photos/v12-1.jpg,/photos/v12-2.jpg,/photos/v12-3.jpg}'),
  (null, true, 'תקליט – ויניל וספרים משומשים', 'ספרים ותקליטים', 'ירושלים והסביבה', 'ירושלים',
   'ארגזי תקליטים מכל הז''אנרים וספרים יד שנייה, עם פטיפון להאזנה.', 'low', true, false,
   2.0, 1.0, 'ארגזים + פטיפון', '{fri,weekday}', '{/photos/v13-1.jpg,/photos/v13-2.jpg,/photos/v13-3.jpg}'),
  (null, true, 'ירוק בבית – סוקולנטים ועציצים', 'צמחים ובית', 'תל אביב והמרכז', 'רמת גן',
   'סוקולנטים, קקטוסים ועציצים קטנים בכלי קרמיקה.', 'low', false, false,
   2.0, 1.0, 'מדפים מדורגים', '{fri,sat}', '{/photos/v14-1.jpg,/photos/v14-2.jpg,/photos/v14-3.jpg}'),
  (null, true, 'מטעי הגליל – דבש, שמן זית וריבות', 'מוצרי מזווה', 'חיפה והצפון', 'עכו',
   'דבש פרחי בר, שמן זית כתית ראשון וריבות ביתיות, עם טעימות.', 'mid', false, false,
   2.0, 1.0, 'שולחן טעימות', '{fri}', '{/photos/v15-1.jpg,/photos/v15-2.jpg,/photos/v15-3.jpg}'),
  (null, true, 'עץ וחוט – צעצועי עץ וסריגה', 'אמנות וקרמיקה', 'השרון', 'נתניה',
   'צעצועי עץ בעבודת יד ובובות סרוגות לילדים ולבית.', 'mid', false, false,
   1.8, 0.8, 'שולחן + סלסלות', '{sat,weekday}', '{/photos/v16-1.jpg,/photos/v16-2.jpg,/photos/v16-3.jpg}');

-- Fair times are written in Israel time.
insert into public.fairs
  (organizer_id, is_sample, title, region, city, address, starts_at, ends_at, categories, stall_count, stall_price, description, cover_photo)
values
  (null, true, 'יריד עיצוב וקינוחים', 'תל אביב והמרכז', 'תל אביב', 'שדרות רוטשילד, לב העיר',
   (current_date + 2 + time '10:00') at time zone 'Asia/Jerusalem', (current_date + 2 + time '16:00') at time zone 'Asia/Jerusalem',
   '{תכשיטים,אוכל וקינוחים}', 20, 150, 'יריד שישי בצל העצים, קהל רחב של משפחות ותיירים.', '/photos/hero-1.jpg'),
  (null, true, 'שוק וינטג'' בנמל', 'תל אביב והמרכז', 'תל אביב', 'נמל תל אביב, צפון העיר',
   (current_date + 3 + time '11:00') at time zone 'Asia/Jerusalem', (current_date + 3 + time '18:00') at time zone 'Asia/Jerusalem',
   '{אופנה וינטג'',ספרים ותקליטים,עור ואקססוריז}', 30, 200, 'שוק שבת על הטיילת. יש תאי מדידה משותפים.', '/photos/v9-1.jpg'),
  (null, true, 'פופ-אפ יוצרים בכפר סבא', 'השרון', 'כפר סבא', 'רחוב ויצמן, מרכז העיר',
   (current_date + 6 + time '17:00') at time zone 'Asia/Jerusalem', (current_date + 6 + time '22:00') at time zone 'Asia/Jerusalem',
   '{אמנות וקרמיקה,נרות וטיפוח,צמחים ובית}', 8, 0, 'פופ-אפ ערב קטן של עסקים מקומיים.', '/photos/v4-2.jpg'),
  (null, true, 'יריד חנוכה בגן', 'ירושלים והסביבה', 'ירושלים', 'מתחם התחנה הראשונה',
   (current_date + 9 + time '10:00') at time zone 'Asia/Jerusalem', (current_date + 9 + time '20:00') at time zone 'Asia/Jerusalem',
   '{אוכל וקינוחים,מוצרי מזווה,תכשיטים,אופנה וינטג''}', 40, 250, 'יריד חג גדול עם הופעות וקהל של אלפים.', '/photos/hero-2.jpg'),
  (null, true, 'שוק אמנים על הכרמל', 'חיפה והצפון', 'חיפה', 'שדרות בן גוריון, המושבה הגרמנית',
   (current_date + 10 + time '10:00') at time zone 'Asia/Jerusalem', (current_date + 10 + time '16:00') at time zone 'Asia/Jerusalem',
   '{אמנות וקרמיקה,תכשיטים,עור ואקססוריז}', 25, 120, 'שוק אמנים חודשי בלב המושבה.', '/photos/v6-1.jpg'),
  (null, true, 'בזאר אמצע שבוע בבאר שבע', 'הדרום', 'באר שבע', 'העיר העתיקה',
   (current_date + 4 + time '18:00') at time zone 'Asia/Jerusalem', (current_date + 4 + time '22:00') at time zone 'Asia/Jerusalem',
   '{תכשיטים,צמחים ובית,מוצרי מזווה}', 15, 80, 'בזאר ערב ביום שלישי, מתאים למי שתפוס בסופ"ש.', '/photos/v10-1.jpg');

-- A few approved and pending stalls in each fair, so the public counts look alive.
insert into public.participations (fair_id, business_id, initiated_by, status, payment)
select f.id, b.id, 'business', s.status::participation_status, s.payment::payment_status
from (values
  ('יריד עיצוב וקינוחים', 'נועה לוי – תכשיטי כסף וזהב', 'approved', 'paid'),
  ('יריד עיצוב וקינוחים', 'רועי כהן – פטיסרי וקינוחי בוטיק', 'approved', 'unpaid'),
  ('יריד עיצוב וקינוחים', 'עידן – פוקאצ''ות טאבון וממרחים', 'pending', 'unpaid'),
  ('שוק וינטג'' בנמל', 'שירה – וינטג'' ופריטי אופנה נבחרים', 'approved', 'paid'),
  ('שוק וינטג'' בנמל', 'יעל – וינטג'' משנות ה-80 וה-90', 'approved', 'paid'),
  ('שוק וינטג'' בנמל', 'תקליט – ויניל וספרים משומשים', 'pending', 'unpaid'),
  ('פופ-אפ יוצרים בכפר סבא', 'מיכל – קרמיקה בעבודת אובניים', 'approved', 'paid'),
  ('פופ-אפ יוצרים בכפר סבא', 'אור – נרות יוצקים וסבונים טבעיים', 'approved', 'unpaid'),
  ('יריד חנוכה בגן', 'רחל – סריגה וטקסטיל לבית', 'approved', 'paid'),
  ('שוק אמנים על הכרמל', 'סטודיו כרמל – זהב 14K ואבני חן', 'approved', 'paid'),
  ('שוק אמנים על הכרמל', 'עור ועוד – תיקים וארנקים', 'pending', 'unpaid'),
  ('בזאר אמצע שבוע בבאר שבע', 'בוהו בידס – תכשיטי חרוזים', 'approved', 'unpaid')
) as s(fair, business, status, payment)
join public.fairs f on f.title = s.fair and f.is_sample
join public.businesses b on b.name = s.business and b.is_sample;

select (select count(*) from public.businesses where is_sample) as stalls,
       (select count(*) from public.fairs where is_sample) as fairs,
       (select count(*) from public.participations) as participations;
