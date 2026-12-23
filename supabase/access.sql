-- Private API. Only the server may provide verified LINE attributes.
create or replace function public.sync_line(p_line text,p_name text,p_picture text) returns uuid
language sql as $$
 insert into public.users(line_user_id,display_name,picture_url) values(p_line,p_name,p_picture)
 on conflict(line_user_id) do update set display_name=excluded.display_name,picture_url=excluded.picture_url
 returning id
$$;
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
