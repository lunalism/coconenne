-- Read-only state check for migration 10 (20261220000000_consent_studio.sql).
-- Run before applying (expected: 0, false, false, false, false) and after
-- (expected: 4, true, false, false, false). Any other combination is a partial state:
-- see docs/SUPABASE_SETUP.md §1.8. Also run supabase/checks/consent_notices_rows.sql before and after.
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('studio_consent_documents', 'studio_consent_draft_save', 'studio_consent_draft_delete', 'studio_consent_activate')) as notice_functions,
  coalesce((select has_function_privilege('authenticated', 'public.studio_consent_activate(text, text, text, text)', 'execute')
    where to_regprocedure('public.studio_consent_activate(text, text, text, text)') is not null), false) as authenticated_activates_notices,
  coalesce((select has_function_privilege('anon', 'public.studio_consent_activate(text, text, text, text)', 'execute')
    where to_regprocedure('public.studio_consent_activate(text, text, text, text)') is not null), false) as anon_activates_notices,
  coalesce((select has_function_privilege('anon', 'public.studio_consent_draft_save(text, text, text, text, text)', 'execute')
    where to_regprocedure('public.studio_consent_draft_save(text, text, text, text, text)') is not null), false) as anon_saves_notice_drafts,
  coalesce((select has_function_privilege('service_role', 'public.studio_consent_activate(text, text, text, text)', 'execute')
    where to_regprocedure('public.studio_consent_activate(text, text, text, text)') is not null), false) as service_role_activates_notices;
