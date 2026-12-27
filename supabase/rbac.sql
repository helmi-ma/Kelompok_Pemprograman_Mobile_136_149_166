begin;
create schema if not exists ny_private;
revoke all on schema ny_private from public, anon, authenticated;
create table if not exists ny_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table ny_private.admins enable row level security;
revoke all on ny_private.admins from public, anon, authenticated;

create or replace function public.ny_is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from ny_private.admins where user_id = auth.uid());
$$;

create or replace function public.ny_admin_summary() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.ny_is_admin() then
    raise exception 'Akses khusus Admin' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'accounts', (select count(*) from auth.users),
    'cafes', (select count(*) from public.cafes),
    'spots', (select count(*) from public.spots),
    'reviews', (select count(*) from public.reviews)
  );
end;
$$;
revoke all on function public.ny_is_admin(), public.ny_admin_summary() from public, anon, authenticated;
grant execute on function public.ny_is_admin(), public.ny_admin_summary() to authenticated;
-- Only the checked functions below may change the catalogue from the app.
revoke insert,update,delete,truncate on public.cafes from public,anon,authenticated;
do $$
declare col record;
begin
 for col in select attname from pg_attribute where attrelid='public.cafes'::regclass and attnum>0 and not attisdropped loop
 execute format('revoke insert (%I), update (%I) on public.cafes from public,anon,authenticated',col.attname,col.attname);
 end loop;
end $$;

create or replace function public.ny_manage_cafe(op text, cid bigint, payload jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare c public.cafes%rowtype; old_name text; result bigint;
begin
 if not public.ny_is_admin() then raise exception 'Akses khusus Admin' using errcode='42501'; end if;
 if op in ('edit','delete') then
  select nama into old_name from public.cafes where id=cid for update;
  if not found then raise exception 'Tempat tidak ditemukan. Muat ulang daftar.'; end if;
 end if;
 if op='delete' then
  if exists(select from public.spots where cafe_id=cid or (cafe_id is null and name=old_name))
    or exists(select from public.reviews where cafe_id=cid) then
    raise exception 'Tempat masih memiliki favorit atau ulasan. Penghapusan dibatalkan.';
  end if;
  delete from public.cafes where id=cid;
  return cid;
 end if;
 if op is null or op not in ('add','edit') then raise exception 'Operasi tidak valid'; end if;
 select * into c from jsonb_populate_record(null::public.cafes,payload - 'id');
 c.nama:=trim(c.nama); c.lokasi:=trim(c.lokasi);
 if coalesce(c.nama,'')='' or coalesce(c.lokasi,'')='' or coalesce(trim(c.kategori),'')=''
 or coalesce(trim(c.harga::text),'')='' or coalesce(trim(c.jam_buka::text),'')=''
 or c.rating is null or c.rating not between 0 and 5
 or (coalesce(c.gambar,'')<>'' and c.gambar !~* '^https://[^[:space:]]+$')
 then raise exception 'Periksa kolom wajib, nilai 0–5 dan URL HTTPS.'; end if;
 if exists(select from public.cafes where lower(nama)=lower(c.nama) and (op='add' or id<>cid))
 then raise exception 'Nama tempat sudah digunakan.'; end if;
 if op='add' then
  insert into public.cafes(nama,kategori,rating,harga,jam_buka,lokasi,gambar)
  values(c.nama,c.kategori,c.rating,c.harga,c.jam_buka,c.lokasi,c.gambar) returning id into result;
 else
  update public.cafes set nama=c.nama,kategori=c.kategori,rating=c.rating,harga=c.harga,
   jam_buka=c.jam_buka,lokasi=c.lokasi,gambar=c.gambar where id=cid returning id into result;
  update public.spots set name=c.nama,category=c.kategori,location=c.lokasi,rating=round(c.rating::numeric)
   where cafe_id=cid or (cafe_id is null and name=old_name);
 end if;
 return result;
end $$;

create or replace function public.ny_admin_list(section text, page_no integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; skip_rows bigint:=greatest(0,page_no)::bigint*20;
begin
 if not public.ny_is_admin() then raise exception 'Akses khusus Admin' using errcode='42501'; end if;
 if section='places' then
 select jsonb_agg(x) into result from (select id,nama,kategori,rating,harga,jam_buka,lokasi,gambar from public.cafes order by id desc limit 21 offset skip_rows) x;
 elsif section='users' then
 select jsonb_agg(x) into result from (select coalesce(nullif(u.raw_user_meta_data->>'username',''),'Pengguna') as nama, u.created_at as joined,
 case when a.user_id is null then 'User' else 'Admin' end as role from auth.users u left join ny_private.admins a on u.id=a.user_id order by u.created_at desc,u.id limit 21 offset skip_rows) x;
 elsif section='reviews' then
 select jsonb_agg(x) into result from (select r.id,r.reviewer_name,r.comment,r.rating,c.nama,
 exists(select from public.review_photos p where p.review_id=r.id) as has_photo
 from public.reviews r left join public.cafes c on c.id=r.cafe_id order by r.id desc limit 21 offset skip_rows) x;
 else raise exception 'Daftar tidak tersedia'; end if;
 return coalesce(result,'[]'::jsonb);
end $$;

create or replace function public.ny_remove_review(review_key text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.ny_is_admin() then raise exception 'Akses khusus Admin' using errcode='42501'; end if;
 perform 1 from public.reviews where id::text=review_key for update;
 if not found then raise exception 'Ulasan tidak ditemukan'; end if;
 if exists(select from public.review_photos where review_id::text=review_key)
 then raise exception 'Ulasan dengan foto dilindungi.'; end if;
 delete from public.reviews where id::text=review_key;
end $$;
revoke all on function public.ny_manage_cafe(text,bigint,jsonb),public.ny_admin_list(text,integer),public.ny_remove_review(text) from public,anon,authenticated;
grant execute on function public.ny_manage_cafe(text,bigint,jsonb),public.ny_admin_list(text,integer),public.ny_remove_review(text) to authenticated;
notify pgrst,'reload schema';
commit;
