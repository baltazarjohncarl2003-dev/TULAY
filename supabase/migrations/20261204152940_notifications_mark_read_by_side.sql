-- Buyer and seller workspaces each show their own notifications (owner, 2026-12-04), so opening one list
-- must not mark the other workspace's notifications read. The app passes the ids it showed; null keeps the
-- old "mark everything" for the admin list.

drop function public.mark_notifications_read();

create function public.mark_notifications_read(p_ids bigint[] default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
$$;

revoke execute on function public.mark_notifications_read(bigint[]) from public, anon;
grant execute on function public.mark_notifications_read(bigint[]) to authenticated;
