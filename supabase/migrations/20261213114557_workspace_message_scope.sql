-- A seller may reply only for the verified store that participates in the thread.
-- Keep existing signatures, grants, buyer rules and retry behavior. Lock the
-- store during this transaction so a concurrent status change is serialized.
create or replace function private.direct_conversation(p_uid uuid, p_conversation_id uuid, p_supplier_id uuid)
returns public.direct_conversations
language plpgsql security definer set search_path = '' as $$
declare
  c public.direct_conversations;
  s public.suppliers;
  p public.profiles;
begin
  if p_conversation_id is not null then
    select * into c from public.direct_conversations where id = p_conversation_id;
    select * into s from public.suppliers where id = c.supplier_id for share;
    if c.id is null or s.id is null or p_uid not in (c.buyer_id, s.owner_id) then
      raise exception 'Conversation not found' using errcode = 'P0002';
    end if;
    if p_uid = s.owner_id and s.status is distinct from 'verified' then
      raise exception 'Selling requires a verified store' using errcode = '42501';
    end if;
  else
    select * into s from public.suppliers where id = p_supplier_id;
  end if;

  if c.id is null or p_uid = c.buyer_id then
    if s.id is null or s.status <> 'verified' then
      raise exception 'This supplier is not available for messages' using errcode = '22023';
    end if;
    if s.owner_id = p_uid then
      raise exception 'You cannot message your own business' using errcode = '22023';
    end if;
    select * into p from public.profiles where id = p_uid;
    if p.role = 'admin' then
      raise exception 'Admin accounts cannot start supplier chats' using errcode = '42501';
    end if;
    insert into public.direct_conversations (buyer_id, supplier_id, buyer_name)
    values (p_uid, s.id, coalesce(nullif(btrim(p.business_name), ''), nullif(btrim(p.full_name), ''), 'Buyer'))
    on conflict (buyer_id, supplier_id) do update set buyer_name = excluded.buyer_name
    returning * into c;
  end if;
  return c;
end $$;

create or replace function public.send_rfq_message(p_rfq_id uuid, p_supplier_id uuid, p_body text, p_idempotency_key uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  r public.rfqs;
  owner uuid;
  store_status public.supplier_status;
  inv public.invite_status;
  body text := btrim(coalesce(p_body, ''));
  new_id bigint;
begin
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  select * into r from public.rfqs where id = p_rfq_id;
  select owner_id, status into owner, store_status from public.suppliers where id = p_supplier_id for share;
  select status into inv from public.rfq_invites where rfq_id = p_rfq_id and supplier_id = p_supplier_id;
  if r.id is null or inv is null or owner is null or uid not in (r.buyer_id, owner) then
    raise exception 'Conversation not found' using errcode = 'P0002';
  end if;
  select id into new_id from public.rfq_messages where sender_id = uid and idempotency_key = p_idempotency_key;
  if new_id is not null then
    return new_id; -- retry of a message already sent
  end if;
  if uid = owner and store_status is distinct from 'verified' then
    raise exception 'Selling requires a verified store' using errcode = '42501';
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
    (case when uid = r.buyer_id then '/supplier/messages' else '/buyer/messages' end)
      || '?c=' || p_rfq_id::text || ':' || p_supplier_id::text);
  return new_id;
end $$;
