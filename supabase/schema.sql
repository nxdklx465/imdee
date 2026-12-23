begin;
create type public.user_role as enum ('customer','merchant','admin');
create type public.order_status as enum ('pending_payment','slip_submitted','slip_rejected','paid','completed','cancelled');
create table public.users(
 id uuid primary key default gen_random_uuid(),
 line_user_id text unique not null, display_name text not null, picture_url text,
 role public.user_role not null default 'customer',
 saved_meals_count int not null default 0, saved_money_total numeric(12,2) not null default 0,
 created_at timestamptz not null default now()
);
create table public.stores(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.users,
 name text not null, category text not null, zone text not null, address text not null,
 google_maps_url text not null, image_url text not null, is_active boolean not null default true
);
create index on public.stores(owner_id);
create table public.surprise_bags(
 id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores,
 title text not null, description text not null,
 original_price numeric(10,2) not null, discount_price numeric(10,2) not null check(discount_price>0 and discount_price<=original_price),
 quantity_available int not null check(quantity_available>=0),
 pickup_date date not null default (now() at time zone 'Asia/Bangkok')::date,
 allergens text not null check(allergens ~ '[^[:space:]]'),
 best_before date not null check(best_before>=pickup_date),
 storage_instructions text not null check(storage_instructions ~ '[^[:space:]]'),
 pickup_start_time time not null, pickup_end_time time not null,
 updated_at timestamptz not null default now(), unique(id,store_id),
 check(pickup_end_time>pickup_start_time)
);
create index on public.surprise_bags(store_id);
create function public.touch_bag() returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;
create trigger touch before update on public.surprise_bags for each row execute function public.touch_bag();
create table public.orders(
 id uuid primary key default gen_random_uuid(), order_code text unique not null,
 user_id uuid not null references public.users, bag_id uuid not null references public.surprise_bags,
 store_id uuid not null references public.stores, quantity int not null check(quantity between 1 and 2),
 total_price numeric(12,2) not null, original_total numeric(12,2) not null, slip_image_url text,
 status public.order_status not null default 'pending_payment', expires_at timestamptz not null,
 created_at timestamptz not null default now(), completed_at timestamptz,
 payment_verified_at timestamptz, payment_verified_by uuid references public.users,
 constraint verified_payment check(status<>'paid' or
  (payment_verified_at is not null and payment_verified_by is not null and slip_image_url is not null)),
 foreign key(bag_id,store_id) references public.surprise_bags(id,store_id)
);
create index on public.orders(user_id,created_at);
create index on public.orders(store_id,status);
create index on public.orders(expires_at) where status='pending_payment';

-- LINE identities are verified on the server. Only service_role may write or read private data.
alter table public.users enable row level security;
alter table public.stores enable row level security;
alter table public.surprise_bags enable row level security;
alter table public.orders enable row level security;
revoke all on public.users,public.orders,public.stores,public.surprise_bags from public,anon,authenticated;
grant all on public.users,public.orders,public.stores,public.surprise_bags to service_role;
grant select on public.stores,public.surprise_bags to anon,authenticated;
create policy active_stores on public.stores for select to anon,authenticated using(is_active);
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
create policy private_users on public.users for all to service_role using(true) with check(true);
create policy private_orders on public.orders for all to service_role using(true) with check(true);
commit;
