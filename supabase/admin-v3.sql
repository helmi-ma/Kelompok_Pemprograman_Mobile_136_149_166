begin;
-- Jalankan setelah rbac.sql. Fungsi V2 tetap tersedia untuk klien lama.
create or replace function public.ny_records(kind text, term text, pg integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; q text:=lower(trim(coalesce(term,''))); off_n bigint:=greatest(pg,0)::bigint*20;
begin
 if not public.ny_is_admin() then raise exception 'Khusus Admin' using errcode='42501'; end if;
 if kind='users' then
 select jsonb_agg(x) into result from (
 select u.id, u.email, u.created_at as joined, coalesce(u.raw_user_meta_data->>'username','') as nama,
 case when a.user_id is null then 'User' else 'Admin' end as role
 from auth.users u left join ny_private.admins a on a.user_id=u.id
 where strpos(lower(concat_ws(' ',u.email,u.raw_user_meta_data->>'username')),q)>0
 order by u.created_at desc,u.id limit 21 offset off_n) x;
 elsif kind='reviews' then
 select jsonb_agg(x) into result from (
 select r.id::text as id,r.cafe_id,c.nama,r.reviewer_name,r.rating,r.comment,
 (select jsonb_agg(p.photo_url) from public.review_photos p where p.review_id=r.id) as photos
 from public.reviews r left join public.cafes c on c.id=r.cafe_id
 where strpos(lower(concat_ws(' ',c.nama,r.reviewer_name,r.comment)),q)>0
 order by r.id desc limit 21 offset off_n) x;
 elsif kind='lookup' then
 select jsonb_agg(x) into result from (select id,nama,lokasi from public.cafes
 where strpos(lower(concat_ws(' ',nama,lokasi)),q)>0 order by nama,id limit 21 offset off_n) x;
 else raise exception 'Daftar tidak dikenal';end if;
 return coalesce(result,'[]'::jsonb);
end $$;

create or replace function public.ny_review_write(action_name text, review_key text, place_id bigint, stars integer, body text)
returns void language plpgsql security definer set search_path='' as $$
declare target public.reviews%rowtype;
begin
 if not public.ny_is_admin() then raise exception 'Khusus Admin' using errcode='42501'; end if;
 if action_name in ('edit','delete') then
 select * into target from public.reviews where id::text=review_key for update;
 if not found then raise exception 'Ulasan sudah tidak tersedia';end if;
 end if;
 if action_name='delete' then
 delete from public.review_photos where review_id=target.id;
 delete from public.reviews where id=target.id;
 return;
 end if;
 if stars is null or stars not between 1 and 5 or length(trim(coalesce(body,''))) not between 1 and 2000 then raise exception 'Isi komentar dan pilih rating 1–5'; end if;
 if action_name='add' then
 if not exists(select from public.cafes where id=place_id) then raise exception 'Pilih tempat yang tersedia';end if;
 insert into public.reviews(cafe_id,user_id,reviewer_name,rating,comment) values(place_id,auth.uid(),'Admin',stars,trim(body));
 elsif action_name='edit' then
 update public.reviews set rating=stars,comment=trim(body),
 reviewer_name=case when right(coalesce(reviewer_name,''),length(' · diedit Admin'))=' · diedit Admin' then reviewer_name
 else coalesce(reviewer_name,'Pengguna')||' · diedit Admin' end where id=target.id;
 else raise exception 'Operasi tidak dikenal';end if;
end $$;

create or replace function public.ny_check_target(target_uid uuid, removing boolean)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if not public.ny_is_admin() then raise exception 'Khusus Admin' using errcode='42501'; end if;
 if target_uid=auth.uid() or exists(select from ny_private.admins where user_id=target_uid)
 or not exists(select from auth.users where id=target_uid) then raise exception 'Akun dilindungi atau tidak ditemukan';end if;
 if removing and (exists(select from public.spots where user_id=target_uid) or exists(select from public.reviews where user_id=target_uid)
 or exists(select from public.review_photos where user_id=target_uid)) then raise exception 'Akun masih memiliki favorit, ulasan atau foto.'; end if;
 return true;
end $$;
revoke all on function public.ny_records(text,text,integer),public.ny_review_write(text,text,bigint,integer,text),public.ny_check_target(uuid,boolean) from public,anon,authenticated;
grant execute on function public.ny_records(text,text,integer),public.ny_review_write(text,text,bigint,integer,text),public.ny_check_target(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
