-- Re-creates the category check (the first paste garbled the Hebrew names).
alter table public.businesses drop constraint if exists businesses_category_check;
alter table public.businesses add constraint businesses_category_check check (category in (
  'תכשיטים', 'אוכל וקינוחים', 'אמנות וקרמיקה', 'אופנה וינטג''',
  'נרות וטיפוח', 'עור ואקססוריז', 'צמחים ובית', 'ספרים ותקליטים', 'מוצרי מזווה'));
-- Remove the leftover row from the first permissions test.
delete from public.fairs where title = 'יריד בדיקה' and not is_sample;
select 'ok' as category_check;
