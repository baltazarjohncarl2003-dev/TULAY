-- RFQ attachments: buyers stage files they own (owner_id, no folders) and link them to their own request while it
-- can be edited; only the buyer, invited suppliers and support see a private request's files; anyone sees an
-- approved board request's files; only unattached files count toward the upload cap.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Buyer B, buyer B2, invited supplier S1, uninvited supplier S2, support admin.
insert into auth.users (id, email, raw_user_meta_data) values
  ('7a000000-0000-4000-8000-000000000001', 'attb@test.ph', '{"role":"buyer"}'),
  ('7a000000-0000-4000-8000-000000000002', 'attb2@test.ph', '{"role":"buyer"}'),
  ('7a000000-0000-4000-8000-000000000003', 'atts1@test.ph', '{"role":"supplier"}'),
  ('7a000000-0000-4000-8000-000000000004', 'atts2@test.ph', '{"role":"supplier"}'),
  ('7a000000-0000-4000-8000-000000000005', 'attadm@test.ph', '{}');
update public.profiles set role = 'admin' where id = '7a000000-0000-4000-8000-000000000005';
insert into public.admin_roles (user_id, sub_role) values ('7a000000-0000-4000-8000-000000000005', 'support');
-- auto_invites off so approval invites nobody by itself.
insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description,
  status, delivery_areas, auto_invites)
values
  ('7b000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000003', 'Att One', 'Att One',
   (select id from public.categories where slug = 'custom-shirts'), 'Pasig', 'Metro Manila', 10, 7, 'x', 'verified', '{"Metro Manila"}', false),
  ('7b000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000004', 'Att Two', 'Att Two',
   (select id from public.categories where slug = 'custom-shirts'), 'Pasig', 'Metro Manila', 10, 7, 'x', 'verified', '{"Metro Manila"}', false);

create function pg_temp.as_user(p_id text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
$$;
create function pg_temp.rfq(p text) returns uuid language sql security definer as $$
  select id from public.rfqs where product = p
$$;
-- An attachment's id by file name, read with full rights (callers cannot read the table).
create function pg_temp.att(p text) returns uuid language sql security definer as $$
  select id from public.rfq_attachments where file_name = p
$$;
create function pg_temp.files(variadic p text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('path', x, 'fileName', x) order by ord) from unnest(p) with ordinality as t (x, ord)
$$;
-- A request with every required field, kept as a draft until submitted.
create function pg_temp.draft(p_key text, p_product text) returns uuid language sql as $$
  select public.save_rfq(null, p_key::uuid, p_product, 'custom-shirts', 'Caps', 'Black', 40, 'pcs',
    'Quezon City', 'Metro Manila', current_date + 30, null, true, 'any', false, false)
$$;
create function pg_temp.submit(p_product text) returns uuid language sql as $$
  select public.save_rfq(pg_temp.rfq(p_product), null, p_product, 'custom-shirts', 'Caps', 'Black', 40, 'pcs',
    'Quezon City', 'Metro Manila', current_date + 30, null, true, 'any', false, true)
$$;
grant execute on function pg_temp.as_user(text, text), pg_temp.as_anon(), pg_temp.rfq(text), pg_temp.att(text),
  pg_temp.files(text[]), pg_temp.draft(text, text), pg_temp.submit(text) to authenticated, anon;
set local role authenticated;

-- ------------------------------------------------------------ staging uploads
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select pg_temp.draft('7c000000-0000-4000-8000-000000000001', 'Private caps');
select pg_temp.draft('7c000000-0000-4000-8000-000000000002', 'Board caps');
select pg_temp.draft('7c000000-0000-4000-8000-000000000003', 'Draft caps');
select public.set_rfq_board(pg_temp.rfq('Board caps'), true);

select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id, metadata) values
       ('rfq-files', '7d000000-0000-4000-8000-000000000001.png', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"image/png","size":1234}'),
       ('rfq-files', '7d000000-0000-4000-8000-000000000002.pdf', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"application/pdf","size":99}'),
       ('rfq-files', '7d000000-0000-4000-8000-000000000003.png', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"image/png","size":5}'),
       ('rfq-files', '7d000000-0000-4000-8000-000000000006.png', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"image/png","size":6}') $$,
  'a buyer stages files they own');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id, metadata) values
       ('rfq-files', '7d000000-0000-4000-8000-0000000000f1.png', '7a000000-0000-4000-8000-000000000002', '{"mimetype":"image/png","size":1}') $$,
  '42501', null, 'a buyer cannot stage a file as someone else');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id, metadata) values
       ('rfq-files', '7a000000-0000-4000-8000-000000000001/x.png', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"image/png","size":1}') $$,
  '42501', null, 'files cannot go in folders (a folder would show the buyer''s id in the URL)');

select pg_temp.as_user('7a000000-0000-4000-8000-000000000002');
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('rfq-files', '7d000000-0000-4000-8000-000000000004.png', '7a000000-0000-4000-8000-000000000002', '{"mimetype":"image/png","size":7}');
select is((select count(*)::int from storage.objects where bucket_id = 'rfq-files'), 1, 'a user lists only their own staged files');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'), pg_temp.files('7d000000-0000-4000-8000-000000000004.png')) $$,
  '42501', null, 'another buyer cannot attach files to the request');

-- ------------------------------------------------------------ attaching
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select is(
  public.set_rfq_attachments(pg_temp.rfq('Private caps'),
    pg_temp.files('7d000000-0000-4000-8000-000000000001.png', '7d000000-0000-4000-8000-000000000002.pdf')),
  '{}'::text[], 'the buyer attaches staged files to a draft; nothing was detached');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'), pg_temp.files('7d000000-0000-4000-8000-000000000004.png')) $$,
  '22023', 'A file is missing. Please upload it again.', 'attaching another user''s file is refused');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'), pg_temp.files('7d000000-0000-4000-8000-000000000005.png')) $$,
  '22023', null, 'a file that was never uploaded is refused');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Board caps'), pg_temp.files('7d000000-0000-4000-8000-000000000001.png')) $$,
  '22023', 'A file is already attached to another request', 'one file cannot sit on two requests');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'),
       (select jsonb_agg(jsonb_build_object('path', '7d000000-0000-4000-8000-000000000001.png', 'fileName', 'a')) from generate_series(1, 11))) $$,
  '22023', 'Attach up to 10 files', '11 files are refused');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'),
       pg_temp.files('7d000000-0000-4000-8000-000000000001.png', '7d000000-0000-4000-8000-000000000001.png')) $$,
  '22023', 'A file is listed twice', 'a file listed twice is refused');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'), '{"path":"x"}'::jsonb) $$,
  '22023', 'Files must be a list', 'a non-list is refused');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'),
       '[{"path":"7d000000-0000-4000-8000-000000000001.png","fileName":"  "}]'::jsonb) $$,
  '22023', 'Each file needs a path and a name', 'a blank file name is refused');
select is(
  (select array_agg(mime_type || ':' || size_bytes || ':' || sort_order order by sort_order)
   from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')])),
  array['image/png:1234:1', 'application/pdf:99:2'], 'type and size are copied from the stored file, in order');
select is((select storage_path from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')]) where sort_order = 1),
  '7d000000-0000-4000-8000-000000000001.png', 'the buyer gets each file''s path, to keep it when editing');
select throws_ok($$ select * from public.rfq_attachments $$, '42501', null, 'nobody reads the table directly');
update storage.objects set metadata = '{"mimetype":"image/png","size":1}' where bucket_id = 'rfq-files';
select is((select metadata ->> 'size' from storage.objects where name = '7d000000-0000-4000-8000-000000000002.pdf'),
  '99', 'a buyer cannot rewrite the recorded type or size');

-- The Storage API sets this for its own deletes; without it a trigger refuses any direct delete.
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name = '7d000000-0000-4000-8000-000000000001.png';
select is(public.rfq_file_attached('7d000000-0000-4000-8000-000000000001.png'), true, 'an attached file is flagged');

select public.set_rfq_attachments(pg_temp.rfq('Board caps'), pg_temp.files('7d000000-0000-4000-8000-000000000003.png'));
select pg_temp.submit('Private caps');
select pg_temp.submit('Board caps');
select throws_ok(
  $$ select public.set_rfq_attachments(pg_temp.rfq('Private caps'), pg_temp.files('7d000000-0000-4000-8000-000000000002.pdf')) $$,
  '22023', 'Files can only be changed before the request is sent for review', 'files are locked once the request is sent for review');

set local role anon;
select pg_temp.as_anon();
select is((select count(*)::int from public.rfq_attachments_for(array[pg_temp.rfq('Board caps')])), 0,
  'a board request''s files stay hidden until BUYSON approves it');

-- ------------------------------------------------------------ who sees a private request's files
set local role authenticated;
select pg_temp.as_user('7a000000-0000-4000-8000-000000000005', 'aal2');
select set_config('test.rfq1', pg_temp.rfq('Private caps')::text, true) is not null as stashed \gset
select set_config('test.rfq2', pg_temp.rfq('Board caps')::text, true) is not null as stashed \gset
set local role service_role;
select public.system_review_rfq(current_setting('test.rfq1')::uuid, false);
select public.system_review_rfq(current_setting('test.rfq2')::uuid, false);
reset role;
select private.invite(pg_temp.rfq('Private caps'), '7b000000-0000-4000-8000-000000000001', false);
set local role authenticated;
select is((select count(*)::int from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')])), 2, 'support sees the files');

select pg_temp.as_user('7a000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')])), 0,
  'an uninvited supplier sees no files of a private request');
select is(public.rfq_attachment_path(pg_temp.att('7d000000-0000-4000-8000-000000000001.png')), null, 'and gets no path');
select is((select count(*)::int from storage.objects where bucket_id = 'rfq-files'), 0, 'and cannot list the bucket');

select pg_temp.as_user('7a000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')])), 2, 'an invited supplier sees the files');
select is((select count(storage_path)::int from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')])), 0,
  'but not where they are stored');
select is(public.rfq_attachment_path(pg_temp.att('7d000000-0000-4000-8000-000000000001.png')),
  '7d000000-0000-4000-8000-000000000001.png', 'and gets the path');

set local role anon;
select pg_temp.as_anon();
select is((select count(*)::int from public.rfq_attachments_for(array[pg_temp.rfq('Private caps')])), 0,
  'a visitor sees no files of a private request');
select is(public.rfq_attachment_path(pg_temp.att('7d000000-0000-4000-8000-000000000001.png')), null, 'and gets no path');
select throws_ok($$ select public.set_rfq_attachments(pg_temp.rfq('Board caps'), '[]'::jsonb) $$, '42501', null,
  'a visitor cannot attach files');

-- ------------------------------------------------------------ board requests are public while on the board
select is((select file_name from public.rfq_attachments_for(array[pg_temp.rfq('Board caps'), pg_temp.rfq('Private caps')])),
  '7d000000-0000-4000-8000-000000000003.png', 'a visitor sees an approved board request''s files only');
select is(public.rfq_attachment_path(pg_temp.att('7d000000-0000-4000-8000-000000000003.png')),
  '7d000000-0000-4000-8000-000000000003.png', 'and gets the path');

set local role authenticated;
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select public.set_rfq_board(pg_temp.rfq('Board caps'), false);
set local role anon;
select pg_temp.as_anon();
select is(public.rfq_attachment_path(pg_temp.att('7d000000-0000-4000-8000-000000000003.png')), null,
  'taken off the board, its files are private again');

-- ------------------------------------------------------------ detaching and the upload cap
set local role authenticated;
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select public.set_rfq_attachments(pg_temp.rfq('Draft caps'), pg_temp.files('7d000000-0000-4000-8000-000000000006.png'));
select is(public.set_rfq_attachments(pg_temp.rfq('Draft caps'), '[]'::jsonb),
  array['7d000000-0000-4000-8000-000000000006.png'], 'detaching returns the removed path');
-- Now 06 is free to delete; 01, 02 and 03 are still attached and stay.
delete from storage.objects where bucket_id = 'rfq-files';

reset role;
update public.platform_settings set value = '1' where key = 'upload_max_files_per_folder';
set local role authenticated;
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id, metadata) values
       ('rfq-files', '7d000000-0000-4000-8000-000000000007.png', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"image/png","size":1}') $$,
  'attached files do not count toward the upload cap');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id, metadata) values
       ('rfq-files', '7d000000-0000-4000-8000-000000000008.png', '7a000000-0000-4000-8000-000000000001', '{"mimetype":"image/png","size":1}') $$,
  '42501', null, 'unattached files do');

-- Checked with full rights, so the results above are not just RLS hiding rows from the reader.
reset role;
select is(
  (select array_agg(name order by name) from storage.objects where bucket_id = 'rfq-files'),
  array['7d000000-0000-4000-8000-000000000001.png', '7d000000-0000-4000-8000-000000000002.pdf', '7d000000-0000-4000-8000-000000000003.png',
        '7d000000-0000-4000-8000-000000000004.png', '7d000000-0000-4000-8000-000000000007.png'],
  'attached files survive a delete, detached and deleted ones go, another user''s file is untouched');

select * from finish();
rollback;
