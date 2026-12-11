-- Read-only state check for migration 7 (20261217000000_bank_transfer_checkout.sql).
-- Run before applying (expected: false, 0, 0, 2, false) and after (expected: true, 4, 23, 0, true).
-- Any other combination is a partial state: see docs/SUPABASE_SETUP.md §1.5.
select
  (to_regclass('private.payment_accounts') is not null) as accounts_table,
  (select count(*) from pg_tables where (schemaname, tablename) in (('private', 'payment_accounts'), ('public', 'order_payments'),
    ('public', 'product_categories'), ('private', 'product_requests'))) as checkout_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and (p.proname in ('catalog_sale', 'checkout_payment_accounts', 'report_transfer', 'studio_set_product_price',
      'studio_payment_accounts', 'studio_payment_account_save', 'studio_payment_account_set_status', 'studio_payment_account_move',
      'studio_payment_account_delete', 'studio_create_product', 'studio_update_product', 'studio_set_product_cover',
      'studio_register_asset', 'studio_categories', 'studio_category_save', 'studio_category_set_status', 'studio_category_delete')
      or (p.proname = 'place_order' and p.pronargs = 5) or (p.proname = 'confirm_payment' and p.pronargs = 3)))
    or (n.nspname = 'private' and p.proname in ('product_blockers', 'has_active_account', 'product_details', 'allocate_slug'))) as checkout_functions,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('place_order', 'confirm_payment') and p.pronargs = 2) as old_signatures,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders'
    and column_name = 'transfer_reported_at') as transfer_column;
