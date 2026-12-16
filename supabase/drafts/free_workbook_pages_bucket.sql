-- DRAFT — not a migration. Run manually in the Supabase SQL Editor only after the owner approves publishing the
-- English-explained free workbook (Beautiful Korean Handwriting v1.1) from Supabase Storage.
-- See supabase/drafts/README.md and docs/SUPABASE_SETUP.md §7.2.
--
-- Public bucket for the page images of FREE workbooks only (the page viewer: every page at 1241 px and a 240 px
-- thumbnail). They are the whole free workbook, so they are published together with its PDF and never before:
-- uploading them is publication. Paid workbooks never get page images here.
-- Objects are served at
--   https://<project-ref>.supabase.co/storage/v1/object/public/free-workbook-pages/<path>
-- without a storage policy; no policy is added, so the API roles can neither list, upload, change nor delete
-- objects. Upload with scripts/korean-free-upload.mjs (secret key, run by the owner) or the dashboard.
-- JPEG only; 2 MiB per image (the largest v1.1 page is about 0.3 MB). Idempotent.
--
-- The PDF itself goes into the existing public `free-workbooks` bucket (free_workbook_bucket.sql, PDF only).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('free-workbook-pages', 'free-workbook-pages', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

select id, public, file_size_limit, allowed_mime_types from storage.buckets where id in ('free-workbooks', 'free-workbook-pages') order by id;
