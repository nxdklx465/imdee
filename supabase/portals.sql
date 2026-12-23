begin;
-- Send only a change notification to browsers. Never publish orders or slips.
create table public.order_events(store_id uuid primary key references public.stores,changed_at timestamptz not null);
alter table public.order_events enable row level security;
revoke all on public.order_events from public,anon,authenticated;
grant select on public.order_events to anon,authenticated;
grant all on public.order_events to service_role;
create policy event_read on public.order_events for select to anon,authenticated using(true);
create function public.notify_order_change() returns trigger language plpgsql as $$
begin
 insert into public.order_events values(new.store_id,clock_timestamp())
 on conflict(store_id) do update set changed_at=excluded.changed_at;
 return new;
end $$;
create trigger order_change after insert or update on public.orders for each row execute function public.notify_order_change();
do $$
begin
 if exists(select from pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table public.order_events;
 end if;
end $$;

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

create function public.save_store(p_actor uuid,p_store uuid,p_owner uuid,p_name text,p_category text,p_zone text,p_address text,p_map text,p_image text)
returns boolean language plpgsql as $$
begin
 if not exists(select from public.users where id=p_actor and role='admin')
 or not exists(select from public.users where id=p_owner and role='merchant') then return false; end if;
 if p_store is null then
 insert into public.stores(name,owner_id,category,zone,address,google_maps_url,image_url)
 values(p_name,p_owner,p_category,p_zone,p_address,p_map,p_image);
 else
 update public.stores set name=p_name,owner_id=p_owner,category=p_category,zone=p_zone,
 address=p_address,google_maps_url=p_map,image_url=p_image where id=p_store;
 end if;
 return found;
end $$;

create function public.daily_payouts(p_actor uuid) returns table(store_id uuid,day date,gross numeric,gp numeric,net numeric)
language sql stable as $$
 select store_id,(completed_at at time zone 'Asia/Bangkok')::date,sum(total_price),
 round(sum(total_price)*0.15,2),sum(total_price)-round(sum(total_price)*0.15,2)
 from public.orders where status='completed' and exists(select from public.users where id=p_actor and role='admin')
 group by 1,2 order by 2 desc,1
$$;
revoke execute on function public.complete_pickup,public.inventory,public.save_store,public.daily_payouts from public,anon,authenticated;
grant execute on function public.complete_pickup,public.inventory,public.save_store,public.daily_payouts to service_role;
create function public.payout_summary(p_actor uuid) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(p),'[]'::jsonb) from public.daily_payouts(p_actor) p
$$;
revoke execute on function public.payout_summary from public,anon,authenticated;
grant execute on function public.payout_summary to service_role;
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
