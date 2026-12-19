-- Sample data for FairLink v2: 3 producers, 16 stalls, 7 upcoming fairs and 2 past ones.
-- Safe to re-run: it replaces the previous sample rows and touches nothing else. Samples have no owner, so nobody can
-- edit them. Dates are counted from today, so the board is never empty after a run. All names are made up.
-- Photos are the site's own files under /photos (licensed stand-ins, credits in public/photos/CREDITS.md).

delete from app.producers where is_sample;  -- takes their fairs, types, maps and participations with them
delete from app.stalls where is_sample;

insert into app.producers (owner_id, is_sample, name, description, instagram) values
  (null, true, 'הפקות גפן', 'מפיקים ירידי יוצרים בחצרות ובמתחמים פתוחים, עם מוזיקה חיה ואוכל.', 'gefen.events.demo'),
  (null, true, 'שוק ועוד', 'שווקי וינטג'' ויד שנייה בסופי שבוע.', 'shuk.veod.demo'),
  (null, true, 'כיכר פתוחה', 'ירידים קהילתיים קטנים עם עסקים מהאזור.', 'kikar.ptuha.demo');

insert into app.stalls
  (owner_id, is_sample, name, categories, category_other, regions, description, price_min, price_max, width_cm, depth_cm, photos, created_at)
select null, true, v.name, v.categories, v.other, v.regions, v.description, v.pmin, v.pmax, v.w, v.d,
  array['/photos/v' || v.n || '-1.jpg', '/photos/v' || v.n || '-2.jpg', '/photos/v' || v.n || '-3.jpg'],
  now() - make_interval(days => 20 - v.n)
from (values
  (1, 'נועה לוי – תכשיטי כסף וזהב', array['תכשיטים'], '', array['תל אביב והמרכז', 'השרון'],
   'תכשיטים בעבודת יד מכסף וזהב, תצוגה מסודרת על מגשי קטיפה ותאורה טבעית.', 90, 450, 180, 80),
  (2, 'רועי כהן – פטיסרי וקינוחי בוטיק', array['קונדיטוריה ומאפים'], '', array['תל אביב והמרכז'],
   'טארטים, פחזניות ומקרונים טריים מהבוקר, עם עמדת טעימות ואריזות ממותגות.', 15, 80, 240, 100),
  (3, 'שירה – וינטג'' ופריטי אופנה נבחרים', array['וינטג'' ויד שנייה', 'ביגוד והנעלה'], '', array['תל אביב והמרכז', 'ירושלים והסביבה'],
   'ז''קטים, שמלות ותיקים שמורים במצב מעולה על שני סטנדים מסודרים.', 60, 300, 300, 200),
  (4, 'מיכל – קרמיקה בעבודת אובניים', array['קרמיקה וכלי אוכל'], '', array['השרון', 'חיפה והצפון'],
   'קערות, ספלים ואגרטלים בגווני אדמה ותכלת, על מדפי עץ מדורגים.', 50, 280, 200, 100),
  (5, 'עידן – פוקאצ''ות טאבון וממרחים', array['אוכל', 'קונדיטוריה ומאפים'], '', array['תל אביב והמרכז', 'הדרום'],
   'פוקאצ''ות חמות עם שמן זית, עגבניות צלויות וממרחים טריים.', 25, 60, 200, 100),
  (6, 'גל – הדפסים, גלויות ומוצרי נייר', array['אמנות והדפסים'], '', array['השרון', 'תל אביב והמרכז'],
   'איורים מקוריים, פוסטרים ממוסגרים ומחברות מאוירות.', 10, 150, 150, 80),
  (7, 'סטודיו כרמל – זהב 14K ואבני חן', array['תכשיטים'], '', array['חיפה והצפון'],
   'טבעות ושרשראות בעבודת צורפות מוקפדת, בוויטרינה נעולה.', 400, 2500, 160, 80),
  (8, 'רחל – סריגה וטקסטיל לבית', array['ביגוד והנעלה', 'טקסטיל ועיצוב לבית'], '', array['ירושלים והסביבה'],
   'סריגים חמים מצמר טבעי, צעיפים וכריות רקומות.', 120, 600, 200, 100),
  (9, 'יעל – וינטג'' משנות ה-80 וה-90', array['וינטג'' ויד שנייה', 'ביגוד והנעלה'], '', array['תל אביב והמרכז'],
   'מעילים, ג''ינסים וחולצות מותג משומשות, ממוינות לפי מידה.', 70, 350, 300, 200),
  (10, 'בוהו בידס – תכשיטי חרוזים', array['תכשיטים'], '', array['הדרום', 'ירושלים והסביבה'],
   'צמידים ושרשראות חרוזים צבעוניים, גם בהזמנה אישית במקום.', 25, 120, 120, 60),
  (11, 'אור – נרות יצוקים וסבונים טבעיים', array['נרות וריחות', 'טיפוח וקוסמטיקה'], '', array['השרון', 'חיפה והצפון'],
   'נרות סויה בריחות עדינים וסבונים משמן זית, באריזות מתנה.', 35, 160, 150, 80),
  (12, 'עור ועוד – תיקים וארנקים', array['תיקים ואקססוריז'], '', array['חיפה והצפון'],
   'תיקים, ארנקים וחגורות מעור, תפורים ביד בסטודיו.', 120, 900, 200, 100),
  (13, 'תקליט – ויניל וספרים משומשים', array['ספרים ומוזיקה', 'וינטג'' ויד שנייה'], '', array['ירושלים והסביבה', 'תל אביב והמרכז'],
   'ארגזי תקליטים מכל הז''אנרים וספרים יד שנייה, עם פטיפון להאזנה.', 20, 180, 200, 100),
  (14, 'ירוק בבית – סוקולנטים ועציצים', array['צמחים ופרחים'], '', array['תל אביב והמרכז', 'השרון'],
   'סוקולנטים, קקטוסים ועציצים קטנים בכלי קרמיקה.', 15, 140, 200, 100),
  (15, 'מטעי הגליל – דבש, שמן זית וריבות', array['מעדנים ומזווה'], '', array['חיפה והצפון', 'השרון'],
   'דבש פרחי בר, שמן זית כתית ראשון וריבות ביתיות, עם טעימות.', 30, 130, 200, 100),
  (16, 'עץ וחוט – צעצועי עץ וסריגה', array['עבודות יד', 'תינוקות וילדים'], 'צעצועים', array['השרון', 'חיפה והצפון'],
   'צעצועי עץ בעבודת יד ובובות סרוגות לילדים ולבית.', 40, 220, 180, 80)
) as v(n, name, categories, other, regions, description, pmin, pmax, w, d);

-- The first date on weekday `dow` (0 = Sunday) at least `days` days from today
create function pg_temp.day(days int, dow int) returns date language sql as $$
  select d + ((dow - extract(dow from d)::int + 7) % 7) from (select app.today() + days as d) x;
$$;

insert into app.fairs
  (producer_id, is_sample, title, region, city, address, start_date, end_date, start_time, end_time, categories, cover, status,
   external_url, blocks, questions, published_at)
select (select id from app.producers where is_sample and name = v.producer), true, v.title, v.region, v.city, v.address,
  pg_temp.day(v.days, v.dow), pg_temp.day(v.days, v.dow) + v.extra, v.t1::time, v.t2::time, v.categories, v.cover, v.status,
  v.url, v.blocks::jsonb, v.questions::jsonb, now() - interval '3 days'
from (values
  ('הפקות גפן', 'יריד החורף בחצר', 'חיפה והצפון', 'חיפה', 'שדרות בן גוריון, המושבה הגרמנית', 12, 5, 0, '10:00', '16:00',
   array[]::text[], 'art:backyard', 'open', '',
   '[{"id":"b1","type":"text","title":"על היריד","text":"יריד יוצרים בחצר מקורה. מוזיקה חיה, אוכל, וקהל של משפחות וצעירים. מחפשים עבודת יד בלבד."},
     {"id":"b2","type":"types"},
     {"id":"b3","type":"provides","items":[{"name":"חשמל","note":"שקע לכל דוכן"},{"name":"תאי מדידה","note":"אחד לכל 2 דוכני אופנה"},{"name":"שירותים","note":""},{"name":"חניה","note":"פריקה מ-7:30"}]},
     {"id":"b4","type":"map"},
     {"id":"b5","type":"logistics","text":"פריקה מ-7:30 בשער האחורי.\nגשם: המתחם מקורה, היריד מתקיים בכל מזג אוויר."},
     {"id":"b6","type":"terms","text":"ביטול עד שבוע לפני: החזר מלא. אחרי זה אין החזר."},
     {"id":"b7","type":"participants"}]',
   '[{"id":"q1","text":"מה תמכרו ביריד?","type":"text","options":[],"required":true,"categories":[]},
     {"id":"q2","text":"צריכים חשמל?","type":"yesno","options":[],"required":true,"categories":[]},
     {"id":"q3","text":"כמה מתלים אתם מביאים?","type":"text","options":[],"required":false,"categories":["ביגוד והנעלה","וינטג'' ויד שנייה"]}]'),
  ('שוק ועוד', 'שוק וינטג'' בנמל', 'תל אביב והמרכז', 'תל אביב - יפו', 'נמל תל אביב, צפון העיר', 18, 6, 0, '11:00', '18:00',
   array['וינטג'' ויד שנייה', 'ביגוד והנעלה', 'ספרים ומוזיקה', 'תיקים ואקססוריז'], 'art:port', 'open', '',
   '[{"id":"b1","type":"text","title":"על היריד","text":"שוק שבת על הטיילת. יד שנייה, וינטג'' ותקליטים."},{"id":"b2","type":"types"},
     {"id":"b3","type":"provides","items":[{"name":"תאי מדידה","note":"משותפים"},{"name":"הצללה","note":""}]},{"id":"b4","type":"participants"}]',
   '[{"id":"q1","text":"יש לכם תא מדידה?","type":"yesno","options":[],"required":true,"categories":["ביגוד והנעלה"]}]'),
  ('הפקות גפן', 'יריד עיצוב וקינוחים', 'תל אביב והמרכז', 'תל אביב - יפו', 'שדרות רוטשילד', 26, 5, 0, '10:00', '16:00',
   array['תכשיטים', 'אמנות והדפסים', 'קונדיטוריה ומאפים', 'אוכל'], 'art:boulevard', 'open', '',
   '[{"id":"b1","type":"text","title":"על היריד","text":"יריד שישי בצל העצים, קהל רחב של משפחות ותיירים."},{"id":"b2","type":"types"}]', '[]'),
  ('כיכר פתוחה', 'בזאר אמצע שבוע בבאר שבע', 'הדרום', 'באר שבע', 'העיר העתיקה', 30, 3, 0, '18:00', '22:00',
   array['תכשיטים', 'צמחים ופרחים', 'מעדנים ומזווה'], 'art:alley', 'open', '',
   '[{"id":"b1","type":"text","title":"על היריד","text":"בזאר ערב באמצע שבוע, מתאים למי שתפוס בסופי שבוע."},{"id":"b2","type":"types"}]', '[]'),
  ('כיכר פתוחה', 'פופ-אפ יוצרים בכפר סבא', 'השרון', 'כפר סבא', 'רחוב ויצמן, מרכז העיר', 40, 4, 0, '17:00', '22:00',
   array['קרמיקה וכלי אוכל', 'נרות וריחות', 'צמחים ופרחים'], 'art:plaza', 'open', '',
   '[{"id":"b1","type":"text","title":"על היריד","text":"פופ-אפ ערב קטן של עסקים מקומיים. ההשתתפות חינם."},{"id":"b2","type":"types"}]', '[]'),
  ('הפקות גפן', 'פסטיבל האביב בירושלים', 'ירושלים והסביבה', 'ירושלים', 'מתחם התחנה הראשונה', 75, 5, 1, '10:00', '20:00',
   array[]::text[], 'art:yard', 'open', '',
   '[{"id":"b1","type":"text","title":"על היריד","text":"יומיים של דוכנים, הופעות וסדנאות."},{"id":"b2","type":"types"},{"id":"b3","type":"logistics","text":"אחסון ציוד בלילה במתחם נעול."}]', '[]'),
  ('שוק ועוד', 'שוק אמנים על הכרמל', 'חיפה והצפון', 'חיפה', 'מרכז הכרמל', 50, 6, 0, '10:00', '16:00',
   array['אמנות והדפסים', 'קרמיקה וכלי אוכל', 'תכשיטים', 'תיקים ואקססוריז'], 'art:square', 'open', 'https://example.com/',
   '[]', '[]'),
  ('הפקות גפן', 'יריד הסתיו בחצר', 'חיפה והצפון', 'חיפה', 'המושבה הגרמנית', -70, 5, 0, '10:00', '16:00',
   array[]::text[], 'art:backyard', 'closed', '', '[{"id":"b2","type":"types"}]', '[]'),
  ('שוק ועוד', 'שוק וינטג'' של סוף הקיץ', 'תל אביב והמרכז', 'תל אביב - יפו', 'נמל תל אביב', -100, 6, 0, '11:00', '18:00',
   array[]::text[], 'art:port', 'closed', '', '[{"id":"b2","type":"types"}]', '[]')
) as v(producer, title, region, city, address, days, dow, extra, t1, t2, categories, cover, status, url, blocks, questions);

update app.fairs f set visitors = v.visitors
from (values ('יריד החורף בחצר', 2000), ('שוק וינטג'' בנמל', 5000), ('יריד עיצוב וקינוחים', 3000), ('פסטיבל האביב בירושלים', 10000)) as v(title, visitors)
where f.is_sample and f.title = v.title;

-- Sizes: the letter is also the name
insert into app.stall_types (fair_id, position, code, name, price, width_cm, depth_cm, sold_out)
select f.id, v.pos, v.code, v.code, v.price, v.w, v.d, v.out
from (values
  ('יריד החורף בחצר', 0, 'XS', 250, 100, 100, false),
  ('יריד החורף בחצר', 1, 'S', 400, 200, 100, false),
  ('יריד החורף בחצר', 2, 'M', 600, 200, 250, false),
  ('יריד החורף בחצר', 3, 'L', 800, 300, 300, true),
  ('שוק וינטג'' בנמל', 0, 'M', 250, 200, 200, false),
  ('שוק וינטג'' בנמל', 1, 'L', 420, 400, 200, false),
  ('יריד עיצוב וקינוחים', 0, 'S', 350, 200, 150, false),
  ('בזאר אמצע שבוע בבאר שבע', 0, 'S', 120, 180, 80, false),
  ('פופ-אפ יוצרים בכפר סבא', 0, 'S', 0, 180, 80, false),
  ('פסטיבל האביב בירושלים', 0, 'S', 500, 200, 100, false),
  ('פסטיבל האביב בירושלים', 1, 'L', 900, 300, 300, false),
  ('יריד הסתיו בחצר', 0, 'M', 400, 200, 200, false),
  ('שוק וינטג'' של סוף הקיץ', 0, 'M', 250, 200, 200, false)
) as v(fair, pos, code, price, w, d, out)
join app.fairs f on f.title = v.fair and f.is_sample;

insert into app.fair_private (fair_id, pay_app, pay_phone, pay_text)
select id, '', '', 'פרטי התשלום לדוגמה בלבד' from app.fairs where is_sample and external_url = '';

-- Who is in each fair, so "מי משתתף" and the stalls' history are not empty
insert into app.participations (fair_id, stall_id, initiated_by, status, type_id, type_label, price, payment)
select f.id, s.id, 'stall', v.status, t.id, trim(concat_ws(' · ', nullif(t.code, ''), t.name)), t.price, v.payment
from (values
  ('יריד החורף בחצר', 'סטודיו כרמל', 'approved', 'paid'), ('יריד החורף בחצר', 'עור ועוד', 'approved', 'unpaid'),
  ('יריד החורף בחצר', 'מטעי הגליל', 'approved', 'paid'), ('יריד החורף בחצר', 'מיכל', 'pending', 'unpaid'),
  ('שוק וינטג'' בנמל', 'שירה', 'approved', 'paid'), ('שוק וינטג'' בנמל', 'תקליט', 'approved', 'unpaid'),
  ('יריד עיצוב וקינוחים', 'נועה לוי', 'approved', 'paid'), ('יריד עיצוב וקינוחים', 'רועי כהן', 'approved', 'unpaid'),
  ('יריד הסתיו בחצר', 'מיכל', 'approved', 'paid'), ('יריד הסתיו בחצר', 'אור', 'approved', 'paid'),
  ('יריד הסתיו בחצר', 'סטודיו כרמל', 'approved', 'paid'), ('יריד הסתיו בחצר', 'גל', 'approved', 'paid'),
  ('שוק וינטג'' של סוף הקיץ', 'שירה', 'approved', 'paid'), ('שוק וינטג'' של סוף הקיץ', 'יעל', 'approved', 'paid'),
  ('שוק וינטג'' של סוף הקיץ', 'תקליט', 'approved', 'paid')
) as v(fair, stall, status, payment)
join app.fairs f on f.title = v.fair and f.is_sample
join app.stalls s on s.is_sample and s.name like v.stall || ' –%'
join lateral (select * from app.stall_types x where x.fair_id = f.id order by x.position limit 1) t on true;

-- A map for the winter fair: measures in metres, spots coloured by stall type
insert into app.fair_maps (fair_id, layout)
select f.id, jsonb_build_object('w', 20, 'h', 24,
  'spots', (
    select jsonb_agg(jsonb_build_object('id', 's' || v.n, 'label', v.n::text, 'type', t.id, 'x', v.x, 'y', v.y, 'w', v.w, 'h', v.h))
    from (values
      (1, 'L', 1, 1, 3, 3), (2, 'L', 16, 1, 3, 3),
      (3, 'M', 1, 5.5, 2, 2.5), (4, 'M', 1, 8.5, 2, 2.5), (5, 'M', 1, 11.5, 2, 2.5), (6, 'M', 1, 14.5, 2, 2.5), (7, 'M', 1, 17.5, 2, 2.5),
      (8, 'M', 17, 5.5, 2, 2.5), (9, 'M', 17, 8.5, 2, 2.5), (10, 'M', 17, 11.5, 2, 2.5), (11, 'M', 17, 14.5, 2, 2.5), (12, 'M', 17, 17.5, 2, 2.5),
      (13, 'S', 7, 7, 2, 1), (14, 'S', 11, 7, 2, 1), (15, 'S', 7, 9.5, 2, 1), (16, 'S', 11, 9.5, 2, 1)
    ) as v(n, code, x, y, w, h)
    join app.stall_types t on t.fair_id = f.id and t.code = v.code),
  'areas', '[{"id":"a1","name":"במה","x":7,"y":1,"w":6,"h":2.5},{"id":"a2","name":"כניסה","x":8,"y":22,"w":4,"h":1.5},
             {"id":"a3","name":"אזור ישיבה","x":6.5,"y":13,"w":7,"h":5}]'::jsonb)
from app.fairs f where f.is_sample and f.title = 'יריד החורף בחצר';
