-- Owner decision 2026-11-30: the brand is BUYSON (was TULAY). Text only: error messages, notifications, ledger memos
-- written from now on, and setting descriptions. Ledger rows and sent notifications keep the old name (append-only).
-- Lowercase identifiers (cron job names, the Vault secret name) are unchanged.

-- Re-creates each function from its current definition, so logic, owner, grants and settings stay the same.
do $$
declare f record;
begin
  for f in
    select p.oid from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prokind in ('f', 'p') and p.prosrc like '%TULAY%'
  loop
    execute replace(pg_catalog.pg_get_functiondef(f.oid), 'TULAY', 'BUYSON');
  end loop;
end $$;

update public.platform_settings set description = replace(description, 'TULAY', 'BUYSON') where description like '%TULAY%';
