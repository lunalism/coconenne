-- Read-only check after running all fourteen migrations in the SQL Editor (before migration 8, use
-- supabase/checks/operator_notifications_state.sql; before migration 9, use
-- supabase/checks/seller_settings_state.sql; before migration 10, use supabase/checks/consent_studio_state.sql;
-- before migration 11, use supabase/checks/order_expiry_state.sql; before migration 12, use
-- supabase/checks/diary_series_state.sql: the five notification values need migration 8, the next five seller
-- values migration 9, the next five notice values migration 10, the next seven payment-deadline values
-- migration 11, the next five diary-series values migration 12, the next seven batch and status values migration 13 and the last five language values migration 14;
-- before migration 13, use supabase/checks/import_batches_state.sql; before migration 14, use
-- supabase/checks/workbook_languages_state.sql).
-- Expected: tables 12, tables_without_rls 0, bucket_public false, functions 19,
-- anon_reads_orders false, authenticated_writes_orders false,
-- service_role_inserts_verifications true, definer_reads_auth_sessions true,
-- studio_tables 4, definer_reads_mfa_factors true, authenticated_registers_mfa false,
-- service_role_registers_mfa true, anon_reads_studio_state false,
-- authenticated_records_attempts false, anon_records_attempts false, service_role_records_attempts true,
-- api_privileges_on_studio_tables 0, authenticated_renames_factors true, anon_renames_factors false,
-- authenticated_reads_metrics true, anon_reads_metrics false, metrics_security_invoker true,
-- authenticated_begins_replacement false, service_role_begins_replacement true,
-- authenticated_revokes_replaced true, anon_revokes_replaced false,
-- checkout_tables 4, api_privileges_on_payment_accounts 0, anon_reads_order_payments false,
-- old_checkout_signatures 0, anon_reads_catalog_sale true, anon_places_orders false,
-- authenticated_places_orders true, authenticated_lists_accounts true, anon_lists_accounts false,
-- service_role_lists_accounts false, authenticated_confirms_payment true, authenticated_creates_products true,
-- anon_creates_products false, covers_bucket_public true,
-- starting_categories 3, products_without_category 0, anon_reads_categories true, anon_writes_categories false,
-- api_privileges_on_product_requests 0, authenticated_saves_categories true, anon_saves_categories false,
-- authenticated_updates_products true, issues_without_month 0,
-- authenticated_claims_notifications false, service_role_claims_notifications true,
-- authenticated_requeues_notifications true, anon_requeues_notifications false, authenticated_writes_outbox false,
-- anon_reads_seller_info true, anon_reads_seller_settings false, authenticated_saves_seller true,
-- anon_saves_seller false, api_privileges_on_seller_settings 0,
-- authenticated_saves_notice_drafts true, anon_saves_notice_drafts false, authenticated_activates_notices true,
-- anon_activates_notices false, service_role_activates_notices false,
-- orders_have_deadline true, authenticated_cancels_unpaid true, anon_cancels_unpaid false,
-- authenticated_records_late_deposits true, anon_reads_payment_reviews false,
-- authenticated_runs_expiry false, service_role_runs_expiry false,
-- catalog_sale_has_series true, authenticated_sets_series true, anon_sets_series false,
-- authenticated_prices_series true, anon_prices_series false,
-- batches_have_rls true, authenticated_writes_batches false, anon_reads_batches false,
-- authenticated_publishes_selected true, anon_publishes_selected false,
-- authenticated_sets_statuses true, anon_sets_statuses false,
-- languages 6, anon_reads_languages true, anon_writes_languages false, authenticated_sets_language true, anon_sets_language false.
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
  has_function_privilege('anon', 'public.studio_replacement_revoke(uuid)', 'execute') as anon_revokes_replaced,
  (select count(*) from pg_tables where (schemaname, tablename) in (('private', 'payment_accounts'), ('public', 'order_payments'),
    ('public', 'product_categories'), ('private', 'product_requests'))) as checkout_tables,
  (select count(*) from information_schema.role_table_grants where table_schema = 'private' and table_name = 'payment_accounts'
    and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) as api_privileges_on_payment_accounts,
  has_table_privilege('anon', 'public.order_payments', 'select') as anon_reads_order_payments,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and ((p.proname = 'place_order' and p.pronargs = 2) or (p.proname = 'confirm_payment' and p.pronargs = 2))) as old_checkout_signatures,
  has_function_privilege('anon', 'public.catalog_sale()', 'execute') as anon_reads_catalog_sale,
  has_function_privilege('anon', 'public.place_order(text, text, uuid, text, integer)', 'execute') as anon_places_orders,
  has_function_privilege('authenticated', 'public.place_order(text, text, uuid, text, integer)', 'execute') as authenticated_places_orders,
  has_function_privilege('authenticated', 'public.studio_payment_accounts()', 'execute') as authenticated_lists_accounts,
  has_function_privilege('anon', 'public.studio_payment_accounts()', 'execute') as anon_lists_accounts,
  has_function_privilege('service_role', 'public.studio_payment_accounts()', 'execute') as service_role_lists_accounts,
  has_function_privilege('authenticated', 'public.confirm_payment(uuid, text, integer)', 'execute') as authenticated_confirms_payment,
  has_function_privilege('authenticated', 'public.studio_create_product(uuid, text, text, text, integer, integer, jsonb)', 'execute') as authenticated_creates_products,
  has_function_privilege('anon', 'public.studio_create_product(uuid, text, text, text, integer, integer, jsonb)', 'execute') as anon_creates_products,
  (select public from storage.buckets where id = 'product-covers') as covers_bucket_public,
  (select count(*) from public.product_categories where code in ('handwriting', 'diary', 'font')) as starting_categories,
  (select count(*) from public.products where category_id is null) as products_without_category,
  has_table_privilege('anon', 'public.product_categories', 'select') as anon_reads_categories,
  has_table_privilege('anon', 'public.product_categories', 'insert') or has_table_privilege('anon', 'public.product_categories', 'update') as anon_writes_categories,
  (select count(*) from information_schema.role_table_grants where table_schema = 'private' and table_name = 'product_requests'
    and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) as api_privileges_on_product_requests,
  has_function_privilege('authenticated', 'public.studio_category_save(uuid, text, text, text)', 'execute') as authenticated_saves_categories,
  has_function_privilege('anon', 'public.studio_category_save(uuid, text, text, text)', 'execute') as anon_saves_categories,
  has_function_privilege('authenticated', 'public.studio_update_product(text, text, text, text, integer, jsonb)', 'execute') as authenticated_updates_products,
  (select count(*) from public.products where slug ~ '^bimoji-monthly-(0[1-9]|1[0-2])$'
    and (issue_month is distinct from substring(slug from 16)::integer or issue_year is not null)) as issues_without_month,
  -- Migration 8: operator notifications. Claim and outcome are secret-key only; operators re-queue.
  has_function_privilege('authenticated', 'public.operator_notification_claim(uuid)', 'execute') as authenticated_claims_notifications,
  has_function_privilege('service_role', 'public.operator_notification_claim(uuid)', 'execute') as service_role_claims_notifications,
  has_function_privilege('authenticated', 'public.studio_notification_requeue(uuid)', 'execute') as authenticated_requeues_notifications,
  has_function_privilege('anon', 'public.studio_notification_requeue(uuid)', 'execute') as anon_requeues_notifications,
  has_table_privilege('authenticated', 'public.notification_outbox', 'update') as authenticated_writes_outbox,
  -- Migration 9: seller details. Display fields are public; the settings table has no API privilege.
  has_function_privilege('anon', 'public.seller_info()', 'execute') as anon_reads_seller_info,
  has_function_privilege('anon', 'public.studio_seller_settings()', 'execute') as anon_reads_seller_settings,
  has_function_privilege('authenticated', 'public.studio_seller_settings_save(jsonb, integer)', 'execute') as authenticated_saves_seller,
  has_function_privilege('anon', 'public.studio_seller_settings_save(jsonb, integer)', 'execute') as anon_saves_seller,
  (select count(*) from information_schema.role_table_grants where table_schema = 'private' and table_name = 'seller_settings'
    and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')) as api_privileges_on_seller_settings,
  -- Migration 10: notices in Studio. Operators save drafts and activate; nobody else can.
  has_function_privilege('authenticated', 'public.studio_consent_draft_save(text, text, text, text, text)', 'execute') as authenticated_saves_notice_drafts,
  has_function_privilege('anon', 'public.studio_consent_draft_save(text, text, text, text, text)', 'execute') as anon_saves_notice_drafts,
  has_function_privilege('authenticated', 'public.studio_consent_activate(text, text, text, text)', 'execute') as authenticated_activates_notices,
  has_function_privilege('anon', 'public.studio_consent_activate(text, text, text, text)', 'execute') as anon_activates_notices,
  has_function_privilege('service_role', 'public.studio_consent_activate(text, text, text, text)', 'execute') as service_role_activates_notices,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders'
    and column_name = 'payment_due_at' and is_nullable = 'NO') as orders_have_deadline,
  has_function_privilege('authenticated', 'public.studio_cancel_unpaid(uuid, text)', 'execute') as authenticated_cancels_unpaid,
  has_function_privilege('anon', 'public.studio_cancel_unpaid(uuid, text)', 'execute') as anon_cancels_unpaid,
  has_function_privilege('authenticated', 'public.studio_late_deposit(uuid, integer, text, text)', 'execute') as authenticated_records_late_deposits,
  has_table_privilege('anon', 'public.payment_reviews', 'select') as anon_reads_payment_reviews,
  has_function_privilege('authenticated', 'private.expire_unpaid_orders(integer)', 'execute') as authenticated_runs_expiry,
  has_function_privilege('service_role', 'private.expire_unpaid_orders(integer)', 'execute') as service_role_runs_expiry,
  -- Migration 12: diary series. Operators assign members and set series prices; the storefront reads the series.
  pg_get_function_result('public.catalog_sale()'::regprocedure) like '%series text%' as catalog_sale_has_series,
  has_function_privilege('authenticated', 'public.studio_set_series(text, text[], text[])', 'execute') as authenticated_sets_series,
  has_function_privilege('anon', 'public.studio_set_series(text, text[], text[])', 'execute') as anon_sets_series,
  has_function_privilege('authenticated', 'public.studio_series_prices(text, jsonb, jsonb)', 'execute') as authenticated_prices_series,
  has_function_privilege('anon', 'public.studio_series_prices(text, jsonb, jsonb)', 'execute') as anon_prices_series,
  -- Migration 13: bulk-registration batches (operator read only, written only through functions) and selective publication.
  (select bool_and(rowsecurity) from pg_tables where schemaname = 'public' and tablename in ('import_batches', 'import_batch_items')) as batches_have_rls,
  has_table_privilege('authenticated', 'public.import_batch_items', 'insert') or has_table_privilege('authenticated', 'public.import_batches', 'update') as authenticated_writes_batches,
  has_table_privilege('anon', 'public.import_batches', 'select') as anon_reads_batches,
  has_function_privilege('authenticated', 'public.studio_publish_products(text[])', 'execute') as authenticated_publishes_selected,
  has_function_privilege('anon', 'public.studio_publish_products(text[])', 'execute') as anon_publishes_selected,
  has_function_privilege('authenticated', 'public.studio_set_products_status(text[], text)', 'execute') as authenticated_sets_statuses,
  has_function_privilege('anon', 'public.studio_set_products_status(text[], text)', 'execute') as anon_sets_statuses,
  -- Migration 14: workbook languages. A public vocabulary; values set only through the operator function.
  -- Read through query_to_xml so that, before migration 14, the error names the first missing piece instead of this table.
  (xpath('//n/text()', query_to_xml('select count(*) as n from public.product_languages', false, false, '')))[1]::text::integer as languages,
  has_table_privilege('anon', 'public.product_languages', 'select') as anon_reads_languages,
  has_table_privilege('anon', 'public.product_languages', 'insert') or has_table_privilege('authenticated', 'public.product_languages', 'insert') as anon_writes_languages,
  has_function_privilege('authenticated', 'public.studio_set_product_language(text[], text, text)', 'execute') as authenticated_sets_language,
  has_function_privilege('anon', 'public.studio_set_product_language(text[], text, text)', 'execute') as anon_sets_language;
