-- DRAFT — not a migration. Run manually in the Supabase SQL Editor only after
-- the owner approves distributing the free workbook from Supabase Storage.
-- See supabase/drafts/README.md and SUPABASE_SETUP §7.1.
--
-- Public bucket for the FREE workbook only (never paid files: those stay in
-- the private paid-workbooks bucket). Public buckets serve objects at
--   https://<project-ref>.supabase.co/storage/v1/object/public/free-workbooks/<path>
-- without a storage policy; no policy is added, so objects cannot be listed,
-- uploaded or changed through the API roles. Upload with the dashboard.
-- Limit: 25 MiB (the distribution copy is 20,082,209 bytes; the plan's global
-- limit must also allow it). PDF only. Idempotent.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('free-workbooks', 'free-workbooks', true, 26214400, array['application/pdf'])
on conflict (id) do nothing;

select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'free-workbooks';
