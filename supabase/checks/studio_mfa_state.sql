-- Read-only. Shows how much of migrations 20261213000000_studio_mfa_audit.sql and
-- 20261214000000_studio_factor_labels.sql is present.
-- Run before applying it and again if applying it reports an error.
--   Not applied:  enroll_column false, studio_tables 0, studio_functions 0, studio_triggers 0,
--                 is_admin_plpgsql false, label_column false, admin_grants_rows (current count)
--   Migration 3:  enroll_column true,  studio_tables 3, studio_functions 3, studio_triggers 3,
--                 is_admin_plpgsql true, label_column false
--   Migration 4 (20261214000000_studio_factor_labels.sql) also: label_column true
-- Anything in between is a partial state: do not re-run the migration or restore older functions;
-- keep this output and the error text and prepare a forward fix (docs/SUPABASE_SETUP.md, 1.1).
select
  exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'admin_grants' and column_name = 'enroll_until') as enroll_column,
  (select count(*) from pg_tables where schemaname = 'private'
    and tablename in ('studio_factors', 'studio_sessions', 'studio_throttle')) as studio_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('studio_access', 'studio_mfa_attempt', 'studio_mfa_register')) as studio_functions,
  (select count(*) from pg_trigger where not tgisinternal
    and tgname in ('admin_grants_guard', 'admin_grants_audit', 'audit_events_no_truncate')) as studio_triggers,
  (select l.lanname = 'plpgsql' from pg_proc p join pg_language l on l.oid = p.prolang
    where p.oid = 'public.is_admin()'::regprocedure) as is_admin_plpgsql,
  exists (select 1 from information_schema.columns
    where table_schema = 'private' and table_name = 'studio_factors' and column_name = 'label') as label_column,
  (select count(*) from public.admin_grants) as admin_grants_rows;
