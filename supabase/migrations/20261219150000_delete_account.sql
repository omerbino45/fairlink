-- Deleting an account, from the settings screen.
--
-- Everything the person has goes with the account: the tables already cascade from auth.users. What is added here:
--   1. A producer whose fair is published and not over cancels it first, so that the stalls in it are told.
--   2. The pictures go first, through the storage service (deleting their rows here would leave the files behind).
--      The account is not deleted while one of them is left.
--   3. Whoever counted on the person is told, in a notice that does not depend on the deleted rows.

-- ------------------------------------------------------------------ notices
-- What is left to tell one side after the other side's account, and the conversation with it, are gone.
create table app.notices (
  id          bigint generated always as identity primary key,
  producer_id bigint references app.producers (id) on delete cascade,  -- who reads it: a producer or a stall
  stall_id    bigint references app.stalls (id) on delete cascade,
  fair_id     bigint references app.fairs (id) on delete cascade,      -- the producer's own fair; null when the fair is gone too
  kind        text not null check (kind in ('stall_left', 'fair_gone')),
  data        jsonb not null default '{}',                             -- only what the reader needs, copied before the deletion
  read_at     timestamptz,
  created_at  timestamptz not null default clock_timestamp(),
  check ((producer_id is null) <> (stall_id is null))
);
create index notices_producer_idx on app.notices (producer_id);
create index notices_stall_idx on app.notices (stall_id);

alter table app.notices enable row level security;
create policy read_notices on app.notices for select to authenticated
  using (app.is_member() and (producer_id = app.my_producer_id() or stall_id = app.my_stall_id()));
revoke all on app.notices from public, anon, authenticated;
grant select on app.notices to authenticated;
grant all on app.notices to service_role;
alter publication supabase_realtime add table app.notices;

-- As before, one row per conversation, and now also one per notice: those have no participation_id, and the producer's
-- have the fair in `data`.
create or replace function app.inbox(p_side text)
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
  union all
  select null, case n.kind when 'stall_left' then 'stall' else 'producer' end, n.kind, '', n.data || jsonb_build_object('fairId', n.fair_id), n.created_at,
         (n.read_at is null)::int, null, null
  from app.notices n
  where app.is_member() and ((p_side = 'stall' and n.stall_id = app.my_stall_id())
                          or (p_side = 'producer' and n.producer_id = app.my_producer_id()))
  order by 6 desc;
$$;

create function app.mark_notices_read(p_side text) returns void
language sql security definer set search_path = app, public as $$
  update app.notices set read_at = clock_timestamp()
  where read_at is null and app.is_member() and ((p_side = 'stall' and stall_id = app.my_stall_id())
                                              or (p_side = 'producer' and producer_id = app.my_producer_id()));
$$;

-- ------------------------------------------------------------------ the deletion
-- Asked before the pictures are deleted, and again by delete_account()
create function app.check_delete_account() returns void language plpgsql stable security definer set search_path = app, public as $$
declare names text;
begin
  if not app.is_member() then perform app.fail('צריך להתחבר כדי למחוק חשבון.'); end if;
  select string_agg('"' || f.title || '"', ', ' order by f.start_date, f.id) into names from app.fairs f
    where f.producer_id = app.my_producer_id() and f.status in ('open', 'closed') and not app.fair_over(f);
  if names is not null then perform app.fail('קודם צריך לבטל את מה שפורסם ועוד לא הסתיים: ' || names || '.'); end if;
end $$;

create function app.delete_account() returns void language plpgsql security definer set search_path = app, public as $$
declare me uuid := auth.uid(); my_stall bigint := app.my_stall_id(); my_producer bigint := app.my_producer_id();
begin
  -- The fairs are locked first, as in every other action: an approval at this moment is either already here, or finds nobody
  perform 1 from app.fairs f
    where f.producer_id = my_producer or f.id in (select fair_id from app.participations where stall_id = my_stall)
    order by f.id for no key update;
  perform app.check_delete_account();
  if exists (select 1 from storage.objects where bucket_id = 'stall-photos' and starts_with(name, me::text || '/')) then
    perform app.fail('לא כל התמונות נמחקו, אז החשבון עוד קיים. נסו שוב.');
  end if;

  -- An approved stall leaves a fair that did not happen yet. Its spot on the map is freed with the participation.
  insert into app.notices (producer_id, fair_id, kind, data)
    select f.producer_id, f.id, 'stall_left', jsonb_build_object('name', s.name, 'fair', f.title, 'spot', a.label, 'price', p.price, 'payment', p.payment)
    from app.participations p
    join app.fairs f on f.id = p.fair_id
    join app.stalls s on s.id = p.stall_id
    left join app.map_assignments a on a.participation_id = p.id
    where p.stall_id = my_stall and p.status = 'approved' and f.status in ('open', 'closed') and not app.fair_over(f);

  -- A fair that was cancelled before its date disappears together with the message that said so. Whoever was in it keeps
  -- the news, and whoever has already read it is not told twice.
  insert into app.notices (stall_id, kind, data, read_at)
    select p.stall_id, 'fair_gone', jsonb_build_object('fair', f.title, 'date', f.start_date), case when p.stall_read_at >= m.created_at then p.stall_read_at end
    from app.fairs f
    join app.participations p on p.fair_id = f.id
    join app.messages m on m.participation_id = p.id and m.kind = 'fair_cancelled'
    where f.producer_id = my_producer and f.status = 'cancelled' and not app.fair_over(f);

  -- The sign-in log keeps the email address of whoever signed in
  if has_table_privilege('auth.audit_log_entries', 'delete') then
    delete from auth.audit_log_entries where payload ->> 'actor_id' = me::text or payload -> 'traits' ->> 'user_id' = me::text;
  end if;
  delete from auth.users where id = me;
end $$;

revoke all on function app.mark_notices_read(text), app.check_delete_account(), app.delete_account() from public, anon;
grant execute on function app.mark_notices_read(text), app.check_delete_account(), app.delete_account() to authenticated, service_role;
