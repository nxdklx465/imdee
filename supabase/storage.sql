-- Private images. Next.js authorizes the merchant before issuing a short signed URL.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-slips','payment-slips',false,5242880,array['image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy "No direct client access to payment slips" on storage.objects as restrictive
for all to anon,authenticated using(bucket_id <> 'payment-slips') with check(bucket_id <> 'payment-slips');
create policy "Server manages payment slips" on storage.objects for all to service_role
using(bucket_id='payment-slips') with check(bucket_id='payment-slips');
