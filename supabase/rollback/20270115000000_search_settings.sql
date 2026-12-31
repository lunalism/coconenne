-- Undoes migration 36 (supabase/migrations/20270115000000_search_settings.sql). Not a migration: run by hand, once, in one transaction,
-- together with a deployment of the site from before that migration. Order when all three go: 38, 37, 36.
-- Usually not needed: every switch can be turned off in Studio, and without the functions the site stays out of search.
--
-- Nothing is deleted. The saved settings and notes are put aside under another name, where nothing reads them; applying
-- migration 36 again starts with none, which is the closed state.
begin;

drop function public.studio_search_engine_save(text, integer, text, date, text);
drop function public.studio_search_save(integer, jsonb, text, integer);
drop function public.studio_search();
drop function public.search_settings();
alter table private.search_settings rename to search_settings_put_aside;
alter table private.search_engines rename to search_engines_put_aside;
insert into public.audit_events (actor, kind, detail) values (null, 'search_settings_saved', jsonb_build_object('rollback', '20270115000000_search_settings'));

commit;
