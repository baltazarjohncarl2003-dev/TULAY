alter type public.product_status add value 'archived';

-- Keep the listing row so existing orders, reservations, and messages retain their references.
create function public.archive_product(p_product_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  current_status public.product_status;
begin
  select p.status into current_status
  from public.products p
  join public.suppliers s on s.id = p.supplier_id
  where p.id = p_product_id and s.owner_id = uid
  for update of p;

  if current_status is null then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if current_status = 'archived' then
    return;
  end if;

  update public.products set status = 'archived' where id = p_product_id;
  insert into public.product_status_history (product_id, from_status, to_status, reason, actor_id)
  values (p_product_id, current_status, 'archived', 'Deleted by seller', uid);
  perform private.audit('product.archive', 'products', p_product_id::text, jsonb_build_object('from', current_status));
end $$;

revoke all on function public.archive_product(uuid) from public, anon;
grant execute on function public.archive_product(uuid) to authenticated;

create function private.guard_archived_product() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'archived' then
    raise exception 'This listing has been deleted' using errcode = '22023';
  end if;
  return new;
end $$;

-- Review and resubmission set status. Stock adjustments for existing orders can still proceed.
create trigger products_guard_archived
before update of status on public.products
for each row execute function private.guard_archived_product();

create function public.update_storefront_profile(
  p_business_name text,
  p_category_slug text,
  p_city text,
  p_province text,
  p_moq integer,
  p_lead_days integer,
  p_description text,
  p_business_type public.business_type,
  p_years_operating integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.require_verified_supplier();
  cat uuid := private.category_id(p_category_slug);
begin
  update public.suppliers set
    business_name = btrim(p_business_name), category_id = cat, city = btrim(p_city),
    province = btrim(p_province), moq = p_moq, lead_days = p_lead_days,
    description = btrim(p_description), business_type = p_business_type, years_operating = p_years_operating
  where id = sid and status = 'verified';

  if not found then
    raise exception 'A verified seller is required to update the storefront' using errcode = '42501';
  end if;
  perform private.audit('supplier.storefront_update', 'suppliers', sid::text);
end $$;

revoke all on function public.update_storefront_profile(text, text, text, text, integer, integer, text, public.business_type, integer) from public, anon;
grant execute on function public.update_storefront_profile(text, text, text, text, integer, integer, text, public.business_type, integer) to authenticated;
