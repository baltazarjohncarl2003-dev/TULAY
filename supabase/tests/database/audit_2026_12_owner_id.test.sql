-- Security audit 2026-12-01, finding 11 (owner decision D2): suppliers.owner_id is private. Signed-in users cannot read
-- it; the policies that used it still let each supplier reach their own rows, and nobody else's.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create temp table t (k text primary key, id uuid);
grant select on t to authenticated;
insert into t values
  ('b2', '11111111-1111-4111-8111-111111111112'),
  ('s1owner', 'a1000000-0000-4000-8000-000000000001'),  -- PrintHaus Manila, verified
  ('s2owner', 'a1000000-0000-4000-8000-000000000002'),
  ('s1', 'b1000000-0000-4000-8000-000000000001'),
  ('s2', 'b1000000-0000-4000-8000-000000000002'),
  ('adm', 'e7000000-0000-4000-8000-000000000002');
create function pg_temp.as_user(p_key text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from t where k = p_key), 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.n(p_sql text) returns int language plpgsql as $$
declare c int;
begin execute p_sql; get diagnostics c = row_count; return c; end $$;

-- Fixtures (as postgres): a draft listing of supplier1 with status history, a document, and a claim with messages.
insert into public.products (id, supplier_id, category_id, title, description, moq, unit, indicative_price_centavos, return_class, status, idempotency_key)
values ('f6000000-0000-4000-8000-000000000001', (select id from t where k = 's1'), (select id from public.categories limit 1),
        'Draft mailer', 'x', 1, 'pcs', 100, 'standard', 'draft', gen_random_uuid());
insert into public.product_status_history (product_id, from_status, to_status, reason, actor_id)
values ('f6000000-0000-4000-8000-000000000001', null, 'draft', '', (select id from t where k = 's1owner'));
insert into public.checkouts (id, buyer_id, method, total_centavos, idempotency_key, expires_at)
values ('f6000000-0000-4000-8000-000000000002', (select id from t where k = 'b2'), 'qrph', 100, gen_random_uuid(), now() + interval '1 hour');
insert into public.orders (id, checkout_id, buyer_id, supplier_id, items_centavos, total_centavos, status, delivered_at, paid_at)
values ('f6000000-0000-4000-8000-000000000003', 'f6000000-0000-4000-8000-000000000002', (select id from t where k = 'b2'), (select id from t where k = 's1'), 100, 100, 'delivered', now(), now());
insert into public.claims (id, order_id, buyer_id, supplier_id, type, description)
values ('f6000000-0000-4000-8000-000000000004', 'f6000000-0000-4000-8000-000000000003', (select id from t where k = 'b2'), (select id from t where k = 's1'), 'damage', 'Torn box on arrival');
insert into public.claim_messages (claim_id, sender_id, body) values
  ('f6000000-0000-4000-8000-000000000004', (select id from t where k = 'b2'), 'from buyer'),
  ('f6000000-0000-4000-8000-000000000004', (select id from t where k = 's1owner'), 'from supplier');
insert into auth.users (id, email, raw_user_meta_data) values ((select id from t where k = 'adm'), 'support-oid@test.ph', '{"role":"buyer"}');
update public.profiles set role = 'admin' where id = (select id from t where k = 'adm');
insert into public.admin_roles (user_id, sub_role) values ((select id from t where k = 'adm'), 'support');

-- ---------------------------------------------------------------- a buyer cannot read owner_id

select pg_temp.as_user('b2');
set local role authenticated;
select throws_ok($$ select owner_id from public.suppliers limit 1 $$, '42501', null, 'buyer: selecting owner_id is denied');
select throws_ok($$ select id from public.suppliers where owner_id is not null limit 1 $$, '42501', null, 'buyer: filtering on owner_id is denied');
select ok((select count(*) from public.suppliers) > 0, 'buyer: the other supplier columns still read (catalogue)');
select is((select count(*)::int from public.my_supplier()), 0, 'buyer: my_supplier() is empty');
select throws_ok($$ select * from public.admin_supplier_owners(null, null, '%') $$, '42501', null, 'buyer: admin owner lookup refused');
select results_eq($$ select side from public.claim_message_sides(array['f6000000-0000-4000-8000-000000000004'::uuid]) order by message_id $$,
  $$ values ('buyer'::text), ('supplier'::text) $$, 'buyer: claim thread sides (without the owner id)');
reset role;

-- ---------------------------------------------------------------- supplier1 still reaches its own rows

select pg_temp.as_user('s1owner');
set local role authenticated;
select results_eq($$ select id, status::text from public.my_supplier() $$,
  $$ select 'b1000000-0000-4000-8000-000000000001'::uuid, 'verified'::text $$, 'supplier: my_supplier() is their business');
select is((select count(*)::int from public.products where id = 'f6000000-0000-4000-8000-000000000001'), 1, 'products: owner sees own draft');
select is((select count(*)::int from public.product_status_history where product_id = 'f6000000-0000-4000-8000-000000000001'), 1, 'product_status_history: owner reads');
select is((select count(*)::int from public.supplier_status_history where supplier_id = (select id from t where k = 's1')) >= 0, true, 'supplier_status_history: owner reads without error');
select lives_ok($$ insert into public.product_media (product_id, storage_path, sort_order)
  values ('f6000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001/f6000000-0000-4000-8000-000000000001/a.png', 0) $$,
  'product_media: owner adds to own draft');
select is(pg_temp.n($$ delete from public.product_media where product_id = 'f6000000-0000-4000-8000-000000000001' $$), 1, 'product_media: owner removes from own draft');
select lives_ok($$ insert into public.supplier_documents (supplier_id, kind, storage_path, file_name)
  values ('b1000000-0000-4000-8000-000000000001', 'bir', 'b1000000-0000-4000-8000-000000000001/bir.pdf', 'bir.pdf') $$, 'supplier_documents: owner adds');
select is((select count(*)::int from public.supplier_documents where supplier_id = (select id from t where k = 's1')), 1, 'supplier_documents: owner reads');
select lives_ok($$ insert into storage.objects (bucket_id, name) values
  ('product-media', 'b1000000-0000-4000-8000-000000000001/f6000000-0000-4000-8000-000000000001/b.png'),
  ('supplier-documents', 'b1000000-0000-4000-8000-000000000001/dti.pdf'),
  ('order-files', 'f6000000-0000-4000-8000-000000000003/proofs/p.png') $$, 'storage: owner uploads media, documents and proofs');
select is((select count(*)::int from storage.objects where name like 'b1000000-0000-4000-8000-000000000001/%'), 2, 'storage: owner reads own media and documents');
select is(pg_temp.n($$ update public.suppliers set keywords = 'tees' where id = 'b1000000-0000-4000-8000-000000000001' $$), 1, 'suppliers: owner edits own business');
select is(pg_temp.n($$ update public.suppliers set keywords = 'hijack' where id = 'b1000000-0000-4000-8000-000000000002' $$), 0, 'suppliers: not another business');
reset role;

-- ---------------------------------------------------------------- supplier2 cannot reach supplier1's rows

select pg_temp.as_user('s2owner');
set local role authenticated;
select is((select count(*)::int from public.products where id = 'f6000000-0000-4000-8000-000000000001'), 0, 'products: another supplier cannot see the draft');
select throws_ok($$ insert into public.supplier_documents (supplier_id, kind, storage_path, file_name)
  values ('b1000000-0000-4000-8000-000000000001', 'bir', 'b1000000-0000-4000-8000-000000000001/x.pdf', 'x.pdf') $$,
  '42501', null, 'supplier_documents: another supplier cannot add');
reset role;

-- ---------------------------------------------------------------- admins look owners up through the function

select pg_temp.as_user('adm', 'aal2');
set local role authenticated;
select results_eq($$ select owner_id from public.admin_supplier_owners(array['b1000000-0000-4000-8000-000000000001'::uuid], null, null) $$,
  $$ select 'a1000000-0000-4000-8000-000000000001'::uuid $$, 'admin: owner of a supplier id');
select ok((select count(*) from public.admin_supplier_owners(null, null, '%PrintHaus%')) = 1, 'admin: owners by business name');
select results_eq($$ select supplier_id from public.admin_supplier_owners(null, array['a1000000-0000-4000-8000-000000000001'::uuid], null) $$,
  $$ select 'b1000000-0000-4000-8000-000000000001'::uuid $$, 'admin: businesses of an owner');
reset role;

select * from finish();
rollback;
