-- 23 categories instead of 9, up to 6 of them per stall, and how many visitors a fair expects.

-- ------------------------------------------------------------------ room for the new values
alter table app.stalls drop constraint stalls_categories_check;
alter table app.stalls add constraint stalls_categories_check check (app.clean(categories, 6, 40));
alter table app.fairs drop constraint fairs_categories_check;
alter table app.fairs add constraint fairs_categories_check check (app.clean(categories, 24, 40));  -- all 23 and "אחר"

alter table app.fairs add column visitors int check (visitors between 1 and 1000000);  -- expected by the producer; null = not filled in

-- ------------------------------------------------------------------ old names become new ones, wherever they are saved
-- Every old name has exactly one new name, so a stall that fitted a fair or a question still fits it.
create function pg_temp.renamed(category text) returns text language sql immutable as $$
  select coalesce((jsonb_build_object(
    'אוכל וקינוחים', 'אוכל',
    'אמנות וקרמיקה', 'קרמיקה וכלי אוכל',
    'אופנה וינטג''', 'ביגוד והנעלה',
    'נרות וטיפוח', 'נרות וריחות',
    'עור ואקססוריז', 'תיקים ואקססוריז',
    'צמחים ובית', 'צמחים ופרחים',
    'ספרים ותקליטים', 'ספרים ומוזיקה',
    'מוצרי מזווה', 'מעדנים ומזווה') ->> category), category);
$$;
-- In the same order, and each name once
create function pg_temp.renamed(list text[]) returns text[] language sql immutable as $$
  select coalesce(array_agg(name order by place), '{}')
  from (select pg_temp.renamed(x) as name, min(i) as place from unnest(list) with ordinality t(x, i) group by 1) names;
$$;

update app.stalls set categories = pg_temp.renamed(categories) where categories <> pg_temp.renamed(categories);
update app.fairs set categories = pg_temp.renamed(categories) where categories <> pg_temp.renamed(categories);

-- Who sees a question
update app.fairs f set questions = new.questions
from (
  select x.id, jsonb_agg(case when jsonb_typeof(q -> 'categories') = 'array'
      then jsonb_set(q, '{categories}', to_jsonb(pg_temp.renamed(array(select jsonb_array_elements_text(q -> 'categories'))))) else q end order by i) as questions
  from app.fairs x, jsonb_array_elements(x.questions) with ordinality t(q, i) group by x.id
) new
where new.id = f.id and new.questions <> f.questions;

-- Stalls from outside the app that stand on a map
update app.map_assignments set manual = jsonb_set(manual, '{category}', to_jsonb(pg_temp.renamed(manual ->> 'category')))
where manual ->> 'category' <> pg_temp.renamed(manual ->> 'category');

notify pgrst, 'reload schema';
