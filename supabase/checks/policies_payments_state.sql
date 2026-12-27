-- Read-only state check for migrations 22 and 23 (policies written in Studio, card payments). Run before and after each.
-- Before 22:            false, false, null,  false, false, null,  null,  0,    0
-- After 22, before 23:  true,  false, true,  false, false, null,  null,  0,    0   (policies and orders grow with use)
-- After 23:             true,  true,  true,  false, false, false, false, 0,    0
-- (m22, m23: each migration's tables and functions exist;
--  public_pages: visitors may read published policies and public seller details;
--  anon_calls: visitors may execute a function meant for customers, the operator or the server;
--  api_tables: an API role has any direct privilege on the new private tables;
--  sandbox_on, live_on: the two card switches, both off until the owner changes them; sandbox_on stays false in production;
--  published: policies published; card_orders: orders paid by card.)
-- Writes nothing.
with closed as (
  select f from unnest(array['public.studio_policies()', 'public.studio_policy(uuid)', 'public.studio_policy_publish(uuid, integer, timestamp with time zone, boolean)',
    'public.studio_order_policies(uuid)', 'public.studio_pending_save(text[])', 'public.place_card_order(text, text, integer, text, text)', 'public.card_order_state(uuid)',
    'public.card_transaction_attach(uuid, text, text, text, integer)', 'public.card_event_store(text, text, text, timestamp with time zone, jsonb)', 'public.card_events_process(text, integer)',
    'public.card_facts_apply(text, jsonb, jsonb)', 'public.studio_card_payments(text, text, integer, integer)', 'public.studio_card_refund_claim(uuid)', 'public.studio_sales(date, date, text)']) f
), tables as (
  select t from unnest(array['private.policy_documents', 'private.card_settings', 'private.card_products', 'private.card_transactions', 'private.card_adjustments', 'private.card_events']) t
), switches as (
  select case when to_regclass('private.card_events') is null then null
    else query_to_xml('select name from private.feature_switches where enabled', true, false, '')::text end as body
), counts as (
  select case when to_regclass('private.policy_documents') is null then 0
      else (xpath('//n/text()', query_to_xml('select count(*) as n from private.policy_documents where version is not null', false, false, '')))[1]::text::integer end as published,
    case when to_regclass('private.card_events') is null then 0
      else (xpath('//n/text()', query_to_xml('select count(*) as n from public.orders where payment_method = ''card''', false, false, '')))[1]::text::integer end as card_orders
)
select
  to_regclass('private.policy_documents') is not null and to_regprocedure('public.policy_page(text, text, integer)') is not null as m22,
  to_regclass('private.card_events') is not null and to_regprocedure('public.studio_sales(date, date, text)') is not null as m23,
  has_function_privilege('anon', to_regprocedure('public.policy_page(text, text, integer)')::oid, 'execute')
    and has_function_privilege('anon', to_regprocedure('public.seller_public()')::oid, 'execute') as public_pages,
  (select coalesce(bool_or(has_function_privilege('anon', to_regprocedure(f)::oid, 'execute')), false) from closed where to_regprocedure(f) is not null) as anon_calls,
  (select coalesce(bool_or(has_table_privilege(r, to_regclass(t)::oid, 'select, insert, update, delete')), false)
    from tables cross join unnest(array['anon', 'authenticated', 'service_role']) r where to_regclass(t) is not null) as api_tables,
  (select body like '%card_sandbox%' from switches) as sandbox_on,
  (select body like '%card_live%' from switches) as live_on,
  published, card_orders from counts;
