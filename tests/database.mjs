import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite(),
  uid = "11111111-1111-1111-1111-111111111111",
  other = "22222222-2222-2222-2222-222222222222";
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,created_at timestamptz);insert into auth.users(id,email) values ('${uid}','a@test'),('${other}','b@test');create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;
create table cafes(id serial primary key,nama text,kategori text,lokasi text,harga text,rating numeric,jam_buka text,gambar text);
create table spots(user_id uuid,cafe_id int,name text,category text,location text,rating int);
create table reviews(id serial primary key,user_id uuid,cafe_id int,reviewer_name text,comment text,rating int);
create table review_photos(user_id uuid,review_id int,photo_url text);
insert into cafes(nama) values('Kopi');`);
for (const name of ["rbac", "admin-v3", "admin-v3"])
  await db.exec(fs.readFileSync("supabase/" + name + ".sql", "utf8"));
const rpc = async (s) => (await db.query("select ny_" + s + " as v")).rows[0].v;
const add = "review_write('add',null,1,5,'Hi')";
await db.exec("set role authenticated");
for (const s of [
  add,
  "records('users','',0)",
  "records('reviews','',0)",
  `check_target('${other}',true)`,
])
  await assert.rejects(() => rpc(s), { code: "42501" });
await db.exec(
  `reset role;insert into ny_private.admins values ('${uid}');set role authenticated`,
);
assert.equal((await rpc("records('users','b@',0)")).length, 1);
assert.equal((await rpc("records('lookup','kop',0)")).length, 1);
await assert.rejects(() => rpc(`check_target('${uid}',true)`));
assert.equal(await rpc(`check_target('${other}',true)`), true);
await rpc(add);
await db.exec(
  `reset role;insert into review_photos values ('${other}',1,'https://image');set role authenticated`,
);
await assert.rejects(() => rpc(`check_target('${other}',true)`));
await rpc("review_write('edit','1',1,4,'update')");
const r = (await rpc("records('reviews','update',0)"))[0];
assert.equal(r.rating, 4);
assert.equal(r.photos.length, 1);
await rpc("review_write('delete','1',null,0,'')");
assert.equal((await rpc("records('reviews','',0)")).length, 0);
await db.close();
console.log("SQL PASS");
