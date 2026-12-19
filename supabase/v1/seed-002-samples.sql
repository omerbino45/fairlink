-- Gives a few sample rows the fields added in migration-002, so the demo shows them.
-- Run after seed.sql and migration-002-flexible-fields.sql. Safe to re-run.
update public.businesses set categories = array['אופנה וינטג''', 'צמחים ובית'] where is_sample and name like 'רחל –%';
update public.businesses set categories = array['אמנות וקרמיקה', 'צמחים ובית'], category_other = 'צעצועים' where is_sample and name like 'עץ וחוט –%';
update public.businesses set power_note = 'מקרר תצוגה קטן' where is_sample and name like 'רועי כהן –%';
update public.businesses set power_note = 'טאבון חשמלי, 2 שקעים' where is_sample and name like 'עידן –%';
update public.businesses set power_note = 'פטיפון ורמקול קטן' where is_sample and name like 'תקליט –%';
update public.businesses set stall_width_cm = 120, stall_depth_cm = 60, price_min = 25, price_max = 120 where is_sample and name like 'בוהו בידס –%';
update public.businesses set evenings = true where is_sample and (name like 'אור –%' or name like 'גל –%' or name like 'תקליט –%');
update public.fairs set ends_at = starts_at + interval '1 day 10 hours', price_note = 'כולל שולחן ומפה' where is_sample and title = 'יריד חנוכה בגן';
update public.fairs set price_note = 'דוכן כפול 350 ₪' where is_sample and title = 'שוק וינטג'' בנמל';
select 'ok' as seed_002;
