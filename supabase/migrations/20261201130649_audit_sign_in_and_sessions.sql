-- Security audit 2026-12-01, finding 4 (owner decision D1). Admin MFA was trust-on-first-use: whoever first signed in
-- with an admin's password could enrol their own authenticator. Now an account must have a verified authenticator
-- before it can be granted an admin role, so every admin's factor was set up while they were still a normal user.
-- Same body as the foundation migration, plus the factor check.

create or replace function public.admin_grant_role(p_user_id uuid, p_sub_role public.admin_sub_role) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.user_role;
begin
  if not public.has_admin_role('super_admin') then
    raise exception 'Super admin with MFA required' using errcode = '42501';
  end if;
  select role into r from public.profiles where id = p_user_id for update;
  if r is null then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  if r = 'supplier' then
    raise exception 'Supplier accounts cannot be admins; use a separate account' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = p_user_id and f.status = 'verified') then
    raise exception 'This account must set up two-step verification (BUYSON > Two-Step Verification) before it can be an admin'
      using errcode = '22023';
  end if;
  update public.profiles set role = 'admin' where id = p_user_id;
  insert into public.admin_roles (user_id, sub_role, granted_by) values (p_user_id, p_sub_role, auth.uid())
  on conflict do nothing;
  perform private.audit('admin.grant', 'profiles', p_user_id::text, jsonb_build_object('sub_role', p_sub_role));
end $$;
