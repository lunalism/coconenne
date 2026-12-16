-- Read-only rows check for migration 17 (storefront language publication). Run right after applying, and any time
-- to see the current publication state (it changes only through Studio → 설정 → 언어 관리).
-- Expected right after applying (3 rows):
--   en | false | 0 | null
--   ja | false | 0 | null
--   ko | true  | 0 | null
-- Also lists the language changes recorded in the audit log (none right after applying).
select l.locale, l.published, l.revision, l.updated_by is not null as changed_by_operator
from private.storefront_locales l order by l.locale;

select e.occurred_at, e.kind, e.detail ->> 'locale' as locale, e.detail ->> 'before' as before, e.detail ->> 'after' as after,
  e.detail ->> 'revision' as revision
from public.audit_events e where e.kind in ('locale_published', 'locale_unpublished') order by e.id;
