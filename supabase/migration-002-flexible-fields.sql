-- 002: free-form fields instead of fixed choices.
--   * product prices: min/max shekels instead of low/mid/high
--   * stall size in centimetres (businesses and per-fair participations)
--   * up to 3 categories plus a free "other" category
--   * days of the week (sun..sat) plus "evenings too"
--   * optional power note; fitting room becomes optional (null = not answered)
--   * up to 8 photos; fair price note
-- Existing rows are converted in place. Run once, after schema.sql, participation-rules.sql and seed.sql.

begin;

-- ---------------------------------------------------------------- businesses
alter table public.businesses
  add column if not exists price_min integer,
  add column if not exists price_max integer,
  add column if not exists stall_width_cm integer,
  add column if not exists stall_depth_cm integer,
  add column if not exists categories text[] not null default '{}',
  add column if not exists category_other text not null default '',
  add column if not exists evenings boolean not null default false,
  add column if not exists power_note text not null default '';

alter table public.businesses drop constraint if exists businesses_available_days_check;

update public.businesses set
  price_min = case price_range when 'low' then 20 when 'mid' then 150 else 400 end,
  price_max = case price_range when 'low' then 150 when 'mid' then 400 else 1500 end,
  stall_width_cm = round(stall_width_m * 100),
  stall_depth_cm = round(stall_depth_m * 100),
  categories = array[category],
  available_days = (
    select coalesce(array_agg(distinct d), '{}') from unnest(available_days) a,
    lateral unnest(case a when 'weekday' then array['sun','mon','tue','wed','thu'] else array[a] end) d)
where price_min is null;

alter table public.businesses
  drop constraint if exists businesses_available_days_check,
  drop constraint if exists businesses_category_check,
  drop constraint if exists businesses_price_range_check,
  drop constraint if exists businesses_photos_check,
  drop column if exists price_range,
  drop column if exists category,
  drop column if exists stall_width_m,
  drop column if exists stall_depth_m;

alter table public.businesses
  alter column price_min set not null,
  alter column price_max set not null,
  alter column stall_width_cm set not null,
  alter column stall_depth_cm set not null,
  alter column has_fitting_room drop not null,
  alter column has_fitting_room drop default,
  add constraint businesses_price_check check (price_min >= 0 and price_max >= price_min),
  add constraint businesses_stall_check check (stall_width_cm between 20 and 2000 and stall_depth_cm between 20 and 2000),
  add constraint businesses_categories_check check (
    cardinality(categories) between 0 and 3
    and categories <@ array['תכשיטים','אוכל וקינוחים','אמנות וקרמיקה','אופנה וינטג''','נרות וטיפוח','עור ואקססוריז','צמחים ובית','ספרים ותקליטים','מוצרי מזווה']
    and (cardinality(categories) > 0 or length(trim(category_other)) > 0)),
  add constraint businesses_days_check check (available_days <@ array['sun','mon','tue','wed','thu','fri','sat']),
  add constraint businesses_photos_check check (cardinality(photos) <= 8);

-- Sample rows said "no fitting room" by default; only fashion stalls keep an answer.
update public.businesses set has_fitting_room = null
where is_sample and not has_fitting_room and not ('אופנה וינטג''' = any(categories));

-- ---------------------------------------------------------------- fairs
alter table public.fairs add column if not exists price_note text not null default '';

-- ---------------------------------------------------------------- participations
alter table public.participations
  add column if not exists stall_width_cm integer,
  add column if not exists stall_depth_cm integer;
update public.participations set
  stall_width_cm = round(stall_width_m * 100),
  stall_depth_cm = round(stall_depth_m * 100)
where stall_width_m is not null;
alter table public.participations drop column if exists stall_width_m, drop column if exists stall_depth_m;

-- The participation rules trigger compared the old metre columns.
create or replace function public.check_participation_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  is_org boolean := organizes_fair(old.fair_id);
  is_biz boolean := owns_business(old.business_id);
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.fair_id <> old.fair_id or new.business_id <> old.business_id or new.initiated_by <> old.initiated_by then
    raise exception 'participation fair, business and initiator cannot change';
  end if;
  if new.payment <> old.payment and not is_org then
    raise exception 'only the organizer changes payment';
  end if;
  if (new.stall_width_cm is distinct from old.stall_width_cm
      or new.stall_depth_cm is distinct from old.stall_depth_cm
      or new.needs_power is distinct from old.needs_power
      or new.note is distinct from old.note) and not is_biz then
    raise exception 'only the business changes its stall and note';
  end if;
  if new.status <> old.status then
    if new.status = 'cancelled' then
      null;
    elsif old.status = 'pending' and new.status in ('approved', 'declined') then
      if (old.initiated_by = 'business' and not is_org) or (old.initiated_by = 'producer' and not is_biz) then
        raise exception 'only the side that was asked answers the request';
      end if;
    elsif old.status = 'approved' and new.status = 'declined' and is_org then
      null;
    else
      raise exception 'status change % -> % not allowed', old.status, new.status;
    end if;
  end if;
  return new;
end $$;

commit;

select 'ok' as migration_002;
