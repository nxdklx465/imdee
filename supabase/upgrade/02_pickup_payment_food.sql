-- Existing installations only. Run once after 01 and before restarting the app.
begin;
alter table public.surprise_bags
 add column pickup_date date,
 add column allergens text,
 add column best_before date,
 add column storage_instructions text;
-- Historical data lacks a reliable pickup date and food information.
-- Preserve history for order lookup; never infer that an old bag is safe to sell.
update public.surprise_bags set pickup_date=(updated_at at time zone 'Asia/Bangkok')::date;
alter table public.surprise_bags
 alter column pickup_date set default (now() at time zone 'Asia/Bangkok')::date,
 alter column pickup_date set not null,
 -- Legacy rows can still receive stock restored by a timeout or cancellation.
 add constraint food_details_required check (
 (allergens is null and best_before is null and storage_instructions is null) or (
 allergens is not null and allergens ~ '[^[:space:]]' and best_before is not null and best_before >= pickup_date
 and storage_instructions is not null and storage_instructions ~ '[^[:space:]]'
 ));

alter table public.orders
 add column payment_verified_at timestamptz,
 add column payment_verified_by uuid references public.users;
-- Old paid rows had only an uploaded image. Keep completed orders unchanged.
update public.orders set status='slip_submitted' where status='paid';
alter table public.orders add constraint verified_payment check(status<>'paid' or
 (payment_verified_at is not null and payment_verified_by is not null and slip_image_url is not null));

drop policy active_bags on public.surprise_bags;
-- The end of the local pickup window is exclusive. Stock never rolls into tomorrow.
create or replace function public.booking_open(b public.surprise_bags, at_time timestamptz)
returns boolean language sql stable as $$
 select coalesce(
   b.pickup_date = (at_time at time zone 'Asia/Bangkok')::date
   and (at_time at time zone 'Asia/Bangkok') < b.pickup_date + b.pickup_end_time
   and b.best_before >= b.pickup_date
   and b.allergens ~ '[^[:space:]]' and b.storage_instructions ~ '[^[:space:]]', false)
$$;
grant execute on function public.booking_open to anon,authenticated,service_role;
create policy active_bags on public.surprise_bags for select to anon,authenticated
 using(public.booking_open(surprise_bags,statement_timestamp()) and exists(select from public.stores s where s.id=store_id and s.is_active));

create or replace function public.app_snapshot(p_actor uuid) returns jsonb language sql stable as $$
with me as (select * from public.users where id=p_actor),
mine as (select o.* from public.orders o,me m where o.user_id=m.id or m.role='admin'
 or (m.role='merchant' and exists(select from public.stores s where s.id=o.store_id and s.owner_id=m.id))),
visible as (select s.* from public.stores s,me m where s.is_active or m.role='admin' or s.owner_id=m.id or s.id in(select store_id from mine))
select jsonb_build_object(
 'user',to_jsonb(m),
 'stores',array(select to_jsonb(s) from visible s order by s.id),
 'bags',array(select to_jsonb(b) from public.surprise_bags b join visible s on s.id=b.store_id
   where public.booking_open(b,statement_timestamp()) or s.owner_id=m.id or m.role='admin' or b.id in(select bag_id from mine)
   order by b.id),
 'orders',array(select to_jsonb(o)||jsonb_build_object('customer',u.display_name) from mine o join public.users u on u.id=o.user_id order by o.created_at desc),
 'owners',array(select jsonb_build_object('id',u.id,'display_name',u.display_name) from public.users u where u.role='merchant' and m.role='admin')
) from me m
$$;

create or replace function public.release_expired_orders() returns int language plpgsql as $$
declare released int;
begin
 -- The guarded transition wins once, even if several workers run concurrently.
 with expired as (
 update public.orders set status='cancelled'
 where status='pending_payment' and expires_at <= clock_timestamp()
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
declare b public.surprise_bags; oid uuid; code text; checked_at timestamptz;
begin
 if p_quantity is null or p_quantity not between 1 and 2 then raise exception 'INVALID_QUANTITY'; end if;
 select * into b from public.surprise_bags where id=p_bag_id for update;
 if not found or b.quantity_available<p_quantity then raise exception 'LOW_STOCK'; end if;
 perform 1 from public.stores where id=b.store_id and is_active for share;
 if not found then raise exception 'STORE_CLOSED'; end if;
 checked_at:=clock_timestamp();
 if not public.booking_open(b,checked_at) then raise exception 'PICKUP_CLOSED'; end if;
 update public.surprise_bags set quantity_available=quantity_available-p_quantity where id=b.id;
 code:='#NP-'||lpad(nextval('public.order_codes')::text,4,'0');
 insert into public.orders(order_code,user_id,bag_id,store_id,quantity,total_price,original_total,status,expires_at)
 values(code,p_user_id,b.id,b.store_id,p_quantity,b.discount_price*p_quantity,b.original_price*p_quantity,
 'pending_payment',least(checked_at+interval '5 minutes',
 (b.pickup_date+b.pickup_end_time) at time zone 'Asia/Bangkok')) returning id into oid;
 return oid;
end $$;

create or replace function public.attach_slip(p_actor uuid,p_order uuid,p_path text) returns boolean language plpgsql as $$
begin
 perform 1 from public.orders where id=p_order and user_id=p_actor for update;
 update public.orders set slip_image_url=p_path,status='slip_submitted'
 where id=p_order and user_id=p_actor and status='pending_payment' and expires_at>clock_timestamp()
 and nullif(btrim(p_path),'') is not null;
 return found;
end $$;
create or replace function public.verify_payment(p_actor uuid,p_order uuid)
returns boolean language plpgsql as $$
begin
 update public.orders o
 set status='paid',payment_verified_at=clock_timestamp(),payment_verified_by=p_actor
 from public.stores s join public.users u on u.id=s.owner_id
 where o.id=p_order and o.status='slip_submitted' and o.slip_image_url is not null
 and o.store_id=s.id and u.id=p_actor and u.role='merchant' and o.user_id<>p_actor;
 return found;
end $$;
revoke execute on function public.verify_payment from public,anon,authenticated;
grant execute on function public.verify_payment to service_role;
revoke execute on function public.reserve_surprise_bag,public.release_expired_orders,public.attach_slip from public,anon,authenticated;
grant execute on function public.reserve_surprise_bag,public.release_expired_orders,public.attach_slip to service_role;

create or replace function public.complete_pickup(p_actor uuid,p_order uuid) returns boolean language plpgsql as $$
declare item public.orders;
begin
 update public.orders o set status='completed',completed_at=clock_timestamp()
 from public.stores s join public.users u on u.id=s.owner_id
 where o.id=p_order and o.status='paid' and o.payment_verified_at is not null and o.payment_verified_by is not null and o.store_id=s.id and u.id=p_actor and u.role='merchant'
 returning o.* into item;
 if not found then return false; end if;
 update public.users set saved_meals_count=saved_meals_count+item.quantity,
 saved_money_total=saved_money_total+item.original_total-item.total_price where id=item.user_id;
 return true;
end $$;


drop function public.new_bag(uuid,uuid,text,text,numeric,numeric,int,time,time);
create function public.new_bag(p_actor uuid,p_store uuid,p_title text,p_description text,p_original numeric,p_discount numeric,p_qty int,p_start time,p_end time,
 p_allergens text,p_best_before date,p_storage text)
returns boolean language plpgsql as $$
begin
 if p_best_before is null or p_best_before<(clock_timestamp() at time zone 'Asia/Bangkok')::date
 or coalesce(p_allergens,'') !~ '[^[:space:]]' or coalesce(p_storage,'') !~ '[^[:space:]]'
 or p_end <= (clock_timestamp() at time zone 'Asia/Bangkok')::time or p_start>=p_end then return false; end if;
 if p_title='' or p_description='' or p_qty not between 0 and 9999 or p_original not between 0.01 and 99999999.99 or p_discount not between 0.01 and p_original then return false; end if;
 insert into public.surprise_bags(store_id,title,description,original_price,discount_price,quantity_available,pickup_start_time,pickup_end_time,allergens,best_before,storage_instructions)
 select s.id,p_title,p_description,p_original,p_discount,p_qty,p_start,p_end,btrim(p_allergens),p_best_before,btrim(p_storage)
 from public.stores s join public.users u on u.id=s.owner_id
 where s.id=p_store and s.owner_id=p_actor and u.role='merchant';
 return found;
end $$;
revoke execute on function public.new_bag from public,anon,authenticated;
grant execute on function public.new_bag to service_role;
commit;
