-- Read-only check after running both migrations in the SQL Editor.
-- Expected: tables 12, tables_without_rls 0, bucket_public false, functions 9,
-- anon_reads_orders false, authenticated_writes_orders false,
-- service_role_inserts_verifications true, definer_reads_auth_sessions true.
select
  (select count(*) from pg_tables where schemaname = 'public' and tablename in (
    'profiles', 'admin_grants', 'products', 'asset_versions', 'orders', 'payment_confirmations', 'download_attempts',
    'audit_events', 'notification_outbox', 'consent_documents', 'consent_records', 'asset_verifications')) as tables,
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tables_without_rls,
  (select public from storage.buckets where id = 'paid-workbooks') as bucket_public,
  (select count(distinct p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('place_order', 'confirm_payment', 'set_product_status', 'request_refund', 'issue_download',
      'begin_download', 'finish_download', 'is_admin', 'session_is_active')) as functions,
  has_table_privilege('anon', 'public.orders', 'select') as anon_reads_orders,
  has_table_privilege('authenticated', 'public.orders', 'insert') as authenticated_writes_orders,
  has_table_privilege('service_role', 'public.asset_verifications', 'insert') as service_role_inserts_verifications,
  (select count(*) >= 0 from auth.sessions) as definer_reads_auth_sessions;
