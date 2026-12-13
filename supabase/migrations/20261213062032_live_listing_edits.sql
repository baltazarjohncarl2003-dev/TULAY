-- Owner decision 2026-12-08: a verified supplier edits its live listings (details, options, images) at any time,
-- and the edits go live at once: no second review. Every edit is still audited, and an admin can still take a
-- listing down. Supersedes security audit 2026-12-01 finding 9 (images of a live listing locked).
-- Store details are edited through update_storefront_profile (20261211010000). A deleted (archived) listing stays
-- read-only.

-- ---------------------------------------------------------------- listing details: status unchanged
create or replace function public.update_product(
  p_product_id uuid,
  p_category_slug text,
  p_title text,
  p_description text,
  p_moq integer,
  p_unit public.product_unit,
  p_indicative_price_centavos bigint,
  p_lead_days integer,
  p_return_class public.return_class,
  p_listing_type public.listing_type,
  p_price_tiers jsonb default '[]'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.require_verified_supplier();
  cat uuid := private.category_id(p_category_slug);
  cur public.products;
begin
  select * into cur from public.products where id = p_product_id and supplier_id = sid for update;
  if cur.id is null then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if cur.status = 'archived' then
    raise exception 'This listing has been deleted' using errcode = '22023';
  end if;

  update public.products set
    category_id = cat, title = btrim(p_title), description = btrim(p_description), moq = p_moq, unit = p_unit,
    indicative_price_centavos = p_indicative_price_centavos, lead_days = p_lead_days,
    return_class = p_return_class, listing_type = p_listing_type
  where id = p_product_id;
  perform private.write_price_tiers(p_product_id, p_moq, p_price_tiers);
  -- No review step any more, so the audit row keeps what buyers saw before the edit.
  perform private.audit('product.update', 'products', p_product_id::text, jsonb_build_object(
    'status', cur.status, 'title', cur.title, 'price_centavos', cur.indicative_price_centavos, 'moq', cur.moq,
    'unit', cur.unit, 'return_class', cur.return_class));
end $$;

-- ---------------------------------------------------------------- listing options: status unchanged
create or replace function public.set_product_variants(p_product_id uuid, p_variants jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.require_verified_supplier();
  cur public.product_status;
  v jsonb;
  i integer := 0;
begin
  select status into cur from public.products where id = p_product_id and supplier_id = sid for update;
  if cur is null then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if cur = 'archived' then
    raise exception 'This listing has been deleted' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_variants, '[]')) <> 'array' or jsonb_array_length(coalesce(p_variants, '[]')) > 50 then
    raise exception 'Up to 50 options' using errcode = '22023';
  end if;
  update public.product_variants set active = false where product_id = p_product_id;
  for v in select * from jsonb_array_elements(coalesce(p_variants, '[]')) loop
    if jsonb_typeof(v -> 'priceDeltaCentavos') not in ('number') or (v ->> 'priceDeltaCentavos') !~ '^-?[0-9]+$' then
      raise exception 'Option prices are whole centavos' using errcode = '22023';
    end if;
    insert into public.product_variants (product_id, name, price_delta_centavos, sort_order, active)
    values (p_product_id, btrim(v ->> 'name'), (v ->> 'priceDeltaCentavos')::bigint, i, true)
    on conflict (product_id, name) do update set price_delta_centavos = excluded.price_delta_centavos,
      sort_order = excluded.sort_order, active = true;
    i := i + 1;
  end loop;
  perform private.audit('product.variants', 'products', p_product_id::text, jsonb_build_object('count', i));
end $$;

-- ---------------------------------------------------------------- listing images: the verified owner, any status
drop policy "product_media: owner adds before approval" on public.product_media;
create policy "product_media: owner adds" on public.product_media for insert to authenticated
  with check (
    (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where p.id = product_id and p.status <> 'archived'
        and s.id = (select public.my_supplier_id()) and s.status = 'verified'
        and split_part(storage_path, '/', 1) = s.id::text
    )
  );

-- Removing images: like adding, only a verified supplier (not suspended or restricted) and never on a deleted listing.
drop policy "product_media: owner removes" on public.product_media;
create policy "product_media: owner removes" on public.product_media for delete to authenticated
  using (
    (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where p.id = product_id and p.status <> 'archived'
        and s.id = (select public.my_supplier_id()) and s.status = 'verified'
    )
  );

drop policy "product-media: owner deletes" on storage.objects;
create policy "product-media: owner deletes" on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-media'
    and (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where s.id::text = (storage.foldername(name))[1] and p.id::text = (storage.foldername(name))[2]
        and s.id = (select public.my_supplier_id()) and s.status = 'verified' and p.status <> 'archived'
    )
  );

-- Uploads (from audit_hardening) gain the same deleted-listing check.
drop policy "product-media: owner uploads" on storage.objects;
create policy "product-media: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-media'
    and (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where s.id::text = (storage.foldername(name))[1] and p.id::text = (storage.foldername(name))[2]
        and s.id = (select public.my_supplier_id()) and s.status = 'verified' and p.status <> 'archived'
    )
    and public.upload_folder_has_room('product-media', (storage.foldername(name))[1] || '/' || (storage.foldername(name))[2])
  );

-- Image changes on a live listing skip review, so each one is audited. Security definer: private.audit is not
-- callable by the signed-in user who fires the trigger.
create function private.audit_product_media() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('product.media_add', 'products', new.product_id::text, jsonb_build_object('path', new.storage_path));
    return new;
  end if;
  perform private.audit('product.media_remove', 'products', old.product_id::text, jsonb_build_object('path', old.storage_path));
  return old;
end $$;
create trigger product_media_audit after insert or delete on public.product_media
  for each row execute function private.audit_product_media();

-- ---------------------------------------------------------------- stock: refused on a deleted listing
-- Same as audit_fixes_2 apart from the archived check. Order reservations and releases do not use this function.
create or replace function public.set_stock(p_product_id uuid, p_variant_id uuid, p_stock integer, p_expected integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.require_verified_supplier();
  old integer;
  st public.product_status;
begin
  select status into st from public.products where id = p_product_id and supplier_id = sid;
  if st is null then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if st = 'archived' then
    raise exception 'This listing has been deleted' using errcode = '22023';
  end if;
  if p_stock is not null and p_stock < 0 then
    raise exception 'Stock cannot be negative' using errcode = '22023';
  end if;
  if p_variant_id is null then
    select stock into old from public.products where id = p_product_id for update;
  else
    select stock into old from public.product_variants where id = p_variant_id and product_id = p_product_id for update;
    if not found then
      raise exception 'Option not found' using errcode = 'P0002';
    end if;
  end if;
  if old is distinct from p_expected then
    raise exception 'Stock changed to % since you opened this page (an order or cancellation). Check it and save again.',
      coalesce(old::text, 'not tracked') using errcode = '22023';
  end if;
  if p_variant_id is null then
    update public.products set stock = p_stock where id = p_product_id;
  else
    update public.product_variants set stock = p_stock where id = p_variant_id;
  end if;
  if coalesce(p_stock, 0) <> coalesce(old, 0) then
    insert into public.stock_movements (product_id, variant_id, delta, reason, actor_id)
    values (p_product_id, p_variant_id, coalesce(p_stock, 0) - coalesce(old, 0), 'adjust', auth.uid());
  end if;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
