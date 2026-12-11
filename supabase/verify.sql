-- Read-only check after running all six migrations in the SQL Editor.
-- Expected: tables 12, tables_without_rls 0, bucket_public false, functions 19,
-- anon_reads_orders false, authenticated_writes_orders false,
-- service_role_inserts_verifications true, definer_reads_auth_sessions true,
-- studio_tables 4, definer_reads_mfa_factors true, authenticated_registers_mfa false,
-- service_role_registers_mfa true, anon_reads_studio_state false,
-- authenticated_records_attempts false, anon_records_attempts false, service_role_records_attempts true,
-- api_privileges_on_studio_tables 0, authenticated_renames_factors true, anon_renames_factors false,
-- authenticated_reads_metrics true, anon_reads_metrics false, metrics_security_invoker true,
-- authenticated_begins_replacement false, service_role_begins_replacement true,
-- authenticated_revokes_replaced true, anon_revokes_replaced false.
select
  (select count(*) from pg_tables where schemaname = 'public' and tablename in (
    'profiles', 'admin_grants', 'products', 'asset_versions', 'orders', 'payment_confirmations', 'download_attempts',
    'audit_events', 'notification_outbox', 'consent_documents', 'consent_records', 'asset_verifications')) as tables,
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tables_without_rls,
  (select public from storage.buckets where id = 'paid-workbooks') as bucket_public,
  (select count(distinct p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('place_order', 'confirm_payment', 'set_product_status', 'request_refund', 'issue_download',
      'begin_download', 'finish_download', 'is_admin', 'session_is_active', 'studio_access', 'studio_mfa_attempt',
      'studio_mfa_register', 'studio_factor_rename', 'studio_metrics', 'studio_replacement_begin',
      'studio_replacement_revoke', 'studio_replacement_removed', 'studio_replacement_cancel', 'studio_revoked_factor_removed')) as functions,
  has_table_privilege('anon', 'public.orders', 'select') as anon_reads_orders,
  has_table_privilege('authenticated', 'public.orders', 'insert') as authenticated_writes_orders,
  has_table_privilege('service_role', 'public.asset_verifications', 'insert') as service_role_inserts_verifications,
  (select count(*) >= 0 from auth.sessions) as definer_reads_auth_sessions,
  (select count(*) from pg_tables where schemaname = 'private' and tablename in (
    'studio_factors', 'studio_sessions', 'studio_throttle', 'studio_replacements')) as studio_tables,
  (select count(*) >= 0 from auth.mfa_factors) as definer_reads_mfa_factors,
  has_function_privilege('authenticated', 'public.studio_mfa_register(uuid, uuid, uuid)', 'execute') as authenticated_registers_mfa,
  has_function_privilege('service_role', 'public.studio_mfa_register(uuid, uuid, uuid)', 'execute') as service_role_registers_mfa,
  has_function_privilege('anon', 'public.studio_access()', 'execute') as anon_reads_studio_state,
  has_function_privilege('authenticated', 'public.studio_mfa_attempt(uuid, uuid)', 'execute') as authenticated_records_attempts,
  has_function_privilege('anon', 'public.studio_mfa_attempt(uuid, uuid)', 'execute') as anon_records_attempts,
  has_function_privilege('service_role', 'public.studio_mfa_attempt(uuid, uuid)', 'execute') as service_role_records_attempts,
  (select count(*) from information_schema.role_table_grants where table_schema = 'private'
    and table_name in ('studio_factors', 'studio_sessions', 'studio_throttle', 'studio_replacements')
    and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) as api_privileges_on_studio_tables,
  has_function_privilege('authenticated', 'public.studio_factor_rename(uuid, text)', 'execute') as authenticated_renames_factors,
  has_function_privilege('anon', 'public.studio_factor_rename(uuid, text)', 'execute') as anon_renames_factors,
  has_function_privilege('authenticated', 'public.studio_metrics(date, date, text)', 'execute') as authenticated_reads_metrics,
  has_function_privilege('anon', 'public.studio_metrics(date, date, text)', 'execute') as anon_reads_metrics,
  (select not p.prosecdef from pg_proc p where p.oid = 'public.studio_metrics(date, date, text)'::regprocedure) as metrics_security_invoker,
  has_function_privilege('authenticated', 'public.studio_replacement_begin(uuid, uuid, uuid, uuid)', 'execute') as authenticated_begins_replacement,
  has_function_privilege('service_role', 'public.studio_replacement_begin(uuid, uuid, uuid, uuid)', 'execute') as service_role_begins_replacement,
  has_function_privilege('authenticated', 'public.studio_replacement_revoke(uuid)', 'execute') as authenticated_revokes_replaced,
  has_function_privilege('anon', 'public.studio_replacement_revoke(uuid)', 'execute') as anon_revokes_replaced;
