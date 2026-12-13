-- Security audit 2026-12-01, batch 3 (storage).
-- Finding 8: buyers upload artwork / claim evidence only while the order is in the state add_artwork / open_claim
-- accept (an unpaid or cancelled order took unlimited uploads).
-- Finding 9 was: a supplier cannot delete the images of an approved listing. Superseded 2026-12-08 (live edits).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Seed: buyer2 buys from supplier1 (PrintHaus Manila, owner supplier1@tulay.test).
create temp table t (k text primary key, id uuid);
grant select on t to authenticated;
insert into t values
  ('buyer', '11111111-1111-4111-8111-111111111112'),
  ('owner', 'a1000000-0000-4000-8000-000000000001'),
  ('supplier', 'b1000000-0000-4000-8000-000000000001'),
  ('approved', 'c1000000-0000-4000-8000-000000000002');
insert into public.checkouts (id, buyer_id, method, total_centavos, idempotency_key, expires_at)
values ('f1000000-0000-4000-8000-000000000001', (select id from t where k = 'buyer'), 'qrph', 100, gen_random_uuid(), now() + interval '1 hour');
insert into public.orders (id, checkout_id, buyer_id, supplier_id, items_centavos, total_centavos, status, delivered_at, proof_approved_at)
select v.id, 'f1000000-0000-4000-8000-000000000001', (select id from t where k = 'buyer'), (select id from t where k = 'supplier'), 100, 100,
       v.status::public.order_status, v.delivered_at, v.proof_at
from (values
  ('f2000000-0000-4000-8000-000000000001'::uuid, 'pending_payment', null::timestamptz, null::timestamptz),
  ('f2000000-0000-4000-8000-000000000002'::uuid, 'cancelled', null, null),
  ('f2000000-0000-4000-8000-000000000003'::uuid, 'paid', null, null),
  ('f2000000-0000-4000-8000-000000000004'::uuid, 'confirmed', null, now()),
  ('f2000000-0000-4000-8000-000000000005'::uuid, 'delivered', now(), null)
) as v (id, status, delivered_at, proof_at);

-- A draft listing of supplier1 with an image, and an image on the approved listing.
insert into public.products (id, supplier_id, category_id, title, description, moq, unit, indicative_price_centavos, return_class, status, idempotency_key)
values ('f3000000-0000-4000-8000-000000000001', (select id from t where k = 'supplier'), (select category_id from public.products where id = (select id from t where k = 'approved')),
        'Draft box', 'x', 1, 'pcs', 100, 'standard', 'draft', gen_random_uuid());
insert into storage.objects (bucket_id, name) values
  ('product-media', 'b1000000-0000-4000-8000-000000000001/c1000000-0000-4000-8000-000000000002/live.png'),
  ('product-media', 'b1000000-0000-4000-8000-000000000001/f3000000-0000-4000-8000-000000000001/draft.png');
insert into public.product_media (product_id, storage_path, sort_order) values
  ('c1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001/c1000000-0000-4000-8000-000000000002/live.png', 0),
  ('f3000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001/f3000000-0000-4000-8000-000000000001/draft.png', 0);

create function pg_temp.up(p_order text, p_kind text) returns text language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name) values ('order-files', p_order || '/' || p_kind || '/' || gen_random_uuid() || '.png');
  return 'stored';
exception when insufficient_privilege then return 'refused';
end $$;

-- Rows a statement touched (a data-modifying WITH cannot sit inside an expression).
create function pg_temp.n(p_sql text) returns int language plpgsql as $$
declare c int;
begin execute p_sql; get diagnostics c = row_count; return c; end $$;

-- ---------------------------------------------------------------- finding 8: buyer uploads follow the order state

select set_config('request.jwt.claims', json_build_object('sub', (select id from t where k = 'buyer'), 'role', 'authenticated')::text, true);
set local role authenticated;
select is(pg_temp.up('f2000000-0000-4000-8000-000000000001', 'artwork'), 'refused', 'artwork: unpaid order refused');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000002', 'artwork'), 'refused', 'artwork: cancelled order refused');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000004', 'artwork'), 'refused', 'artwork: proof already approved refused');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000003', 'artwork'), 'stored', 'artwork: paid order, no approved proof, accepted');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000001', 'claims'), 'refused', 'claims: unpaid order refused');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000002', 'claims'), 'refused', 'claims: cancelled order refused');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000003', 'claims'), 'refused', 'claims: paid but not delivered refused');
select is(pg_temp.up('f2000000-0000-4000-8000-000000000005', 'claims'), 'stored', 'claims: delivered order accepted');
reset role;

-- ---------------------------------------------------------------- listing images: only the owner changes them
-- Finding 9 (live listing images locked) was superseded by the owner decision of 2026-12-08: live edits go live.

select set_config('storage.allow_delete_query', 'true', true); -- what the Storage API sets for its own deletes
select set_config('request.jwt.claims', json_build_object('sub', (select id from t where k = 'buyer'), 'role', 'authenticated')::text, true);
set local role authenticated;
select is(pg_temp.n($q$delete from storage.objects where bucket_id = 'product-media'
  and name = 'b1000000-0000-4000-8000-000000000001/c1000000-0000-4000-8000-000000000002/live.png'$q$),
  0, 'another user cannot delete a listing image');
select set_config('request.jwt.claims', json_build_object('sub', (select id from t where k = 'owner'), 'role', 'authenticated')::text, true);
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('product-media', 'b1000000-0000-4000-8000-000000000001/c1000000-0000-4000-8000-000000000002/live.png') $$,
  '23505', null, 'an upload cannot overwrite an existing image');
select is(pg_temp.n($q$delete from public.product_media where product_id = 'c1000000-0000-4000-8000-000000000002'$q$),
  1, 'approved listing: the owner removes its media row');
select is(pg_temp.n($q$delete from storage.objects where bucket_id = 'product-media'
  and name = 'b1000000-0000-4000-8000-000000000001/c1000000-0000-4000-8000-000000000002/live.png'$q$),
  1, 'approved listing: the owner removes its image file');
select is(pg_temp.n($q$delete from public.product_media where product_id = 'f3000000-0000-4000-8000-000000000001'$q$),
  1, 'draft listing: its media row is removed');
select is(pg_temp.n($q$delete from storage.objects where bucket_id = 'product-media'
  and name = 'b1000000-0000-4000-8000-000000000001/f3000000-0000-4000-8000-000000000001/draft.png'$q$),
  1, 'draft listing: its image file is removed');
reset role;

select * from finish();
rollback;
