-- FairLink v2. Everything lives in its own schema, `app`, so the old site (schema `public`) keeps working beside it.
--
-- Rules this file enforces, whatever the screens do:
--   1. Nothing is readable without a real account: no grants to `anon`, and anonymous sign-ins are not members.
--   2. Phones and payment details are readable only by the other side of an APPROVED participation.
--   3. Who stands where on a map lives apart from the map itself, so a stall cannot find out which spots are taken.
--   4. A participation changes only through the functions below, and each change writes its system message in the
--      same transaction.

create schema if not exists app;
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role;

-- ------------------------------------------------------------------ helpers
-- A signed-in person with a real account (the old site's anonymous visitors do not count)
create function app.is_member() returns boolean language sql stable as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

create function app.today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Jerusalem')::date;
$$;

-- A list of short texts without holes. One bad row must not spoil a list that everyone loads.
create function app.clean(list text[], most int, longest int) returns boolean language sql immutable as $$
  select cardinality(list) <= most and array_position(list, null) is null
     and coalesce((select max(length(x)) from unnest(list) x), 0) <= longest;
$$;

-- ------------------------------------------------------------------ tables
create table app.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  is_stall     boolean not null default false,
  is_producer  boolean not null default false,
  active_role  text not null default 'stall' check (active_role in ('stall', 'producer')),
  last_seen_at timestamptz not null default now(),
  new_since    timestamptz not null default now(),  -- what "חדש" is measured against
  created_at   timestamptz not null default now(),
  check (is_stall or is_producer)
);

create table app.stalls (
  id             bigint generated always as identity primary key,
  owner_id       uuid unique references auth.users (id) on delete cascade default auth.uid(),
  name           text not null check (length(trim(name)) between 1 and 80),
  categories     text[] not null default '{}' check (app.clean(categories, 3, 40)),
  category_other text not null default '' check (length(category_other) <= 40),
  regions        text[] not null check (cardinality(regions) > 0 and app.clean(regions, 20, 40)),
  description    text not null default '' check (length(description) <= 1000),
  instagram      text not null default '' check (length(instagram) <= 60),
  price_min      int check (price_min >= 0),
  price_max      int check (price_max >= 0),
  width_cm       int check (width_cm between 20 and 2000),
  depth_cm       int check (depth_cm between 20 and 2000),
  logo           text not null default '' check (length(logo) <= 500),
  photos         text[] not null default '{}' check (app.clean(photos, 8, 500)),
  active         boolean not null default true,  -- false while the owner has turned the stall role off
  is_sample      boolean not null default false,
  created_at     timestamptz not null default now(),
  check (cardinality(categories) > 0 or length(trim(category_other)) > 0)
);

create table app.stall_private (
  stall_id bigint primary key references app.stalls (id) on delete cascade,
  whatsapp text not null check (length(trim(whatsapp)) between 1 and 30)
);

create table app.producers (
  id          bigint generated always as identity primary key,
  owner_id    uuid unique references auth.users (id) on delete cascade default auth.uid(),
  name        text not null check (length(trim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 1000),
  instagram   text not null default '' check (length(instagram) <= 60),
  logo        text not null default '' check (length(logo) <= 500),
  is_sample   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table app.producer_private (
  producer_id bigint primary key references app.producers (id) on delete cascade,
  whatsapp    text not null check (length(trim(whatsapp)) between 1 and 30)
);

create table app.fairs (
  id           bigint generated always as identity primary key,
  producer_id  bigint not null references app.producers (id) on delete cascade,
  title        text not null default '' check (length(title) <= 120),
  region       text not null default '' check (length(region) <= 40),
  city         text not null default '' check (length(city) <= 60),
  address      text not null default '' check (length(address) <= 200),
  start_date   date,
  end_date     date,
  start_time   time,
  end_time     time,
  categories   text[] not null default '{}' check (app.clean(categories, 20, 40)),  -- wanted categories; empty = all
  cover        text not null default '' check (length(cover) <= 500),
  status       text not null default 'draft' check (status in ('draft', 'open', 'closed', 'cancelled')),
  external_url text not null default '' check (length(external_url) <= 2000),  -- set = this fair is only a link
  blocks       jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array' and length(blocks::text) <= 200000),
  questions    jsonb not null default '[]' check (jsonb_typeof(questions) = 'array' and length(questions::text) <= 50000),
  is_sample    boolean not null default false,
  published_at timestamptz,
  client_key   uuid unique,                    -- made up by the form, so a repeated first save does not add a second draft
  created_at   timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (external_url = '' or external_url ~* '^https?://'),
  check (status = 'draft' or (length(trim(title)) > 0 and start_date is not null and city <> ''))
);
create index fairs_producer_idx on app.fairs (producer_id);

create table app.stall_types (
  id       bigint generated always as identity primary key,
  fair_id  bigint not null references app.fairs (id) on delete cascade,
  position int not null default 0,
  code     text not null default '' check (length(code) <= 4),   -- "M"
  name     text not null check (length(trim(name)) between 1 and 40),
  price    int not null default 0 check (price >= 0),            -- 0 = free
  width_cm int check (width_cm between 20 and 3000),
  depth_cm int check (depth_cm between 20 and 3000),
  fits     text not null default '' check (length(fits) <= 80),
  suits    text not null default '' check (length(suits) <= 80),
  sold_out boolean not null default false
);
create index stall_types_fair_idx on app.stall_types (fair_id);

create table app.fair_private (
  fair_id   bigint primary key references app.fairs (id) on delete cascade,
  pay_app   text not null default '' check (pay_app in ('', 'bit', 'paybox', 'both')),
  pay_phone text not null default '' check (length(pay_phone) <= 30),
  pay_text  text not null default '' check (length(pay_text) <= 1000),
  pay_due   date
);

create table app.participations (
  id               bigint generated always as identity primary key,
  fair_id          bigint not null references app.fairs (id) on delete cascade,
  stall_id         bigint not null references app.stalls (id) on delete cascade,
  initiated_by     text not null check (initiated_by in ('stall', 'producer')),
  status           text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  ended_by         text check (ended_by in ('stall', 'producer')),
  reason           text not null default '' check (length(reason) <= 500),
  type_id          bigint references app.stall_types (id) on delete set null,
  type_label       text not null default '',     -- kept even if the producer later removes the type
  price            int check (price >= 0),       -- what this stall was asked to pay; later price changes do not touch it
  answers          jsonb not null default '[]' check (jsonb_typeof(answers) = 'array'),
  photos           text[] not null default '{}' check (app.clean(photos, 8, 500)),
  note             text not null default '' check (length(note) <= 1000),
  payment          text not null default 'unpaid' check (payment in ('unpaid', 'reported', 'paid')),
  stall_read_at    timestamptz not null default now(),
  producer_read_at timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (fair_id, stall_id)
);
create index participations_stall_idx on app.participations (stall_id);

create table app.messages (
  id               bigint generated always as identity primary key,
  participation_id bigint not null references app.participations (id) on delete cascade,
  side             text not null check (side in ('stall', 'producer')),  -- who wrote it, or whose action it reports
  kind             text not null default 'text' check (kind in (
                     'text', 'requested', 'invited', 'approved', 'declined', 'cancelled',
                     'paid_reported', 'paid', 'unpaid', 'fair_changed', 'fair_cancelled')),
  body             text not null default '' check (length(body) <= 2000),
  data             jsonb not null default '{}',
  created_at       timestamptz not null default clock_timestamp()
);
create index messages_participation_idx on app.messages (participation_id, id);

create table app.fair_maps (
  fair_id bigint primary key references app.fairs (id) on delete cascade,
  layout  jsonb not null default '{"w":20,"h":24,"spots":[],"areas":[]}' check (jsonb_typeof(layout) = 'object' and length(layout::text) <= 200000)
);

create table app.map_assignments (
  fair_id          bigint not null references app.fairs (id) on delete cascade,
  spot_id          text not null,
  label            text not null default '',   -- the number on the map, so the stall sees it even when the map is hidden
  participation_id bigint unique references app.participations (id) on delete cascade,
  manual           jsonb,                      -- a stall from outside the app: {name, category, phone, instagram, note, paid}
  primary key (fair_id, spot_id),
  check ((participation_id is null) <> (manual is null)),
  check (manual is null or (length(trim(manual ->> 'name')) > 0 and length(manual::text) <= 2000))
);

-- ------------------------------------------------------------------ who is who (security definer: no RLS recursion)
create function app.my_stall_id() returns bigint language sql stable security definer set search_path = app, public as $$
  select id from app.stalls where owner_id = auth.uid();
$$;
create function app.my_producer_id() returns bigint language sql stable security definer set search_path = app, public as $$
  select id from app.producers where owner_id = auth.uid();
$$;
create function app.runs_fair(f bigint) returns boolean language sql stable security definer set search_path = app, public as $$
  select exists (select 1 from app.fairs x join app.producers p on p.id = x.producer_id where x.id = f and p.owner_id = auth.uid());
$$;
create function app.fair_is_public(f bigint) returns boolean language sql stable security definer set search_path = app, public as $$
  select exists (select 1 from app.fairs where id = f and status <> 'draft');
$$;
create function app.approved_in_fair(f bigint) returns boolean language sql stable security definer set search_path = app, public as $$
  select exists (select 1 from app.participations p join app.stalls s on s.id = p.stall_id
                 where p.fair_id = f and p.status = 'approved' and s.owner_id = auth.uid());
$$;
-- The caller produces a fair this stall is approved in
create function app.approved_stall_of_mine(s bigint) returns boolean language sql stable security definer set search_path = app, public as $$
  select exists (select 1 from app.participations p join app.fairs f on f.id = p.fair_id join app.producers pr on pr.id = f.producer_id
                 where p.stall_id = s and p.status = 'approved' and pr.owner_id = auth.uid());
$$;
-- The caller's stall is approved in a fair of this producer
create function app.approved_by_producer(pr bigint) returns boolean language sql stable security definer set search_path = app, public as $$
  select exists (select 1 from app.participations p join app.fairs f on f.id = p.fair_id join app.stalls s on s.id = p.stall_id
                 where f.producer_id = pr and p.status = 'approved' and s.owner_id = auth.uid());
$$;
-- Which side of a participation the caller is on; null = neither
create function app.side_of(p_id bigint) returns text language sql stable security definer set search_path = app, public as $$
  select case when s.owner_id = auth.uid() then 'stall' when pr.owner_id = auth.uid() then 'producer' end
  from app.participations p
  join app.stalls s on s.id = p.stall_id
  join app.fairs f on f.id = p.fair_id
  join app.producers pr on pr.id = f.producer_id
  where p.id = p_id;
$$;
-- A fair page block of this type is on the page and not hidden
create function app.shows_block(f bigint, block_type text) returns boolean language sql stable security definer set search_path = app, public as $$
  select exists (select 1 from app.fairs x, jsonb_array_elements(x.blocks) b
                 where x.id = f and x.status <> 'draft' and b ->> 'type' = block_type and not coalesce((b ->> 'hidden')::boolean, false));
$$;

-- ------------------------------------------------------------------ row level security
alter table app.profiles         enable row level security;
alter table app.stalls           enable row level security;
alter table app.stall_private    enable row level security;
alter table app.producers        enable row level security;
alter table app.producer_private enable row level security;
alter table app.fairs            enable row level security;
alter table app.stall_types      enable row level security;
alter table app.fair_private     enable row level security;
alter table app.participations   enable row level security;
alter table app.messages         enable row level security;
alter table app.fair_maps        enable row level security;
alter table app.map_assignments  enable row level security;

create policy own_profile on app.profiles for all to authenticated
  using (app.is_member() and id = auth.uid()) with check (app.is_member() and id = auth.uid());

create policy read_stalls on app.stalls for select to authenticated using (app.is_member());
create policy add_stall on app.stalls for insert to authenticated with check (app.is_member() and owner_id = auth.uid() and not is_sample);
create policy edit_stall on app.stalls for update to authenticated using (owner_id = auth.uid() and app.is_member()) with check (owner_id = auth.uid() and not is_sample);

create policy read_stall_contact on app.stall_private for select to authenticated
  using (app.is_member() and (stall_id = app.my_stall_id() or app.approved_stall_of_mine(stall_id)));
create policy write_stall_contact on app.stall_private for all to authenticated
  using (app.is_member() and stall_id = app.my_stall_id()) with check (app.is_member() and stall_id = app.my_stall_id());

create policy read_producers on app.producers for select to authenticated using (app.is_member());
create policy add_producer on app.producers for insert to authenticated with check (app.is_member() and owner_id = auth.uid() and not is_sample);
create policy edit_producer on app.producers for update to authenticated using (owner_id = auth.uid() and app.is_member()) with check (owner_id = auth.uid() and not is_sample);

create policy read_producer_contact on app.producer_private for select to authenticated
  using (app.is_member() and (producer_id = app.my_producer_id() or app.approved_by_producer(producer_id)));
create policy write_producer_contact on app.producer_private for all to authenticated
  using (app.is_member() and producer_id = app.my_producer_id()) with check (app.is_member() and producer_id = app.my_producer_id());

create policy read_fairs on app.fairs for select to authenticated
  using (app.is_member() and (status <> 'draft' or producer_id = app.my_producer_id()));
create policy add_fair on app.fairs for insert to authenticated
  with check (app.is_member() and producer_id = app.my_producer_id() and status = 'draft' and not is_sample);
create policy edit_fair on app.fairs for update to authenticated
  using (app.is_member() and producer_id = app.my_producer_id()) with check (producer_id = app.my_producer_id() and not is_sample);
create policy delete_draft on app.fairs for delete to authenticated
  using (app.is_member() and producer_id = app.my_producer_id() and status = 'draft');

create policy read_types on app.stall_types for select to authenticated
  using (app.is_member() and (app.fair_is_public(fair_id) or app.runs_fair(fair_id)));
create policy write_types on app.stall_types for all to authenticated
  using (app.is_member() and app.runs_fair(fair_id)) with check (app.is_member() and app.runs_fair(fair_id));

create policy read_payment_details on app.fair_private for select to authenticated
  using (app.is_member() and (app.runs_fair(fair_id) or app.approved_in_fair(fair_id)));
create policy write_payment_details on app.fair_private for all to authenticated
  using (app.is_member() and app.runs_fair(fair_id)) with check (app.is_member() and app.runs_fair(fair_id));

-- participations, messages, maps and who stands where: written only by the functions below
create policy read_participations on app.participations for select to authenticated
  using (app.is_member() and (stall_id = app.my_stall_id() or app.runs_fair(fair_id)));
create policy read_messages on app.messages for select to authenticated
  using (app.is_member() and app.side_of(participation_id) is not null);

create policy read_map on app.fair_maps for select to authenticated
  using (app.is_member() and (app.runs_fair(fair_id) or (app.fair_is_public(fair_id) and app.shows_block(fair_id, 'map'))));

create policy read_assignments on app.map_assignments for select to authenticated
  using (app.is_member() and (app.runs_fair(fair_id) or (participation_id is not null and app.side_of(participation_id) = 'stall')));
create policy free_spot on app.map_assignments for delete to authenticated
  using (app.is_member() and app.runs_fair(fair_id));

grant select, insert, update, delete on app.fairs, app.stall_types to authenticated;
grant select, insert, update on app.profiles, app.stalls, app.producers, app.stall_private, app.producer_private, app.fair_private to authenticated;
grant select, delete on app.map_assignments to authenticated;
grant select on app.participations, app.messages, app.fair_maps to authenticated;
grant all on all tables in schema app to service_role;

-- ------------------------------------------------------------------ actions on a participation
create function app.fail(msg text) returns void language plpgsql as $$
begin raise exception '%', msg using errcode = 'P0001'; end $$;

create function app.log_event(p_id bigint, p_side text, p_kind text, p_data jsonb default '{}') returns void
language sql security definer set search_path = app, public as $$
  insert into app.messages (participation_id, side, kind, data) values (p_id, p_side, p_kind, p_data);
$$;

create function app.fair_over(f app.fairs) returns boolean language sql stable as $$
  select coalesce(coalesce(f.end_date, f.start_date) < app.today(), false);
$$;

-- The fair of a participation, locked. Every action locks in the same order (fair, stall type, participation), so two
-- actions on one fair run one after the other: no double request, and no approval in a fair that is being cancelled.
create function app.lock_fair_of(p_id bigint) returns app.fairs language sql volatile security definer set search_path = app, public as $$
  select f.* from app.fairs f where f.id = (select fair_id from app.participations where id = p_id) for no key update;
$$;
-- Nothing between a stall and a fair changes once the fair was cancelled or is over
create function app.need_live(f app.fairs) returns void language plpgsql stable as $$
begin
  if f.status = 'cancelled' then perform app.fail('היריד בוטל.'); end if;
  if app.fair_over(f) then perform app.fail('היריד כבר הסתיים.'); end if;
end $$;

-- A stall asks to join, or fills in the details of an invitation (which approves it at once).
create function app.request_join(p_fair bigint, p_type bigint, p_answers jsonb default '[]', p_photos text[] default '{}', p_note text default '')
returns app.participations language plpgsql security definer set search_path = app, public as $$
declare
  f app.fairs; t app.stall_types; s app.stalls; p app.participations; q jsonb; mine bigint := app.my_stall_id(); invited boolean;
  a text; clean jsonb := '[]';
begin
  if not app.is_member() or mine is null then perform app.fail('צריך פרופיל דוכן כדי לבקש להצטרף.'); end if;
  select * into s from app.stalls where id = mine;
  select * into f from app.fairs where id = p_fair and status <> 'draft' for no key update;
  if f.id is null then perform app.fail('היריד לא נמצא.'); end if;
  if app.runs_fair(p_fair) then perform app.fail('זה היריד שלך.'); end if;
  if f.external_url <> '' then perform app.fail('ההרשמה ליריד הזה היא בקישור של המפיק.'); end if;
  perform app.need_live(f);

  select * into t from app.stall_types where id = p_type and fair_id = p_fair for share;
  select * into p from app.participations where fair_id = p_fair and stall_id = mine for update;
  invited := p.id is not null and p.status = 'pending' and p.initiated_by = 'producer';
  if p.status = 'approved' then perform app.fail('כבר אושרת ליריד הזה.'); end if;
  if p.status = 'pending' and not invited then perform app.fail('כבר שלחת בקשה ליריד הזה.'); end if;
  if f.status = 'closed' and not invited then perform app.fail('ההרשמה ליריד סגורה.'); end if;

  if t.id is null then perform app.fail('צריך לבחור סוג דוכן.'); end if;
  if t.sold_out then perform app.fail('סוג הדוכן הזה אזל.'); end if;

  -- The producer reads the answers next to the questions, so both are written from the fair's own list: a stall sends
  -- only the words of its answers, and an answer that is not one of the options does not count.
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) > 100 then perform app.fail('התשובות לא תקינות.'); end if;
  for q in select value from jsonb_array_elements(f.questions) loop
    continue when not app.question_applies(q, s);
    select left(btrim(x ->> 'value', E' \t\r\n'), 500) into a from jsonb_array_elements(p_answers) x
      where jsonb_typeof(x) = 'object' and x ->> 'id' = q ->> 'id' limit 1;
    if (q ->> 'type' = 'yesno' and a not in ('כן', 'לא')) or (q ->> 'type' = 'choice' and not coalesce(q -> 'options' ? a, false)) then a := ''; end if;
    if coalesce(a, '') <> '' then
      clean := clean || jsonb_build_object('id', q ->> 'id', 'question', q ->> 'text', 'value', a);
    elsif coalesce((q ->> 'required')::boolean, false) then
      perform app.fail('חסרה תשובה לשאלה: ' || (q ->> 'text'));
    end if;
  end loop;

  insert into app.participations as x (fair_id, stall_id, initiated_by, status, type_id, type_label, price, answers, photos, note)
  values (p_fair, mine, 'stall', 'pending', t.id, trim(concat_ws(' · ', nullif(t.code, ''), t.name)), t.price, clean,
    coalesce(p_photos, '{}'), trim(coalesce(p_note, '')))
  on conflict (fair_id, stall_id) do update set
    initiated_by = case when invited then 'producer' else 'stall' end,
    status = case when invited then 'approved' else 'pending' end,
    ended_by = null, reason = '', type_id = excluded.type_id, type_label = excluded.type_label, price = excluded.price,
    answers = excluded.answers, photos = excluded.photos, note = excluded.note, payment = 'unpaid', updated_at = now()
  returning * into p;

  perform app.log_event(p.id, 'stall', 'requested', jsonb_build_object('type', p.type_label, 'price', p.price));
  if invited then perform app.log_event(p.id, 'producer', 'approved', '{"auto":true}'); end if;
  if p.note <> '' then insert into app.messages (participation_id, side, body) values (p.id, 'stall', p.note); end if;
  -- whoever just sent this has seen everything up to now, the automatic approval included
  update app.participations set stall_read_at = clock_timestamp() where id = p.id returning * into p;
  return p;
end $$;

-- Whether a question is shown to this stall: no categories = everyone; "אחר" = a stall with its own free category
create function app.question_applies(q jsonb, s app.stalls) returns boolean language sql immutable as $$
  select coalesce(jsonb_array_length(q -> 'categories'), 0) = 0
      or exists (select 1 from jsonb_array_elements_text(q -> 'categories') c
                 where c = any (s.categories) or (c = 'אחר' and length(trim(s.category_other)) > 0));
$$;

create function app.invite_stall(p_fair bigint, p_stall bigint, p_note text default '') returns app.participations
language plpgsql security definer set search_path = app, public as $$
declare f app.fairs; p app.participations;
begin
  if not app.is_member() or not app.runs_fair(p_fair) then perform app.fail('רק המפיק יכול להזמין ליריד.'); end if;
  select * into f from app.fairs where id = p_fair for no key update;
  if f.status not in ('open', 'closed') or app.fair_over(f) then perform app.fail('אפשר להזמין רק ליריד שפורסם ועוד לא הסתיים.'); end if;
  if f.external_url <> '' then perform app.fail('ביריד שהוא רק קישור אין הזמנות.'); end if;
  if not exists (select 1 from app.stalls where id = p_stall and active) then perform app.fail('הדוכן לא נמצא.'); end if;
  if p_stall = app.my_stall_id() then perform app.fail('זה הדוכן שלך.'); end if;
  select * into p from app.participations where fair_id = p_fair and stall_id = p_stall for update;
  if p.status in ('pending', 'approved') then perform app.fail('כבר יש קשר בין הדוכן ליריד הזה.'); end if;
  insert into app.participations as x (fair_id, stall_id, initiated_by) values (p_fair, p_stall, 'producer')
  on conflict (fair_id, stall_id) do update set initiated_by = 'producer', status = 'pending', ended_by = null, reason = '',
    type_id = null, type_label = '', price = null, answers = '[]', photos = '{}', note = '', payment = 'unpaid', updated_at = now()
  returning * into p;
  perform app.log_event(p.id, 'producer', 'invited');
  if length(trim(p_note)) > 0 then insert into app.messages (participation_id, side, body) values (p.id, 'producer', trim(p_note)); end if;
  return p;
end $$;

-- The asked side answers: the producer approves or declines a request; the stall declines an invitation
-- (a stall accepts an invitation through request_join, because it has to choose a stall type).
create function app.answer(p_id bigint, p_approve boolean) returns app.participations
language plpgsql security definer set search_path = app, public as $$
declare p app.participations; me text := app.side_of(p_id);
begin
  if not app.is_member() or me is null then perform app.fail('אין גישה לבקשה הזאת.'); end if;
  perform app.need_live(app.lock_fair_of(p_id));
  select * into p from app.participations where id = p_id for update;
  if p.status <> 'pending' then perform app.fail('הבקשה כבר נענתה.'); end if;
  if p.initiated_by = me then perform app.fail('מחכים לתשובה של הצד השני.'); end if;
  if p_approve and me = 'stall' then perform app.fail('צריך לבחור סוג דוכן כדי לאשר הזמנה.'); end if;
  update app.participations set status = case when p_approve then 'approved' else 'declined' end,
    ended_by = case when p_approve then null else me end, updated_at = now() where id = p_id returning * into p;
  perform app.log_event(p_id, me, case when p_approve then 'approved' else 'declined' end);
  return p;
end $$;

-- Either side pulls out. After an approval a reason is required. The spot on the map is freed.
create function app.cancel(p_id bigint, p_reason text default '') returns app.participations
language plpgsql security definer set search_path = app, public as $$
declare p app.participations; me text := app.side_of(p_id); r text := trim(coalesce(p_reason, ''));
begin
  if not app.is_member() or me is null then perform app.fail('אין גישה לבקשה הזאת.'); end if;
  perform app.need_live(app.lock_fair_of(p_id));
  select * into p from app.participations where id = p_id for update;
  if p.status = 'pending' and p.initiated_by <> me then perform app.fail('אפשר לאשר או לדחות, לא לבטל.'); end if;
  if p.status not in ('pending', 'approved') then perform app.fail('הבקשה כבר סגורה.'); end if;
  if p.status = 'approved' and r = '' then perform app.fail('צריך לכתוב סיבה לביטול.'); end if;
  delete from app.map_assignments where participation_id = p_id;
  update app.participations set status = 'cancelled', ended_by = me, reason = r, updated_at = now() where id = p_id returning * into p;
  perform app.log_event(p_id, me, 'cancelled', jsonb_build_object('reason', r));
  return p;
end $$;

-- The stall reports a payment; the producer confirms it, marks it by hand, or undoes it. Also after the fair: cash is
-- often marked the next day.
create function app.set_payment(p_id bigint, p_payment text) returns app.participations
language plpgsql security definer set search_path = app, public as $$
declare p app.participations; me text := app.side_of(p_id);
begin
  if not app.is_member() or me is null then perform app.fail('אין גישה לבקשה הזאת.'); end if;
  select * into p from app.participations where id = p_id for update;
  if p.status <> 'approved' then perform app.fail('אפשר לעדכן תשלום רק אחרי אישור.'); end if;
  if coalesce(p.price, 0) = 0 then perform app.fail('הדוכן הזה בחינם.'); end if;
  if me = 'stall' and (p.payment = 'unpaid' and p_payment = 'reported') is not true then perform app.fail('רק המפיק מאשר תשלום.'); end if;
  if me = 'producer' and (p_payment in ('paid', 'unpaid')) is not true then perform app.fail('עדכון תשלום לא תקין.'); end if;
  if p.payment = p_payment then return p; end if;
  update app.participations set payment = p_payment, updated_at = now() where id = p_id returning * into p;
  perform app.log_event(p_id, me, case p_payment when 'reported' then 'paid_reported' else p_payment end, jsonb_build_object('price', p.price));
  return p;
end $$;

create function app.send_message(p_id bigint, p_body text) returns app.messages
language plpgsql security definer set search_path = app, public as $$
declare m app.messages; me text := app.side_of(p_id);
begin
  if not app.is_member() or me is null then perform app.fail('אין גישה לשיחה הזאת.'); end if;
  if length(btrim(coalesce(p_body, ''), E' \t\r\n')) = 0 then perform app.fail('ההודעה ריקה.'); end if;
  insert into app.messages (participation_id, side, body) values (p_id, me, left(btrim(p_body, E' \t\r\n'), 2000)) returning * into m;
  return m;
end $$;

create function app.mark_read(p_id bigint) returns void
language plpgsql security definer set search_path = app, public as $$
declare me text := app.side_of(p_id);
begin
  if not app.is_member() then return; end if;
  if me = 'stall' then update app.participations set stall_read_at = clock_timestamp() where id = p_id;
  elsif me = 'producer' then update app.participations set producer_read_at = clock_timestamp() where id = p_id; end if;
end $$;

-- ------------------------------------------------------------------ actions on a fair
create function app.set_fair_status(p_fair bigint, p_status text) returns app.fairs
language plpgsql security definer set search_path = app, public as $$
declare f app.fairs;
begin
  if not app.is_member() or not app.runs_fair(p_fair) then perform app.fail('רק המפיק יכול לשנות את מצב היריד.'); end if;
  select * into f from app.fairs where id = p_fair for update;
  if f.status <> 'draft' then perform app.need_live(f); end if;
  if not ((f.status = 'draft' and p_status = 'open') or (f.status = 'open' and p_status in ('closed', 'cancelled'))
          or (f.status = 'closed' and p_status in ('open', 'cancelled'))) then
    perform app.fail('אי אפשר לעבור למצב הזה.');
  end if;
  if p_status = 'open' then
    if length(trim(f.title)) = 0 or f.start_date is null or f.city = '' then perform app.fail('חסרים שם, תאריך או עיר.'); end if;
    if app.fair_over(f) then perform app.fail('התאריך של היריד כבר עבר.'); end if;
    if f.external_url = '' and not exists (select 1 from app.stall_types where fair_id = p_fair) then
      perform app.fail('צריך לפחות סוג דוכן אחד, או קישור להרשמה.');
    end if;
  end if;
  -- types that were filled in before choosing "only a link" would show prices that nobody promised
  if f.external_url <> '' then delete from app.stall_types where fair_id = p_fair; end if;
  perform set_config('app.status_change', 'on', true);
  update app.fairs set status = p_status, published_at = case when p_status = 'open' then coalesce(published_at, now()) else published_at end
    where id = p_fair returning * into f;
  perform set_config('app.status_change', 'off', true);
  if p_status = 'cancelled' then
    insert into app.messages (participation_id, side, kind)
      select id, 'producer', 'fair_cancelled' from app.participations where fair_id = p_fair and status in ('pending', 'approved');
  end if;
  return f;
end $$;

-- Saving the form may not change the status, the owner or the publish time, and a fair that was cancelled or is over
-- stays as it was. Whoever is in the fair hears about a new date, hours or place.
create function app.before_fair_update() returns trigger language plpgsql security definer set search_path = app, public as $$
begin
  if current_setting('app.status_change', true) is distinct from 'on' and auth.uid() is not null then
    new.status := old.status; new.published_at := old.published_at;
    if old.status <> 'draft' then
      perform app.need_live(old);
      if app.fair_over(new) then perform app.fail('התאריך של היריד כבר עבר.'); end if;
      if new.external_url <> '' and old.external_url = ''
         and exists (select 1 from app.participations where fair_id = old.id and status in ('pending', 'approved')) then
        perform app.fail('כבר יש דוכנים ביריד הזה, אז אי אפשר להפוך אותו לקישור בלבד.');
      end if;
    end if;
  end if;
  new.producer_id := old.producer_id; new.is_sample := old.is_sample; new.created_at := old.created_at;
  return new;
end $$;
create trigger fairs_guard before update on app.fairs for each row execute function app.before_fair_update();

-- The feeds sort by these times, so nobody writes their own
create function app.stamp() returns trigger language plpgsql as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then new.created_at := old.created_at; else new.created_at := now(); end if;
  if tg_table_name = 'fairs' then new.published_at := null; end if;
  return new;
end $$;
create trigger fairs_stamp before insert on app.fairs for each row execute function app.stamp();
create trigger stalls_stamp before insert or update on app.stalls for each row execute function app.stamp();

-- A role cannot be turned off while the other side is counting on it. A stall whose role is off leaves the producers' list.
create function app.before_role_change() returns trigger language plpgsql security definer set search_path = app, public as $$
begin
  if old.is_producer and not new.is_producer and exists (
    select 1 from app.fairs f join app.producers p on p.id = f.producer_id
    where p.owner_id = old.id and f.status in ('open', 'closed') and not app.fair_over(f)) then
    perform app.fail('יש לך יריד שפורסם ועוד לא היה, אז צד המפיק נשאר. כדי להוסיף דוכן בוחרים "גם וגם".');
  end if;
  if old.is_stall and not new.is_stall and exists (
    select 1 from app.participations x join app.stalls s on s.id = x.stall_id join app.fairs f on f.id = x.fair_id
    where s.owner_id = old.id and x.status in ('pending', 'approved') and f.status in ('open', 'closed') and not app.fair_over(f)) then
    perform app.fail('יש לך קשר עם יריד שעוד לא היה, אז צד הדוכן נשאר. כדי להוסיף הפקה בוחרים "גם וגם".');
  end if;
  update app.stalls set active = new.is_stall where owner_id = new.id and active <> new.is_stall;
  return new;
end $$;
create trigger profiles_guard before update on app.profiles for each row execute function app.before_role_change();

create function app.after_fair_update() returns trigger language plpgsql security definer set search_path = app, public as $$
declare changes jsonb := '[]';
begin
  if new.status not in ('open', 'closed') or app.fair_over(new) then return null; end if;
  if (new.start_date, new.end_date) is distinct from (old.start_date, old.end_date) then
    changes := changes || jsonb_build_object('field', 'date', 'from', jsonb_build_array(old.start_date, old.end_date), 'to', jsonb_build_array(new.start_date, new.end_date));
  end if;
  if (new.start_time, new.end_time) is distinct from (old.start_time, old.end_time) then
    changes := changes || jsonb_build_object('field', 'hours', 'from', jsonb_build_array(old.start_time, old.end_time), 'to', jsonb_build_array(new.start_time, new.end_time));
  end if;
  if (new.city, new.address) is distinct from (old.city, old.address) then
    changes := changes || jsonb_build_object('field', 'place', 'from', concat_ws(', ', nullif(old.address, ''), old.city), 'to', concat_ws(', ', nullif(new.address, ''), new.city));
  end if;
  if jsonb_array_length(changes) > 0 then
    insert into app.messages (participation_id, side, kind, data)
      select id, 'producer', 'fair_changed', jsonb_build_object('changes', changes)
      from app.participations where fair_id = new.id and status in ('pending', 'approved');
  end if;
  return null;
end $$;
create trigger fairs_tell after update on app.fairs for each row execute function app.after_fair_update();

-- A new price is told to whoever asked for that type and is still waiting. Approved stalls keep the price they were approved with.
create function app.after_type_price() returns trigger language plpgsql security definer set search_path = app, public as $$
begin
  if new.price is distinct from old.price and exists (
    select 1 from app.fairs f where f.id = new.fair_id and f.status in ('open', 'closed') and not app.fair_over(f)) then
    update app.participations set price = new.price where type_id = new.id and status = 'pending';
    insert into app.messages (participation_id, side, kind, data)
      select id, 'producer', 'fair_changed', jsonb_build_object('changes', jsonb_build_array(
        jsonb_build_object('field', 'price', 'from', old.price, 'to', new.price)))
      from app.participations where type_id = new.id and status = 'pending';
  end if;
  return null;
end $$;
create trigger types_tell after update of price on app.stall_types for each row execute function app.after_type_price();

-- ------------------------------------------------------------------ small reads that cross privacy lines on purpose
-- The stalls approved in a fair, for the "מי משתתף" block (names and logos only; stalls from outside the app never appear)
create function app.fair_participants(p_fair bigint) returns table (stall_id bigint, name text, logo text, categories text[], category_other text)
language sql stable security definer set search_path = app, public as $$
  select s.id, s.name, s.logo, s.categories, s.category_other
  from app.participations p join app.stalls s on s.id = p.stall_id
  where p.fair_id = p_fair and p.status = 'approved' and app.is_member()
    and (app.runs_fair(p_fair) or (app.fair_is_public(p_fair) and app.shows_block(p_fair, 'participants')))
  order by p.updated_at;
$$;

-- The fairs a stall took part in, for its profile
create function app.stall_history(p_stall bigint) returns table (fair_id bigint, title text, city text, start_date date, end_date date, cover text)
language sql stable security definer set search_path = app, public as $$
  select f.id, f.title, f.city, f.start_date, f.end_date, f.cover
  from app.participations p join app.fairs f on f.id = p.fair_id
  where p.stall_id = p_stall and p.status = 'approved' and f.status in ('open', 'closed')
    and coalesce(f.end_date, f.start_date) < app.today() and app.is_member()
  order by f.start_date desc;
$$;

-- One row per conversation on the caller's side: the last message, how many are unread, and what changed in the fair
-- since this stall asked or was invited: one line per field, from what it knew then to what is true now
create function app.inbox(p_side text)
returns table (participation_id bigint, side text, kind text, body text, data jsonb, created_at timestamptz, unread bigint,
               changes jsonb, changed_at timestamptz)
language sql stable security definer set search_path = app, public as $$
  with mine as (
    select p.id, case when p_side = 'stall' then p.stall_read_at else p.producer_read_at end as read_at
    from app.participations p join app.fairs f on f.id = p.fair_id
    where app.is_member() and ((p_side = 'stall' and p.stall_id = app.my_stall_id())
                            or (p_side = 'producer' and f.producer_id = app.my_producer_id()))
  )
  select mine.id, l.side, l.kind, l.body, l.data, l.created_at,
         (select count(*) from app.messages m where m.participation_id = mine.id and m.side <> p_side and m.created_at > mine.read_at),
         c.changes, c.changed_at
  from mine
  join lateral (select * from app.messages m where m.participation_id = mine.id order by m.id desc limit 1) l on true
  left join lateral (
    select jsonb_agg(jsonb_build_object('field', z.field, 'from', z.was, 'to', z.is_now) order by z.changed_at) as changes, max(z.changed_at) as changed_at
    from (
      select x ->> 'field' as field, (array_agg(x -> 'from' order by m.id))[1] as was, (array_agg(x -> 'to' order by m.id desc))[1] as is_now,
             max(m.created_at) as changed_at
      from app.messages m cross join jsonb_array_elements(m.data -> 'changes') x
      where m.participation_id = mine.id and m.kind = 'fair_changed'
        and m.id > coalesce((select max(r.id) from app.messages r where r.participation_id = mine.id and r.kind in ('requested', 'invited')), 0)
      group by 1) z
    where z.was is distinct from z.is_now) c on true
  order by l.id desc;
$$;

-- Saves the map and renames the spots. A spot where somebody stands is emptied first, on purpose: a map saved from an old
-- screen must not throw out stalls, and a stall added by hand exists nowhere else.
create function app.save_map(p_fair bigint, p_layout jsonb) returns void
language plpgsql security definer set search_path = app, public as $$
declare taken text;
begin
  if not app.is_member() or not app.runs_fair(p_fair) then perform app.fail('רק המפיק יכול לערוך את המפה.'); end if;
  if jsonb_typeof(p_layout -> 'spots') is distinct from 'array' or jsonb_typeof(p_layout -> 'areas') is distinct from 'array'
     or jsonb_array_length(p_layout -> 'spots') > 500 then perform app.fail('המפה לא תקינה.'); end if;
  perform 1 from app.fairs where id = p_fair for no key update;
  select string_agg(a.label, ', ' order by a.label) into taken from app.map_assignments a where a.fair_id = p_fair
    and not exists (select 1 from jsonb_array_elements(p_layout -> 'spots') s where s ->> 'id' = a.spot_id);
  if taken is not null then perform app.fail('במקום ' || taken || ' עומד דוכן. קודם מפנים את המקום, ואז מוחקים אותו.'); end if;
  insert into app.fair_maps (fair_id, layout) values (p_fair, p_layout) on conflict (fair_id) do update set layout = excluded.layout;
  update app.map_assignments a set label = left(s ->> 'label', 20) from jsonb_array_elements(p_layout -> 'spots') s
    where a.fair_id = p_fair and s ->> 'id' = a.spot_id;
end $$;

-- Puts a stall on a spot: an approved one (p_id), which leaves the spot it had, or one from outside the app (p_manual),
-- whose details can be saved again. Somebody else's spot is never taken over.
create function app.assign_spot(p_fair bigint, p_spot text, p_id bigint default null, p_manual jsonb default null) returns void
language plpgsql security definer set search_path = app, public as $$
declare f app.fairs; here app.map_assignments; name text;
begin
  if not app.is_member() or not app.runs_fair(p_fair) then perform app.fail('רק המפיק יכול לערוך את המפה.'); end if;
  if (p_id is null) = (p_manual is null) then perform app.fail('צריך לבחור דוכן אחד.'); end if;
  select * into f from app.fairs where id = p_fair for no key update;
  if f.status = 'cancelled' then perform app.fail('היריד בוטל.'); end if;
  if p_id is not null and not exists (select 1 from app.participations where id = p_id and fair_id = p_fair and status = 'approved') then
    perform app.fail('הדוכן כבר לא מאושר ליריד הזה.');
  end if;
  select s ->> 'label' into name from app.fair_maps m, jsonb_array_elements(m.layout -> 'spots') s where m.fair_id = p_fair and s ->> 'id' = p_spot;
  if name is null then perform app.fail('המקום הזה כבר לא במפה.'); end if;
  select * into here from app.map_assignments where fair_id = p_fair and spot_id = p_spot;
  if here.spot_id is not null and (p_manual is null or here.manual is null) then
    if here.participation_id = p_id then return; end if;
    perform app.fail('המקום הזה כבר תפוס.');
  end if;
  delete from app.map_assignments where participation_id = p_id;
  insert into app.map_assignments (fair_id, spot_id, label, participation_id, manual) values (p_fair, p_spot, left(name, 20), p_id, p_manual)
    on conflict (fair_id, spot_id) do update set manual = excluded.manual;
end $$;

-- Records the visit and returns the moment "חדש" is measured from: the end of the previous visit.
-- Two opens within an hour are the same visit, so a refresh does not wipe the badges.
create function app.touch_visit() returns timestamptz language plpgsql security definer set search_path = app, public as $$
declare since timestamptz;
begin
  update app.profiles set new_since = case when last_seen_at < now() - interval '1 hour' then last_seen_at else new_since end,
    last_seen_at = now() where id = auth.uid() returning new_since into since;
  return since;
end $$;

revoke all on all functions in schema app from public, anon;
grant execute on function
  app.is_member(), app.today(), app.my_stall_id(), app.my_producer_id(), app.runs_fair(bigint), app.fair_is_public(bigint),
  app.approved_in_fair(bigint), app.approved_stall_of_mine(bigint), app.approved_by_producer(bigint), app.side_of(bigint),
  app.shows_block(bigint, text), app.request_join(bigint, bigint, jsonb, text[], text), app.invite_stall(bigint, bigint, text),
  app.answer(bigint, boolean), app.cancel(bigint, text), app.set_payment(bigint, text), app.send_message(bigint, text),
  app.mark_read(bigint), app.set_fair_status(bigint, text), app.fair_participants(bigint), app.stall_history(bigint), app.touch_visit(),
  app.inbox(text), app.save_map(bigint, jsonb), app.assign_spot(bigint, text, bigint, jsonb), app.clean(text[], int, int)
  to authenticated;
grant execute on all functions in schema app to service_role;

-- ------------------------------------------------------------------ live updates
do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
alter publication supabase_realtime add table app.messages;

-- ------------------------------------------------------------------ photos: one public bucket, a folder per user (same bucket as the old site)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stall-photos', 'stall-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'upload own photos') then
    create policy "upload own photos" on storage.objects for insert to authenticated
      with check (bucket_id = 'stall-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'delete own photos') then
    create policy "delete own photos" on storage.objects for delete to authenticated
      using (bucket_id = 'stall-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'read own photos') then
    create policy "read own photos" on storage.objects for select to authenticated
      using (bucket_id = 'stall-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;
