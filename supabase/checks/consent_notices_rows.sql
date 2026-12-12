-- Read-only counts of purchase/download notice versions and consent records (no text, no ids).
-- Run before and after migration 10: the two results must be identical (the migration writes no rows).
-- Before any notice is created the result is 0, 0, 0, 0, 0, 0, 0.
select
  count(*) filter (where kind = 'purchase' and status = 'draft') as purchase_drafts,
  count(*) filter (where kind = 'purchase' and status = 'active') as purchase_active,
  count(*) filter (where kind = 'purchase' and status = 'retired') as purchase_retired,
  count(*) filter (where kind = 'download' and status = 'draft') as download_drafts,
  count(*) filter (where kind = 'download' and status = 'active') as download_active,
  count(*) filter (where kind = 'download' and status = 'retired') as download_retired,
  (select count(*) from public.consent_records) as consent_records
from public.consent_documents;
