-- Shopee-style address book (2026-12-18): every user has one default delivery address, and a supplier picks its
-- courier pickup address from the same book. The pickup row keeps a copy (courier booking reads it) that follows
-- later edits of the chosen address.

-- ---------------------------------------------------------------- one default address per user

alter table public.addresses add column is_default boolean not null default false;
create unique index addresses_one_default on public.addresses (user_id) where is_default;

-- Existing users: the oldest address becomes the default.
update public.addresses a set is_default = true
where a.id = (select b.id from public.addresses b where b.user_id = a.user_id order by b.created_at, b.id limit 1);

-- Clients never write is_default directly (no column grant): the first address becomes the default here, and
-- set_default_address moves it.
create function private.address_first_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.is_default := not exists (select 1 from public.addresses where user_id = new.user_id and is_default);
  return new;
end $$;
create trigger addresses_first_default before insert on public.addresses
  for each row execute function private.address_first_default();

-- Deleting the default promotes the newest remaining address, so a user with addresses always has a default.
create function private.address_keep_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.is_default then
    update public.addresses set is_default = true
    where id = (select id from public.addresses where user_id = old.user_id order by created_at desc, id desc limit 1);
  end if;
  return null;
end $$;
create trigger addresses_keep_default after delete on public.addresses
  for each row execute function private.address_keep_default();

create function public.set_default_address(p_address_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from public.addresses where id = p_address_id and user_id = uid) then
    raise exception 'Address not found' using errcode = 'P0002';
  end if;
  -- Clear first: the unique index allows one default per user at any moment.
  update public.addresses set is_default = false where user_id = uid and is_default and id <> p_address_id;
  update public.addresses set is_default = true where id = p_address_id and not is_default;
end $$;
revoke all on function public.set_default_address(uuid) from public, anon;
grant execute on function public.set_default_address(uuid) to authenticated;

-- ---------------------------------------------------------------- supplier pickup address from the book

alter table public.supplier_pickup_settings
  add column address_id uuid references public.addresses (id) on delete set null;

create function public.set_pickup_from_address(p_address_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.my_verified_supplier();
  a public.addresses;
begin
  select * into a from public.addresses where id = p_address_id and user_id = auth.uid();
  if not found then
    raise exception 'Address not found' using errcode = 'P0002';
  end if;
  -- Vehicle and parcel weight are kept on update; a new row starts with the table defaults.
  insert into public.supplier_pickup_settings
    (supplier_id, sender_name, phone, line1, line2, barangay, city, province, postal_code, lat, lng, address_id)
  values (sid, a.recipient, a.phone, a.line1, a.line2, a.barangay, a.city, a.province, a.postal_code, a.lat, a.lng, a.id)
  on conflict (supplier_id) do update set
    sender_name = excluded.sender_name, phone = excluded.phone, line1 = excluded.line1, line2 = excluded.line2,
    barangay = excluded.barangay, city = excluded.city, province = excluded.province,
    postal_code = excluded.postal_code, lat = excluded.lat, lng = excluded.lng, address_id = excluded.address_id;
end $$;
revoke all on function public.set_pickup_from_address(uuid) from public, anon;
grant execute on function public.set_pickup_from_address(uuid) to authenticated;

-- Editing the chosen address updates the pickup copy. A change the pickup table refuses (for example a one-letter
-- city) fails the address edit too, so the two never drift apart.
create function private.address_sync_pickup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.supplier_pickup_settings set
    sender_name = new.recipient, phone = new.phone, line1 = new.line1, line2 = new.line2, barangay = new.barangay,
    city = new.city, province = new.province, postal_code = new.postal_code, lat = new.lat, lng = new.lng
  where address_id = new.id;
  return null;
end $$;
create trigger addresses_sync_pickup after update of recipient, phone, line1, line2, barangay, city, province, postal_code, lat, lng
  on public.addresses for each row execute function private.address_sync_pickup();

-- Typing a pickup address by hand detaches it from the book (same signature and body as 20261127124305_lalamove.sql,
-- plus address_id = null).
create or replace function public.set_pickup_settings(
  p_sender_name text, p_phone text, p_line1 text, p_line2 text, p_barangay text, p_city text, p_province text,
  p_postal_code text, p_parcel_weight_grams integer,
  p_lat numeric default null, p_lng numeric default null, p_service_type text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid := private.my_verified_supplier();
begin
  -- A lone coordinate, swapped values or a point outside the Philippines fail the table checks (23514).
  insert into public.supplier_pickup_settings
    (supplier_id, sender_name, phone, line1, line2, barangay, city, province, postal_code, parcel_weight_grams,
     lat, lng, lalamove_service_type, address_id)
  values (sid, btrim(p_sender_name), btrim(p_phone), btrim(p_line1), btrim(coalesce(p_line2, '')), btrim(coalesce(p_barangay, '')),
    btrim(p_city), btrim(p_province), btrim(coalesce(p_postal_code, '')), p_parcel_weight_grams,
    p_lat, p_lng, nullif(btrim(p_service_type), ''), null)
  on conflict (supplier_id) do update set
    sender_name = excluded.sender_name, phone = excluded.phone, line1 = excluded.line1, line2 = excluded.line2,
    barangay = excluded.barangay, city = excluded.city, province = excluded.province,
    postal_code = excluded.postal_code, parcel_weight_grams = excluded.parcel_weight_grams,
    lat = excluded.lat, lng = excluded.lng, lalamove_service_type = excluded.lalamove_service_type, address_id = null;
end $$;
