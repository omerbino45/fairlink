-- Two refusals that people meet when the other side was faster now say what happened. Nothing else in these functions changed.

-- The app always asks for a reason after an approval, so whoever comes here without one still saw the request as waiting.
create or replace function app.cancel(p_id bigint, p_reason text default '') returns app.participations
language plpgsql security definer set search_path = app, public as $$
declare p app.participations; me text := app.side_of(p_id); r text := trim(coalesce(p_reason, ''));
begin
  if not app.is_member() or me is null then perform app.fail('אין גישה לבקשה הזאת.'); end if;
  perform app.need_live(app.lock_fair_of(p_id));
  select * into p from app.participations where id = p_id for update;
  if p.status = 'pending' and p.initiated_by <> me then perform app.fail('אפשר לאשר או לדחות, לא לבטל.'); end if;
  if p.status not in ('pending', 'approved') then perform app.fail('הבקשה כבר סגורה.'); end if;
  if p.status = 'approved' and r = '' then perform app.fail('ההשתתפות כבר אושרה, אז צריך לכתוב סיבה לביטול.'); end if;
  delete from app.map_assignments where participation_id = p_id;
  update app.participations set status = 'cancelled', ended_by = me, reason = r, updated_at = now() where id = p_id returning * into p;
  perform app.log_event(p_id, me, 'cancelled', jsonb_build_object('reason', r));
  return p;
end $$;

create or replace function app.set_payment(p_id bigint, p_payment text) returns app.participations
language plpgsql security definer set search_path = app, public as $$
declare p app.participations; me text := app.side_of(p_id);
begin
  if not app.is_member() or me is null then perform app.fail('אין גישה לבקשה הזאת.'); end if;
  select * into p from app.participations where id = p_id for update;
  if p.status = 'cancelled' then perform app.fail('ההשתתפות בוטלה בינתיים.'); end if;
  if p.status <> 'approved' then perform app.fail('אפשר לעדכן תשלום רק אחרי אישור.'); end if;
  if coalesce(p.price, 0) = 0 then perform app.fail('הדוכן הזה בחינם.'); end if;
  if me = 'stall' and (p.payment = 'unpaid' and p_payment = 'reported') is not true then perform app.fail('רק המפיק מאשר תשלום.'); end if;
  if me = 'producer' and (p_payment in ('paid', 'unpaid')) is not true then perform app.fail('עדכון תשלום לא תקין.'); end if;
  if p.payment = p_payment then return p; end if;
  update app.participations set payment = p_payment, updated_at = now() where id = p_id returning * into p;
  perform app.log_event(p_id, me, case p_payment when 'reported' then 'paid_reported' else p_payment end, jsonb_build_object('price', p.price));
  return p;
end $$;
