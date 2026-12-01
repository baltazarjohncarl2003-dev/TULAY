-- Security audit 2026-12-01, batch 4 (hardening): findings 10, 11, 12 and 13.

-- ================================================================ finding 10: attach_payment_session is service-only

-- A buyer could call it from the browser and write any gateway name and session reference on their own pending
-- payment. Now only the server calls it (service role), passing the signed-in buyer, with a known gateway name.
drop function public.attach_payment_session(uuid, text, text);
create function public.attach_payment_session(p_buyer_id uuid, p_checkout_id uuid, p_provider text, p_provider_ref text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_provider is null or p_provider not in ('fake', 'paymongo') then
    raise exception 'Unknown payment gateway' using errcode = '22023';
  end if;
  if coalesce(btrim(p_provider_ref), '') = '' or char_length(p_provider_ref) > 200 then
    raise exception 'Bad gateway session reference' using errcode = '22023';
  end if;
  update public.payments pay set provider = p_provider, provider_ref = p_provider_ref
  from public.checkouts c
  where pay.checkout_id = c.id and c.id = p_checkout_id and c.buyer_id = p_buyer_id and c.status = 'pending'
    and pay.status = 'pending' and pay.provider_ref is null;
  if not found then
    raise exception 'Checkout not found or already started' using errcode = 'P0002';
  end if;
end $$;
revoke execute on function public.attach_payment_session(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.attach_payment_session(uuid, uuid, text, text) to service_role;

-- ================================================================ finding 11 (D2): suppliers.owner_id is private

-- Signed-in users could read every supplier's owner_id. Grant every column but owner_id; anything that needs the
-- owner goes through a security-definer function (my_supplier_id, my_supplier, admin_supplier_owners,
-- claim_message_sides). Policy subqueries run as the caller, so those that compared s.owner_id now use
-- my_supplier_id(). The two policies on suppliers itself compare their own row's column, which needs no grant.
revoke select on public.suppliers from authenticated;
grant select (id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status, submitted_at,
  reviewed_at, created_at, updated_at, business_type, years_operating, delivery_areas, keywords, max_quantity, auto_invites,
  restocking_fee_bps) on public.suppliers to authenticated;

-- The caller's own business for the per-request identity read (it used to embed suppliers through owner_id).
create function public.my_supplier() returns table (id uuid, status public.supplier_status, business_name text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.status, s.business_name from public.suppliers s where s.owner_id = auth.uid();
$$;
revoke execute on function public.my_supplier() from public, anon;
grant execute on function public.my_supplier() to authenticated;

-- Admins: owner of each given supplier, businesses of each given owner, or suppliers whose business name matches
-- (verification queue, user list, user search).
create function public.admin_supplier_owners(p_supplier_ids uuid[], p_owner_ids uuid[], p_name_like text)
returns table (supplier_id uuid, owner_id uuid, business_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
  select s.id, s.owner_id, s.business_name from public.suppliers s
  where (p_supplier_ids is not null and s.id = any (p_supplier_ids))
     or (p_owner_ids is not null and s.owner_id = any (p_owner_ids))
     or (p_name_like is not null and s.business_name ilike p_name_like)
  limit 200;
end $$;
revoke execute on function public.admin_supplier_owners(uuid[], uuid[], text) from public, anon;
grant execute on function public.admin_supplier_owners(uuid[], uuid[], text) to authenticated;

-- Which side wrote each claim message (the thread labels the supplier's messages), for whoever may read the claim
-- (same rule as the claims select policy). The sender ids themselves are already visible in claim_messages.
create function public.claim_message_sides(p_claim_ids uuid[]) returns table (message_id bigint, side text)
language sql stable security definer set search_path = '' as $$
  select m.id, case when m.sender_id = c.buyer_id then 'buyer' when m.sender_id = s.owner_id then 'supplier' else 'support' end
  from public.claim_messages m
  join public.claims c on c.id = m.claim_id
  join public.suppliers s on s.id = c.supplier_id
  where m.claim_id = any (p_claim_ids)
    and (c.buyer_id = auth.uid() or s.owner_id = auth.uid() or public.has_admin_role('support', 'finance'));
$$;
revoke execute on function public.claim_message_sides(uuid[]) from public, anon;
grant execute on function public.claim_message_sides(uuid[]) to authenticated;

-- Policies whose subqueries compared suppliers.owner_id: same rules, through my_supplier_id().
drop policy "product_media: owner adds before approval" on public.product_media;
create policy "product_media: owner adds before approval" on public.product_media for insert to authenticated
  with check (
    (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where p.id = product_id and p.status <> 'approved'
        and s.id = (select public.my_supplier_id()) and s.status = 'verified'
        and split_part(storage_path, '/', 1) = s.id::text
    )
  );

drop policy "product_media: owner removes" on public.product_media;
create policy "product_media: owner removes" on public.product_media for delete to authenticated
  using (
    (select public.is_active_user())
    and exists (
      select 1 from public.products p
      where p.id = product_id and p.supplier_id = (select public.my_supplier_id()) and p.status <> 'approved'
    )
  );

drop policy "product_status_history: owner or admin" on public.product_status_history;
create policy "product_status_history: owner or admin" on public.product_status_history for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.products p where p.id = product_id and p.supplier_id = (select public.my_supplier_id()))
  );

drop policy "products: owner" on public.products;
create policy "products: owner" on public.products for select to authenticated
  using (supplier_id = (select public.my_supplier_id()));

drop policy "supplier_documents: owner adds" on public.supplier_documents;
create policy "supplier_documents: owner adds" on public.supplier_documents for insert to authenticated
  with check ((select public.is_active_user()) and supplier_id = (select public.my_supplier_id()));

drop policy "supplier_documents: owner or verifier reads" on public.supplier_documents;
create policy "supplier_documents: owner or verifier reads" on public.supplier_documents for select to authenticated
  using ((select public.has_admin_role('verifier')) or supplier_id = (select public.my_supplier_id()));

drop policy "supplier_status_history: owner or admin" on public.supplier_status_history;
create policy "supplier_status_history: owner or admin" on public.supplier_status_history for select to authenticated
  using ((select public.is_admin()) or supplier_id = (select public.my_supplier_id()));

drop policy "order-files: supplier uploads proofs" on storage.objects;
create policy "order-files: supplier uploads proofs" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'order-files' and (storage.foldername(name))[2] = 'proofs' and (select public.is_active_user())
    and exists (select 1 from public.orders o join public.suppliers s on s.id = o.supplier_id
                where o.id::text = (storage.foldername(name))[1] and o.paid_at is not null
                  and s.id = (select public.my_supplier_id()) and s.status = 'verified')
    and public.upload_folder_has_room('order-files', (storage.foldername(name))[1] || '/proofs')
  );

drop policy "product-media: owner deletes" on storage.objects;
create policy "product-media: owner deletes" on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-media'
    and (select public.is_active_user())
    and (storage.foldername(name))[1] = (select public.my_supplier_id())::text
    and not exists (
      select 1 from public.product_media m join public.products p on p.id = m.product_id
      where m.storage_path = objects.name and p.status = 'approved'
    )
  );

drop policy "product-media: owner reads" on storage.objects;
create policy "product-media: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'product-media' and (storage.foldername(name))[1] = (select public.my_supplier_id())::text);

drop policy "product-media: owner uploads" on storage.objects;
create policy "product-media: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-media'
    and (select public.is_active_user())
    and exists (
      select 1 from public.products p join public.suppliers s on s.id = p.supplier_id
      where s.id::text = (storage.foldername(name))[1] and p.id::text = (storage.foldername(name))[2]
        and s.id = (select public.my_supplier_id()) and s.status = 'verified'
    )
    and public.upload_folder_has_room('product-media', (storage.foldername(name))[1] || '/' || (storage.foldername(name))[2])
  );

drop policy "supplier-documents: owner or verifier reads" on storage.objects;
create policy "supplier-documents: owner or verifier reads" on storage.objects for select to authenticated
  using (
    bucket_id = 'supplier-documents'
    and ((select public.has_admin_role('verifier')) or (storage.foldername(name))[1] = (select public.my_supplier_id())::text)
  );

drop policy "supplier-documents: owner uploads" on storage.objects;
create policy "supplier-documents: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'supplier-documents'
    and (select public.is_active_user())
    and (storage.foldername(name))[1] = (select public.my_supplier_id())::text
    and public.upload_folder_has_room('supplier-documents', (storage.foldername(name))[1])
  );

-- ================================================================ finding 12 (D3): per-user caps

insert into public.platform_settings (key, value, description) values
  ('max_saved_items_per_user', '500', 'Most saved products and suppliers one account can keep.'),
  ('max_addresses_per_user', '20', 'Most delivery addresses one account can keep.'),
  ('max_ai_chats_per_user', '100', 'Most AI chats one account can keep (deleting old ones frees room).')
on conflict (key) do nothing;

-- Counts the account's rows under a lock so parallel requests cannot overshoot. Row-level BEFORE triggers see the
-- rows earlier in the same statement, so a bulk insert stops at the cap too.
create function private.enforce_user_cap(p_table text, p_user uuid, p_setting text, p_default integer, p_message text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cap integer := coalesce(private.setting_int(p_setting), p_default);
  n integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_table), hashtext(coalesce(p_user::text, '')));
  execute format('select count(*) from public.%I where user_id = $1', p_table) into n using p_user;
  if n >= cap then
    raise exception using message = format(p_message, cap), errcode = '22023';
  end if;
end $$;

-- A row that already exists (a re-save, a retry with the same key, the next turn of a chat) is not a new one:
-- let it through to the insert's own conflict handling.
create function private.cap_saved_items() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.saved_items where user_id = new.user_id and kind = new.kind and target_id = new.target_id) then
    perform private.enforce_user_cap('saved_items', new.user_id, 'max_saved_items_per_user', 500,
      'You can save up to %s items. Remove some to save more.');
  end if;
  return new;
end $$;

create function private.cap_addresses() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.addresses where user_id = new.user_id and idempotency_key = new.idempotency_key) then
    perform private.enforce_user_cap('addresses', new.user_id, 'max_addresses_per_user', 20,
      'You can keep up to %s addresses. Delete one to add another.');
  end if;
  return new;
end $$;

create function private.cap_ai_chats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.ai_chats where id = new.id) then
    perform private.enforce_user_cap('ai_chats', new.user_id, 'max_ai_chats_per_user', 100,
      'You can keep up to %s AI chats. Delete old ones to start a new one.');
  end if;
  return new;
end $$;

-- ================================================================ finding 13: idempotency keys

-- addresses: saveAddress inserts directly. Existing rows get a key; the default keeps seed and test inserts working,
-- the app always sends its own key, and a retry with the same key is a duplicate (23505) the action treats as done.
alter table public.addresses add column idempotency_key uuid not null default gen_random_uuid();
alter table public.addresses add constraint addresses_user_idempotency_key unique (user_id, idempotency_key);
grant insert (idempotency_key) on public.addresses to authenticated;

create trigger saved_items_cap before insert on public.saved_items for each row execute function private.cap_saved_items();
create trigger addresses_cap before insert on public.addresses for each row execute function private.cap_addresses();
create trigger ai_chats_cap before insert on public.ai_chats for each row execute function private.cap_ai_chats();

-- Function-created rows: a nullable key (other functions also write these tables), unique per sender.
alter table public.rfq_messages add column idempotency_key uuid;
alter table public.rfq_messages add constraint rfq_messages_sender_idempotency_key unique (sender_id, idempotency_key);
alter table public.claim_messages add column idempotency_key uuid;
alter table public.claim_messages add constraint claim_messages_sender_idempotency_key unique (sender_id, idempotency_key);
alter table public.commission_schedules add column idempotency_key uuid;
alter table public.commission_schedules add constraint commission_schedules_creator_idempotency_key unique (created_by, idempotency_key);
alter table public.contact_messages add column idempotency_key uuid;
alter table public.contact_messages add constraint contact_messages_client_idempotency_key unique (client, idempotency_key);

drop function public.send_rfq_message(uuid, uuid, text);
create function public.send_rfq_message(p_rfq_id uuid, p_supplier_id uuid, p_body text, p_idempotency_key uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  r public.rfqs;
  owner uuid;
  inv public.invite_status;
  body text := btrim(coalesce(p_body, ''));
  new_id bigint;
begin
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  select * into r from public.rfqs where id = p_rfq_id;
  select owner_id into owner from public.suppliers where id = p_supplier_id;
  select status into inv from public.rfq_invites where rfq_id = p_rfq_id and supplier_id = p_supplier_id;
  if r.id is null or inv is null or uid not in (r.buyer_id, owner) then
    raise exception 'Conversation not found' using errcode = 'P0002';
  end if;
  select id into new_id from public.rfq_messages where sender_id = uid and idempotency_key = p_idempotency_key;
  if new_id is not null then
    return new_id; -- retry of a message already sent
  end if;
  if inv = 'declined' or r.status = 'cancelled' then
    raise exception 'This conversation is closed' using errcode = '22023';
  end if;
  if body = '' or char_length(body) > 2000 then
    raise exception 'Messages are 1 to 2000 characters' using errcode = '22023';
  end if;
  insert into public.rfq_messages (rfq_id, supplier_id, sender_id, body, idempotency_key)
  values (p_rfq_id, p_supplier_id, uid, body, p_idempotency_key)
  on conflict (sender_id, idempotency_key) do nothing
  returning id into new_id;
  if new_id is null then -- a parallel retry won
    select id into new_id from public.rfq_messages where sender_id = uid and idempotency_key = p_idempotency_key;
    return new_id;
  end if;
  perform private.notify(case when uid = r.buyer_id then owner else r.buyer_id end, 'New message', r.ref || ': ' || left(body, 120),
    case when uid = r.buyer_id then '/supplier/messages' else '/buyer/messages' end);
  return new_id;
end $$;
revoke execute on function public.send_rfq_message(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.send_rfq_message(uuid, uuid, text, uuid) to authenticated;

drop function public.add_claim_message(uuid, text);
create function public.add_claim_message(p_claim_id uuid, p_body text, p_idempotency_key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  c public.claims;
  body text := btrim(coalesce(p_body, ''));
  owner uuid;
  inserted boolean;
begin
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  select * into c from public.claims where id = p_claim_id;
  select owner_id into owner from public.suppliers where id = c.supplier_id;
  if c.id is null or not (c.buyer_id = uid or owner = uid or public.has_admin_role('support')) then
    raise exception 'Claim not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.claim_messages where sender_id = uid and idempotency_key = p_idempotency_key) then
    return; -- retry of a message already sent
  end if;
  if c.status in ('resolved', 'declined', 'cancelled') then
    raise exception 'This claim is closed' using errcode = '22023';
  end if;
  if body = '' or char_length(body) > 2000 then
    raise exception 'Messages are 1 to 2000 characters' using errcode = '22023';
  end if;
  insert into public.claim_messages (claim_id, sender_id, body, idempotency_key) values (c.id, uid, body, p_idempotency_key)
  on conflict (sender_id, idempotency_key) do nothing
  returning true into inserted;
  if inserted is null then
    return; -- a parallel retry won
  end if;
  if uid <> c.buyer_id then
    perform private.notify(c.buyer_id, 'New message on ' || c.ref, left(body, 200), '/buyer/claims/' || c.id);
  end if;
  if uid <> owner then
    perform private.notify(owner, 'New message on ' || c.ref, left(body, 200), '/supplier/claims/' || c.id);
  end if;
  if c.status = 'escalated' and not public.has_admin_role('support') then
    perform private.notify_support('New message on ' || c.ref, left(body, 200), '/admin/claims/' || c.id);
  end if;
end $$;
revoke execute on function public.add_claim_message(uuid, text, uuid) from public, anon;
grant execute on function public.add_claim_message(uuid, text, uuid) to authenticated;

drop function public.admin_add_commission_schedule(integer, timestamptz, uuid, text);
create function public.admin_add_commission_schedule(
  p_rate_bps integer, p_starts_at timestamptz, p_category_id uuid, p_note text, p_idempotency_key uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not public.has_admin_role('finance') then
    raise exception 'Finance role with MFA required' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  select id into new_id from public.commission_schedules where created_by = auth.uid() and idempotency_key = p_idempotency_key;
  if new_id is not null then
    return new_id; -- retry of a step already added
  end if;
  if p_starts_at <= now() then
    raise exception 'A commission step must start in the future' using errcode = '22023';
  end if;
  insert into public.commission_schedules (category_id, rate_bps, starts_at, note, created_by, idempotency_key)
  values (p_category_id, p_rate_bps, p_starts_at, btrim(coalesce(p_note, '')), auth.uid(), p_idempotency_key)
  on conflict (created_by, idempotency_key) do nothing
  returning id into new_id;
  if new_id is null then
    select id into new_id from public.commission_schedules where created_by = auth.uid() and idempotency_key = p_idempotency_key;
    return new_id;
  end if;
  perform private.audit('commission.schedule', 'commission_schedules', new_id::text,
    jsonb_build_object('rate_bps', p_rate_bps, 'starts_at', p_starts_at, 'category_id', p_category_id));
  return new_id;
end $$;
revoke execute on function public.admin_add_commission_schedule(integer, timestamptz, uuid, text, uuid) from public, anon;
grant execute on function public.admin_add_commission_schedule(integer, timestamptz, uuid, text, uuid) to authenticated;

drop function public.submit_contact_message(text, text, text, text, text, text, uuid);
create function public.submit_contact_message(
  p_topic text, p_name text, p_email text, p_reference text, p_message text, p_client text,
  p_user_id uuid default null, p_idempotency_key uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if coalesce(p_client, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'Bad client id' using errcode = '22023';
  end if;
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  -- Serialise the check-then-insert so concurrent posts cannot overshoot the limits.
  perform pg_advisory_xact_lock(hashtext('submit_contact_message'));
  select id into new_id from public.contact_messages where client = p_client and idempotency_key = p_idempotency_key;
  if new_id is not null then
    return new_id; -- retry of a message already sent (not counted against the limits)
  end if;
  if (select count(*) from public.contact_messages where client = p_client and created_at > now() - interval '1 hour')
     >= coalesce(private.setting_int('contact_messages_per_visitor_per_hour'), 5) then
    raise exception 'Too many messages. Please try again later.' using errcode = '22023';
  end if;
  -- Site-wide and per-email backstops for signed-out senders only: a flood must never block people with an account.
  if p_user_id is null then
    if (select count(*) from public.contact_messages where user_id is null and created_at > now() - interval '1 hour')
       >= coalesce(private.setting_int('contact_messages_per_hour'), 30) then
      raise exception 'The contact form is busy. Sign in and try again, or try again later.' using errcode = '22023';
    end if;
    if (select count(*) from public.contact_messages where email = v_email and created_at > now() - interval '1 hour') >= 5 then
      raise exception 'Too many messages from this email. Please try again later.' using errcode = '22023';
    end if;
  end if;
  insert into public.contact_messages (topic, name, email, reference, message, user_id, client, idempotency_key)
  values (btrim(p_topic), btrim(p_name), v_email, btrim(coalesce(p_reference, '')), btrim(p_message), p_user_id, p_client, p_idempotency_key)
  returning id into new_id;
  perform private.notify_support(
    case when p_topic like 'privacy%' then 'Privacy request' else 'New contact message' end,
    btrim(p_name) || ': ' || left(btrim(p_message), 200), '/admin/messages');
  return new_id;
end $$;
revoke execute on function public.submit_contact_message(text, text, text, text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.submit_contact_message(text, text, text, text, text, text, uuid, uuid) to service_role;

revoke execute on all functions in schema private from public, anon, authenticated;
