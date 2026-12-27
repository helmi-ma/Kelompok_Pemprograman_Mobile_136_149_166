-- Jalankan di SQL Editor setelah RBAC Admin V2.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ny-cafe-photos','ny-cafe-photos',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
do $$
begin
 if not exists(select from storage.buckets where id='ny-cafe-photos' and public and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','image/png','image/webp']) then
 raise exception 'Bucket ny-cafe-photos sudah ada dengan pengaturan berbeda. Periksa konfigurasi dahulu.';
 end if;
end $$;

drop policy if exists ny_photo_add on storage.objects;
create policy ny_photo_add on storage.objects for insert to authenticated
with check (bucket_id='ny-cafe-photos' and (storage.foldername(name))[1]=auth.uid()::text and public.ny_is_admin());

-- Tetap batasi akses meskipun ada kebijakan permisif untuk bucket lain.
drop policy if exists ny_photo_admin on storage.objects;
create policy ny_photo_admin on storage.objects as restrictive for insert to authenticated
with check (case when bucket_id='ny-cafe-photos' then
 public.ny_is_admin() and (storage.foldername(name))[1]=auth.uid()::text
 else true end);
drop policy if exists ny_photo_guest on storage.objects;
create policy ny_photo_guest on storage.objects as restrictive for insert to anon
with check (bucket_id<>'ny-cafe-photos');
drop policy if exists ny_photo_no_replace on storage.objects;
create policy ny_photo_no_replace on storage.objects as restrictive for update to anon,authenticated
using (bucket_id<>'ny-cafe-photos') with check (bucket_id<>'ny-cafe-photos');
drop policy if exists ny_photo_no_delete on storage.objects;
create policy ny_photo_no_delete on storage.objects as restrictive for delete to anon,authenticated
using (bucket_id<>'ny-cafe-photos');
commit;
