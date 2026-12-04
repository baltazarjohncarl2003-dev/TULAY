-- Files on buyer requests: up to 10 photos or documents per RFQ, 10 MB each.
-- A buyer stages uploads in the private `rfq-files` bucket at <uuid>.<ext> (before the RFQ exists), then
-- set_rfq_attachments links them. Ownership is the object's owner_id (set by the Storage API from the JWT), not a
-- folder: a <user id>/ folder would put the buyer's id in the signed URL of a public board file (review 2026-12-04).
-- Nobody reads the table or the bucket directly: the app asks rfq_attachments_for / rfq_attachment_path, which
-- answer only for RFQs the caller may see, and the server signs a short-lived URL for the file.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rfq-files', 'rfq-files', false, 10485760, array[
  'image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);

create table public.rfq_attachments (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfqs (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null,
  size_bytes bigint not null,
  sort_order integer not null,
  created_at timestamptz not null default now()
);
create index rfq_attachments_rfq_idx on public.rfq_attachments (rfq_id);

-- RLS on, no policies and no grants: every read and write goes through the functions below.
alter table public.rfq_attachments enable row level security;
revoke all on public.rfq_attachments from anon, authenticated;

-- Who may see an RFQ's files: the same people as the rfqs select policy (buyer, invited supplier, support),
-- plus anyone while the request is on the public board.
create function private.can_see_rfq_files(r public.rfqs) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    r.buyer_id = auth.uid()
    or public.has_admin_role('support')
    or exists (select 1 from public.rfq_invites i where i.rfq_id = r.id and i.supplier_id = public.my_supplier_id())
    or private.on_board(r), false);
$$;

-- True when a file is linked to a request. Security definer: the storage delete policy cannot read the table itself.
create function public.rfq_file_attached(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rfq_attachments where storage_path = p_path);
$$;

-- True while the caller has room to stage another file. Only unattached files count: attached ones cannot be
-- deleted, so counting them would lock out a buyer after a few requests.
create function public.rfq_files_has_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from storage.objects o
          where o.bucket_id = 'rfq-files' and o.owner_id = auth.uid()::text
            and not exists (select 1 from public.rfq_attachments a where a.storage_path = o.name))
    < coalesce(private.setting_int('upload_max_files_per_folder'), 50);
$$;

-- Private bucket. An active account uploads <uuid>.<ext> at the root (no folders), and reads and deletes only
-- its own files. A file linked to a request cannot be deleted until set_rfq_attachments unlinks it.
create policy "rfq-files: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'rfq-files'
    and (select public.is_active_user())
    and owner_id = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}\.(jpg|png|webp|pdf|docx|xlsx)$'
    and (select public.rfq_files_has_room())
  );
create policy "rfq-files: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'rfq-files' and owner_id = (select auth.uid())::text);
create policy "rfq-files: owner deletes unattached" on storage.objects for delete to authenticated
  using (
    bucket_id = 'rfq-files'
    and owner_id = (select auth.uid())::text
    and not public.rfq_file_attached(name)
  );

-- Buyer: set the files on an own request, in order. p_files = [{"path": "<uuid>.<ext>", "fileName": "..."}].
-- Only while the request can be edited (draft, needs information): files cannot change after BUYSON reviewed
-- them, since a board request's files are public. Files not in the list are unlinked and their paths returned,
-- so the app can delete them from storage. Type and size are read from the stored file, never from the caller.
create function public.set_rfq_attachments(p_rfq_id uuid, p_files jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user(); -- signed in and active
  r public.rfqs;
  n integer;
  removed text[];
begin
  select * into r from public.rfqs where id = p_rfq_id and buyer_id = uid for update;
  if r.id is null then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if r.status not in ('draft', 'needs_information') then
    raise exception 'Files can only be changed before the request is sent for review' using errcode = '22023';
  end if;
  if p_files is null or jsonb_typeof(p_files) <> 'array' then
    raise exception 'Files must be a list' using errcode = '22023';
  end if;
  n := jsonb_array_length(p_files);
  if n > 10 then
    raise exception 'Attach up to 10 files' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_files) f
             where jsonb_typeof(f) <> 'object' or btrim(coalesce(f ->> 'fileName', '')) = '' or f ->> 'path' is null) then
    raise exception 'Each file needs a path and a name' using errcode = '22023';
  end if;
  if (select count(distinct f ->> 'path') from jsonb_array_elements(p_files) f) <> n then
    raise exception 'A file is listed twice' using errcode = '22023';
  end if;
  -- Each file must be the caller's own upload (owner_id), with the type and size the Storage API recorded.
  if exists (select 1 from jsonb_array_elements(p_files) f
             where not exists (select 1 from storage.objects o
                               where o.bucket_id = 'rfq-files' and o.name = f ->> 'path' and o.owner_id = uid::text
                                 and o.metadata ->> 'mimetype' is not null and o.metadata ->> 'size' is not null)) then
    raise exception 'A file is missing. Please upload it again.' using errcode = '22023';
  end if;
  if exists (select 1 from public.rfq_attachments a join jsonb_array_elements(p_files) f on a.storage_path = f ->> 'path'
             where a.rfq_id <> p_rfq_id) then
    raise exception 'A file is already attached to another request' using errcode = '22023';
  end if;

  with gone as (
    delete from public.rfq_attachments a
    where a.rfq_id = p_rfq_id
      and not exists (select 1 from jsonb_array_elements(p_files) f where f ->> 'path' = a.storage_path)
    returning a.storage_path
  )
  select coalesce(array_agg(storage_path), '{}') into removed from gone;

  insert into public.rfq_attachments (rfq_id, storage_path, file_name, mime_type, size_bytes, sort_order)
  select p_rfq_id, o.name, left(btrim(f.v ->> 'fileName'), 200), o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint, f.ord::integer
  from jsonb_array_elements(p_files) with ordinality as f (v, ord)
  join storage.objects o on o.bucket_id = 'rfq-files' and o.name = f.v ->> 'path'
  on conflict (storage_path) do update set file_name = excluded.file_name, sort_order = excluded.sort_order
    where rfq_attachments.rfq_id = excluded.rfq_id;
  -- A file attached to another request meanwhile (two saves at once) is skipped by the conflict rule above.
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p_files) then
    raise exception 'A file is already attached to another request' using errcode = '22023';
  end if;

  return removed;
end $$;

-- Anyone: the files of the given requests (100 at most) that the caller may see. The storage path only for the
-- request's own buyer, who passes it back to keep a file when editing a draft; everyone else opens /rfq-files/<id>.
create function public.rfq_attachments_for(p_rfq_ids uuid[])
returns table (id uuid, rfq_id uuid, file_name text, mime_type text, size_bytes bigint, sort_order integer, storage_path text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.rfq_id, a.file_name, a.mime_type, a.size_bytes, a.sort_order,
    case when r.buyer_id = auth.uid() then a.storage_path end
  from public.rfq_attachments a join public.rfqs r on r.id = a.rfq_id
  where a.rfq_id = any (p_rfq_ids[1:100]) and private.can_see_rfq_files(r)
  order by a.rfq_id, a.sort_order;
$$;

-- Anyone: where one file is stored, or null when the caller may not see it. The server signs a URL from this.
create function public.rfq_attachment_path(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select a.storage_path
  from public.rfq_attachments a join public.rfqs r on r.id = a.rfq_id
  where a.id = p_id and private.can_see_rfq_files(r);
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.rfq_files_has_room(),
  public.rfq_file_attached(text),
  public.set_rfq_attachments(uuid, jsonb),
  public.rfq_attachments_for(uuid[]),
  public.rfq_attachment_path(uuid)
  from public, anon;
grant execute on function public.rfq_files_has_room(), public.rfq_file_attached(text), public.set_rfq_attachments(uuid, jsonb)
  to authenticated;
grant execute on function public.rfq_attachments_for(uuid[]), public.rfq_attachment_path(uuid) to anon, authenticated;
