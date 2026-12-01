-- Security audit 2026-12-01, batch 3 (storage).

-- ---------------------------------------------------------------- finding 8: uploads follow the order state

-- The buyer upload policies only checked that the order was theirs, so an unpaid or cancelled order (and a new one
-- every time) took files without limit. Each policy now applies the order-state rule of the function that records
-- the file: add_artwork (paid or confirmed, proof not yet approved) and open_claim (delivered or completed).
drop policy "order-files: buyer uploads artwork" on storage.objects;
create policy "order-files: buyer uploads artwork" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'order-files' and (storage.foldername(name))[2] = 'artwork' and (select public.is_active_user())
    and exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1] and o.buyer_id = (select auth.uid())
                  and o.status in ('paid', 'confirmed') and o.proof_approved_at is null)
    and public.upload_folder_has_room('order-files', (storage.foldername(name))[1] || '/artwork')
  );

drop policy "order-files: buyer uploads claim evidence" on storage.objects;
create policy "order-files: buyer uploads claim evidence" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'order-files' and (storage.foldername(name))[2] = 'claims' and (select public.is_active_user())
    and exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1] and o.buyer_id = (select auth.uid())
                  and o.status in ('delivered', 'completed') and o.delivered_at is not null)
    and public.upload_folder_has_room('order-files', (storage.foldername(name))[1] || '/claims')
  );

-- ---------------------------------------------------------------- finding 9: approved listing images are locked

-- A supplier deleted the reviewed image of an approved listing and uploaded other bytes at the same path; the listing
-- stayed approved. The file of an approved listing's media row can no longer be deleted (so its path can never be
-- reused), and neither can the row (the supplier UI already hides Remove on approved listings).
drop policy "product-media: owner deletes" on storage.objects;
create policy "product-media: owner deletes" on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-media'
    and (select public.is_active_user())
    and exists (
      select 1 from public.suppliers s
      where s.id::text = (storage.foldername(name))[1] and s.owner_id = (select auth.uid())
    )
    and not exists (
      select 1 from public.product_media m join public.products p on p.id = m.product_id
      where m.storage_path = objects.name and p.status = 'approved'
    )
  );

drop policy "product_media: owner removes" on public.product_media;
create policy "product_media: owner removes" on public.product_media for delete to authenticated
  using (
    (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where p.id = product_id and s.owner_id = (select auth.uid()) and p.status <> 'approved'
    )
  );
