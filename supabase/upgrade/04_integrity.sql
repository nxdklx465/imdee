-- Shared by fresh installs and upgrades. Run after 03_status.sql commits.
begin;
alter table public.orders
 add column pickup_date date,
 add column pickup_start_time time,
 add column pickup_end_time time,
 add column pickup_inferred boolean not null default false,
 add column request_id uuid,
 add column current_attempt uuid,
 add column rejection_reason text,
 add column resolution_note text,
 add column resolved_by uuid references public.users,
 add column resolved_at timestamptz,
 add constraint order_request unique(user_id,request_id);
-- No historic schedule journal existed. Mark inferred values for reconciliation.
update public.orders o set pickup_date=(o.created_at at time zone 'Asia/Bangkok')::date,
 pickup_start_time=b.pickup_start_time,pickup_end_time=b.pickup_end_time,pickup_inferred=true
 from public.surprise_bags b where b.id=o.bag_id;
alter table public.orders alter column pickup_date set not null,
 alter column pickup_start_time set not null,alter column pickup_end_time set not null,
 add constraint pickup_window check (pickup_start_time<pickup_end_time);
create index orders_window on public.orders(bag_id,status);
create function public.keep_pickup_window() returns trigger language plpgsql as $$
begin
 if (new.pickup_date,new.pickup_start_time,new.pickup_end_time) is distinct from
    (old.pickup_date,old.pickup_start_time,old.pickup_end_time) then raise exception 'FIXED_PICKUP'; end if;
 return new;
end $$;
create trigger protect_pickup before update on public.orders for each row execute function public.keep_pickup_window();

create table public.slip_attempts(
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders,
 storage_path text not null, submitted_by uuid not null references public.users,
 submitted_at timestamptz default clock_timestamp(), reviewed_by uuid references public.users,
 reviewed_at timestamptz, decision text check(decision in ('approved','rejected','unpaid')),
 reason text, unique(order_id,id),
 check(decision is distinct from 'rejected' or (reason is not null and reason ~ '[^[:space:]]'))
);
alter table public.slip_attempts enable row level security;
revoke all on public.slip_attempts from public,anon,authenticated;
grant select,insert,update on public.slip_attempts to service_role;
create policy private_attempts on public.slip_attempts for all to service_role using(true) with check(true);
-- Unknown historic submission times remain null.
insert into public.slip_attempts(order_id,storage_path,submitted_by,submitted_at,reviewed_by,reviewed_at,decision)
 select id,slip_image_url,user_id,null,payment_verified_by,payment_verified_at,
 case when payment_verified_at is not null then 'approved' end
 from public.orders where slip_image_url is not null;
update public.orders o set current_attempt=a.id from public.slip_attempts a where o.id=a.order_id;
alter table public.orders add constraint current_slip foreign key(id,current_attempt) references public.slip_attempts(order_id,id);
create unique index one_pending_review on public.slip_attempts(order_id) where decision is null;
alter table public.stores add column contact_phone text check(contact_phone ~ '^0[0-9]{8,9}$');
create or replace function public.inventory(p_actor uuid,p_store uuid,p_bag uuid,p_delta int,p_start time,p_end time,p_active boolean)
returns boolean language plpgsql as $$
declare b public.surprise_bags; starts time; ends time; local_now timestamp;
begin
 if p_active is not null then
  update public.stores s set is_active=p_active from public.users u
   where s.id=p_store and s.owner_id=p_actor and u.id=p_actor and u.role='merchant';
  return found;
 end if;
 if p_delta is null or p_delta not between -1 and 1 then return false; end if;
 -- Reserve and reschedule lock the same bag before reading any commitments.
 select * into b from public.surprise_bags where store_id=p_store and id=p_bag for update;
 if not found then return false; end if;
 perform 1 from public.stores s join public.users u on u.id=s.owner_id
 where s.id=p_store and u.id=p_actor and u.role='merchant' for share;
 if not found then return false; end if;
 local_now:=clock_timestamp() at time zone 'Asia/Bangkok';
 starts:=coalesce(p_start,b.pickup_start_time);
 ends:=coalesce(p_end,b.pickup_end_time);
 if b.pickup_date<>local_now::date or starts>=ends or b.pickup_date+ends<=local_now
    or b.pickup_date+b.pickup_end_time<=local_now then return false; end if;
 if (starts,ends) is distinct from (b.pickup_start_time,b.pickup_end_time)
 and exists(select 1 from public.orders o where o.bag_id=p_bag
    and o.status not in ('cancelled','completed')
    and (o.pickup_start_time<starts or o.pickup_end_time>ends))
 then return false; end if;
 update public.surprise_bags set quantity_available=quantity_available+p_delta,
 pickup_start_time=starts,pickup_end_time=ends
 where id=p_bag and quantity_available+p_delta>=0;
 return found;
end $$;

-- Restrict an ownership change while funds, evidence or a pickup are outstanding.
create function public.guard_transfer() returns trigger language plpgsql as $$
begin
 if new.owner_id<>old.owner_id and exists(select 1 from public.orders where store_id=old.id and status not in ('completed','cancelled'))
 then raise exception 'ACTIVE_ORDERS'; end if;
 return new;
end $$;
create trigger protect_transfer before update of owner_id on public.stores for each row execute function public.guard_transfer();

create function public.manage_store(p_actor uuid,p_store uuid,p_owner uuid,p_name text,p_category text,p_zone text,p_address text,p_map text,p_image text,p_phone text)
returns boolean language plpgsql as $$
begin
 if not exists(select from public.users where id=p_actor and role='admin')
 or not exists(select from public.users where id=p_owner and role='merchant')
 or p_phone is null or p_phone !~ '^0[0-9]{8,9}$' then return false; end if;
 if p_store is null then
 insert into public.stores(name,owner_id,category,zone,address,google_maps_url,image_url,contact_phone)
 values(p_name,p_owner,p_category,p_zone,p_address,p_map,p_image,p_phone);
 else
 update public.stores set name=p_name,owner_id=p_owner,category=p_category,zone=p_zone,
 address=p_address,google_maps_url=p_map,image_url=p_image,contact_phone=p_phone where id=p_store;
 end if;
 return found;
end $$;
revoke execute on function public.save_store from service_role;
revoke execute on function public.manage_store from public,anon,authenticated;
grant execute on function public.manage_store to service_role;

create or replace function public.app_snapshot(p_actor uuid) returns jsonb language sql stable as $$
with me as (select * from public.users where id=p_actor),
mine as (select o.* from public.orders o,me m where o.user_id=m.id or m.role='admin'
 or (m.role='merchant' and exists(select from public.stores s where s.id=o.store_id and s.owner_id=m.id))),
visible as (select s.* from public.stores s,me m where s.is_active or m.role='admin' or s.owner_id=m.id or s.id in(select store_id from mine))
select jsonb_build_object(
 'server_now',clock_timestamp(),'user',to_jsonb(m),
 'stores',array(select to_jsonb(s) from visible s order by s.id),
 'bags',array(select to_jsonb(b) from public.surprise_bags b join visible s on s.id=b.store_id
   where public.booking_open(b,statement_timestamp()) or s.owner_id=m.id or m.role='admin' or b.id in(select bag_id from mine)
   order by b.id),
 'orders',array(select (to_jsonb(o)-'slip_image_url')||jsonb_build_object('customer',u.display_name,'has_slip',o.slip_image_url is not null) from mine o join public.users u on u.id=o.user_id order by o.created_at desc),
 'owners',array(select jsonb_build_object('id',u.id,'display_name',u.display_name) from public.users u where u.role='merchant' and m.role='admin')
) from me m
$$;
revoke execute on function public.sync_line,public.app_snapshot from public,anon,authenticated;
grant execute on function public.sync_line,public.app_snapshot to service_role;
commit;
