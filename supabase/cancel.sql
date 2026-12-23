-- Customer-initiated cancellation competes with slip submission and expiry.
begin;
create or replace function public.cancel_pending(p_actor uuid,p_order uuid) returns boolean language plpgsql as $$
declare item public.orders;
begin
 update public.orders set status='cancelled'
 where id=p_order and user_id=p_actor and status='pending_payment' and current_attempt is null and slip_image_url is null
 returning * into item;
 if not found then return false; end if;
 update public.surprise_bags set quantity_available=quantity_available+item.quantity where id=item.bag_id;
 return true;
end $$;
revoke execute on function public.cancel_pending from public,anon,authenticated;
grant execute on function public.cancel_pending to service_role;
commit;
