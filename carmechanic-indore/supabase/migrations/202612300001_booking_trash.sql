-- Owner can delete a booking. Delete moves it to "Deleted", where it can be
-- restored; only a booking already there can be removed for good.
-- Adds one empty column; changes no existing record. The earlier admin page
-- keeps working after this runs, so run it BEFORE publishing the new page.
begin;
alter table public.bookings add column deleted_at timestamptz;

create or replace view public.admin_bookings with(security_invoker=true) as
select b.id,b.request_id,b.reference,b.customer_id,b.vehicle_id,b.name,b.mobile,b.make,b.model,b.registration,b.year,b.fuel,
 b.services,b.notes,b.source,b.contact_method,b.preferred_date,b.preferred_time,b.pickup,b.address,b.pin,b.estimate_text,
 b.status,b.request_payload,b.version,b.created_at,b.updated_at,
 (select j.id from public.jobs j where j.booking_id=b.id) job_id,
 concat_ws(' ',b.reference,b.name,b.mobile,b.model,b.registration) search_text,
 b.deleted_at
from public.bookings b;

create function public.delete_booking(p_id uuid,p_version integer) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; begin
  perform private.require_owner();
  select * into b from public.bookings where id=p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.deleted_at is not null then return b.id; end if;
  if b.version is distinct from p_version then raise exception 'Record changed. Reload before saving.'; end if;
  if exists(select 1 from public.jobs where booking_id=b.id) then
    raise exception 'This booking has a job card, so it cannot be deleted. Cancel it instead.'; end if;
  update public.bookings set deleted_at=now() where id=b.id;
  insert into public.audit_events(actor,entity,entity_id,action,details)
  values(auth.uid(),'bookings',b.id::text,'TRASH',jsonb_build_object('reference',b.reference));
  return b.id;
end; $$;

create function public.restore_booking(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; begin
  perform private.require_owner();
  select * into b from public.bookings where id=p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.deleted_at is null then return b.id; end if;
  update public.bookings set deleted_at=null where id=b.id;
  insert into public.audit_events(actor,entity,entity_id,action,details)
  values(auth.uid(),'bookings',b.id::text,'RESTORE',jsonb_build_object('reference',b.reference));
  return b.id;
end; $$;

create function public.purge_booking(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; begin
  perform private.require_owner();
  select * into b from public.bookings where id=p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.deleted_at is null then raise exception 'Delete this booking before removing it for good.'; end if;
  delete from public.bookings where id=b.id;
  -- The history keeps the booking number only, never the customer's details.
  insert into public.audit_events(actor,entity,entity_id,action,details)
  values(auth.uid(),'bookings',b.id::text,'PURGE',jsonb_build_object('reference',b.reference));
  return b.id;
end; $$;
revoke all on function public.delete_booking(uuid,integer),public.restore_booking(uuid),public.purge_booking(uuid) from public,anon;
grant execute on function public.delete_booking(uuid,integer),public.restore_booking(uuid),public.purge_booking(uuid) to authenticated;

-- A deleted booking cannot become a job card (covers a second open tab).
create function private.check_job_booking() returns trigger language plpgsql set search_path='' as $$ begin
  if new.booking_id is not null and exists(select 1 from public.bookings where id=new.booking_id and deleted_at is not null) then
    raise exception 'Restore this booking before creating a job card.'; end if;
  return new;
end; $$;
revoke all on function private.check_job_booking() from public;
create trigger check_job_booking before insert or update of booking_id on public.jobs for each row execute function private.check_job_booking();

create or replace function public.admin_summary() returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Kolkata')::date; begin
  perform private.require_owner();
  return jsonb_build_object(
    'customers',(select count(*) from public.customers where not archived),
    'new_bookings',(select count(*) from public.bookings where status='new' and deleted_at is null),
    'active_jobs',(select count(*) from public.jobs where status not in ('delivered','cancelled')),
    'collected_today',(select coalesce(sum(amount_paise),0) from public.payments where voided_at is null and paid_on=today),
    'collected_month',(select coalesce(sum(amount_paise),0) from public.payments where voided_at is null and paid_on>=date_trunc('month',today)::date and paid_on<=today),
    'outstanding',(select coalesce(sum(due_paise),0) from public.admin_invoices where status='issued'),
    'today',today);
end; $$;
commit;
