begin;
-- Preserve the original sequence position. New codes have a date and at least six digits.
create sequence if not exists public.order_codes as bigint minvalue 0 start 1;
alter sequence public.order_codes as bigint no maxvalue no cycle;
grant usage on sequence public.order_codes to service_role;
create or replace function public.next_order_code(p_when timestamptz) returns text language plpgsql as $$
declare n text:=nextval('public.order_codes')::text;
begin
 return '#NP-'||to_char(p_when at time zone 'Asia/Bangkok','YYYYMMDD')||'-'||lpad(n,greatest(6,length(n)),'0');
end $$;
create or replace function public.release_expired_orders() returns int language plpgsql as $$
declare released int;
begin
 -- The guarded transition wins once, even if several workers run concurrently.
 with expired as (
 update public.orders set status='cancelled'
 where current_attempt is null and slip_image_url is null and status='pending_payment' and expires_at <= clock_timestamp()
 returning bag_id,quantity
 ), totals as (select bag_id,sum(quantity) qty from expired group by bag_id),
 restored as (
 update public.surprise_bags b set quantity_available=b.quantity_available+t.qty
 from totals t where b.id=t.bag_id returning b.id
 )
 select count(*) into released from expired;
 return released;
end $$;


create or replace function public.reserve_surprise_bag(p_user_id uuid,p_bag_id uuid,p_quantity int)
returns uuid language plpgsql as $$
declare b public.surprise_bags; oid uuid; owner uuid; checked_at timestamptz;
begin
 if p_quantity is null or p_quantity not between 1 and 2 then raise exception 'INVALID_QUANTITY'; end if;
 select * into b from public.surprise_bags where id=p_bag_id for update;
 if not found or b.quantity_available<p_quantity then raise exception 'LOW_STOCK'; end if;
 select owner_id into owner from public.stores where id=b.store_id and is_active for share;
 if not found then raise exception 'STORE_CLOSED'; end if;
 if owner=p_user_id then raise exception 'OWN_STORE'; end if;
 checked_at:=clock_timestamp();
 if not public.booking_open(b,checked_at) then raise exception 'PICKUP_CLOSED'; end if;
 update public.surprise_bags set quantity_available=quantity_available-p_quantity where id=b.id;
 insert into public.orders(order_code,user_id,bag_id,store_id,quantity,total_price,original_total,status,expires_at,pickup_date,pickup_start_time,pickup_end_time)
 values(public.next_order_code(checked_at),p_user_id,b.id,b.store_id,p_quantity,b.discount_price*p_quantity,b.original_price*p_quantity,
 'pending_payment',least(checked_at+interval '5 minutes',(b.pickup_date+b.pickup_end_time) at time zone 'Asia/Bangkok'),
 b.pickup_date,b.pickup_start_time,b.pickup_end_time) returning id into oid;
 return oid;
end $$;

create or replace function public.reservation_shop(p_bag uuid)
returns uuid language sql stable as $$
 select s.owner_id from public.stores s join public.surprise_bags b on b.store_id=s.id
 where b.id=p_bag and s.is_active and public.booking_open(b,statement_timestamp())
$$;
revoke execute on function public.reservation_shop from public,anon,authenticated;
grant execute on function public.reservation_shop to service_role;

create or replace function public.reserve_once(p_user_id uuid,p_bag_id uuid,p_quantity int,p_request uuid)
returns uuid language plpgsql as $$
declare oid uuid;
begin
 if p_request is null then raise exception 'MISSING_REQUEST'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select id into oid from public.orders where user_id=p_user_id and request_id=p_request;
 if found then return oid; end if;
 oid:=public.reserve_surprise_bag(p_user_id,p_bag_id,p_quantity);
 update public.orders set request_id=p_request where id=oid;
 return oid;
end $$;

create or replace function public.payment_allowed(o public.orders,ts timestamptz) returns boolean language sql stable as $$
 select o.status in ('pending_payment','slip_rejected') and o.expires_at>ts
 and (o.pickup_date+o.pickup_end_time) at time zone 'Asia/Bangkok'>ts
 and not exists(select 1 from public.stores where id=o.store_id and owner_id=o.user_id)
$$;
create or replace function public.checkout_state(p_actor uuid,p_order uuid) returns jsonb language sql as $$
 select jsonb_build_object('total',total_price,'status',status,'attempt',current_attempt,
 'allowed',public.payment_allowed(o,clock_timestamp()),'now',clock_timestamp(),'expires',expires_at)
 from public.orders o where id=p_order and user_id=p_actor
$$;

create or replace function public.submit_evidence(p_actor uuid,p_order uuid,p_path text,p_prior uuid)
returns boolean language plpgsql as $$
declare o public.orders; aid uuid;
begin
 select * into o from public.orders where id=p_order and user_id=p_actor for update;
 if not found or not public.payment_allowed(o,clock_timestamp()) or o.current_attempt is distinct from p_prior
 or nullif(btrim(p_path),'') is null then return false; end if;
 insert into public.slip_attempts(order_id,storage_path,submitted_by) values(o.id,p_path,p_actor) returning id into aid;
 update public.orders set current_attempt=aid,slip_image_url=p_path,status='slip_submitted',rejection_reason=null where id=o.id;
 return true;
end $$;
create or replace function public.attach_slip(p_actor uuid,p_order uuid,p_path text) returns boolean language sql as $$
 select public.submit_evidence(p_actor,p_order,p_path,null)
$$;

create or replace function public.review_slip(p_actor uuid,p_order uuid,p_attempt uuid,p_approve boolean,p_reason text)
returns boolean language plpgsql as $$
declare o public.orders; ts timestamptz;
begin
 select * into o from public.orders where id=p_order for update;
 if not found or o.status<>'slip_submitted' or o.user_id=p_actor or o.current_attempt is distinct from p_attempt
 or p_approve is null or (not p_approve and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)) then return false; end if;
 perform 1 from public.stores s join public.users u on u.id=s.owner_id
 where s.id=o.store_id and u.id=p_actor and u.role='merchant' for share;
 if not found then return false; end if;
 ts:=clock_timestamp();
 update public.slip_attempts set reviewed_by=p_actor,reviewed_at=ts,
 decision=case when p_approve then 'approved' else 'rejected' end,
 reason=case when not p_approve then btrim(p_reason) end
 where order_id=o.id and id=p_attempt and decision is null;
 if not found then return false; end if;
 if p_approve then
  update public.orders set status='paid',payment_verified_at=ts,payment_verified_by=p_actor where id=o.id;
 else
  update public.orders set status='slip_rejected',rejection_reason=btrim(p_reason),
  expires_at=least(ts+interval '5 minutes',(pickup_date+pickup_end_time) at time zone 'Asia/Bangkok') where id=o.id;
 end if;
 return true;
end $$;
-- Legacy requests may only act on the original submission, never a later retry.
create or replace function public.verify_payment(p_actor uuid,p_order uuid)
returns boolean language sql as $$
 select coalesce((select public.review_slip(p_actor,o.id,o.current_attempt,true,null)
 from public.orders o where o.id=p_order and not exists(select from public.slip_attempts where order_id=o.id and decision='rejected')),false)
$$;

-- Manual reconciliation only after evidence and incoming payments have been checked.
create or replace function public.resolve_unpaid(p_actor uuid,p_order uuid,p_attempt uuid,p_reason text)
returns boolean language plpgsql as $$
declare o public.orders;
begin
 if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500
 or not exists(select 1 from public.users where id=p_actor and role='admin') then return false; end if;
 select * into o from public.orders where id=p_order for update;
 if not found or o.user_id=p_actor or o.current_attempt is distinct from p_attempt
 or not (o.status in ('slip_rejected','slip_submitted') or
 (o.status='pending_payment' and exists(select from public.stores where id=o.store_id and owner_id=o.user_id)))
 then return false; end if;
 update public.slip_attempts set decision='unpaid',reviewed_by=p_actor,reviewed_at=clock_timestamp(),reason=btrim(p_reason)
 where id=p_attempt and decision is null;
 update public.orders set status='cancelled',resolution_note=btrim(p_reason),resolved_by=p_actor,resolved_at=clock_timestamp() where id=o.id;
 update public.surprise_bags set quantity_available=quantity_available+o.quantity where id=o.bag_id;
 return true;
end $$;
create or replace function public.slip_path(p_actor uuid,p_order uuid,p_attempt uuid)
returns text language sql stable as $$
 select a.storage_path from public.slip_attempts a join public.orders o on o.id=a.order_id
 join public.stores s on s.id=o.store_id join public.users u on u.id=p_actor
 where a.id=p_attempt and o.id=p_order and (u.role='admin' or
 (u.role='merchant' and s.owner_id=p_actor and o.user_id<>p_actor and o.current_attempt=a.id))
$$;
create or replace function public.attempt_log(p_actor uuid,p_order uuid)
returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(to_jsonb(a)-'storage_path' order by submitted_at desc),'[]'::jsonb)
 from public.slip_attempts a where order_id=p_order and exists(select from public.users where id=p_actor and role='admin')
$$;
revoke execute on function public.next_order_code,public.release_expired_orders,public.reserve_surprise_bag,public.reserve_once,public.payment_allowed,public.checkout_state,public.submit_evidence,public.attach_slip,public.review_slip,public.verify_payment,public.resolve_unpaid,public.slip_path,public.attempt_log from public,anon,authenticated;
grant execute on function public.next_order_code,public.release_expired_orders,public.reserve_surprise_bag,public.reserve_once,public.payment_allowed,public.checkout_state,public.submit_evidence,public.attach_slip,public.review_slip,public.verify_payment,public.resolve_unpaid,public.slip_path,public.attempt_log to service_role;
commit;
