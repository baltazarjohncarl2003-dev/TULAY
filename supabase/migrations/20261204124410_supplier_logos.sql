-- Company logos: one public image per supplier, shown on cards, directory rows and the storefront.
-- Files live in the public `supplier-logos` bucket at <supplier id>/<file>.

alter table public.suppliers
  add column logo_path text,
  -- A supplier may only point at a file in its own folder.
  add constraint suppliers_logo_path_own_folder
    check (logo_path is null or (logo_path like id::text || '/%' and length(logo_path) <= 200));

grant select (logo_path) on public.suppliers to anon, authenticated;
-- The existing "suppliers: owner edits listing details" policy limits this to the owner's own row.
grant update (logo_path) on public.suppliers to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('supplier-logos', 'supplier-logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

-- Public bucket: anyone may read by URL. Writes only into <your supplier id>/ by an active account;
-- setSupplierLogo deletes the old files, the folder cap stops a runaway client.
create policy "supplier-logos: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'supplier-logos'
    and (select public.is_active_user())
    and (storage.foldername(name))[1] = (select public.my_supplier_id())::text
    and public.upload_folder_has_room('supplier-logos', (storage.foldername(name))[1])
  );
create policy "supplier-logos: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'supplier-logos' and (storage.foldername(name))[1] = (select public.my_supplier_id())::text);
create policy "supplier-logos: owner deletes" on storage.objects for delete to authenticated
  using (
    bucket_id = 'supplier-logos'
    and (select public.is_active_user())
    and (storage.foldername(name))[1] = (select public.my_supplier_id())::text
  );
