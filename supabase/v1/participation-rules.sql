-- Who may change what in a participation. RLS lets both sides update the row; this trigger limits the fields:
--   * nobody moves a participation to another fair, business or initiator
--   * only the organizer changes payment; only the business changes its stall for the fair
--   * whoever did not start it answers it (pending -> approved / declined); either side may cancel later
-- Rows changed without a signed-in user (SQL editor, seed scripts) are not checked.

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
  if (new.stall_width_m is distinct from old.stall_width_m
      or new.stall_depth_m is distinct from old.stall_depth_m
      or new.needs_power is distinct from old.needs_power) and not is_biz then
    raise exception 'only the business changes its stall';
  end if;
  if new.status <> old.status then
    if new.status = 'cancelled' then
      null; -- either side may pull out
    elsif old.status = 'pending' and new.status in ('approved', 'declined') then
      if (old.initiated_by = 'business' and not is_org) or (old.initiated_by = 'producer' and not is_biz) then
        raise exception 'only the side that was asked answers the request';
      end if;
    elsif old.status = 'approved' and new.status = 'declined' and is_org then
      null; -- the organizer may remove an approved stall
    else
      raise exception 'status change % -> % not allowed', old.status, new.status;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists participation_rules on public.participations;
create trigger participation_rules before update on public.participations
  for each row execute function public.check_participation_update();

select 'ok' as participation_rules;
