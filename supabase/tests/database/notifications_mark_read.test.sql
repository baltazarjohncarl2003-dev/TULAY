-- Marking notifications read: only the given ids (one workspace), only the caller's own; null marks all.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, raw_user_meta_data) values
  ('6a000000-0000-4000-8000-000000000001', 'nr1@test.ph', '{"role":"buyer"}'),
  ('6a000000-0000-4000-8000-000000000002', 'nr2@test.ph', '{"role":"buyer"}');
insert into public.notifications (user_id, title, body, link) values
  ('6a000000-0000-4000-8000-000000000001', 'Buy side', 'x', '/buyer/orders'),
  ('6a000000-0000-4000-8000-000000000001', 'Sell side', 'x', '/supplier/orders'),
  ('6a000000-0000-4000-8000-000000000002', 'Other user', 'x', '/buyer/orders');

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create temp table ids as select id, title from public.notifications where title in ('Buy side', 'Sell side', 'Other user');
grant select on ids to authenticated;

set local role authenticated;
select pg_temp.as_user('6a000000-0000-4000-8000-000000000001');
select public.mark_notifications_read((select array_agg(id) from ids where title in ('Buy side', 'Other user')));

reset role;
select ok((select read_at is not null from public.notifications where title = 'Buy side'), 'the given notification is read');
select ok((select read_at is null from public.notifications where title = 'Sell side'), 'the other workspace stays unread');
select ok((select read_at is null from public.notifications where title = 'Other user'), 'another user''s notification is untouched');

set local role authenticated;
select pg_temp.as_user('6a000000-0000-4000-8000-000000000001');
select public.mark_notifications_read();
reset role;
select ok((select read_at is not null from public.notifications where title = 'Sell side'), 'null marks everything');

select * from finish();
rollback;
