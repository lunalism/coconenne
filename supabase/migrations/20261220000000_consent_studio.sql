-- COCONENNE migration 10: purchase/download notices managed in Studio (설정 → 구매·다운로드 안내).
-- Applies on top of migrations 1–9; changes none of their objects, tables or rows.
--
-- public.consent_documents (migration 2) stays the only store: a draft's text can be replaced only while it is a
-- draft (the existing guard forbids changing title/body, and deleting any non-draft); activation is a separate
-- function that needs the exact text hash the operator reviewed, an approval note, and the currently active version
-- the operator saw. Activated and retired versions, and every consent record, are never rewritten.
-- Nothing is inserted or activated here: no notice text is seeded.

-- ---------------------------------------------------------------------------
-- 1. Validation (shared by the three writers)
-- ---------------------------------------------------------------------------

-- Title: one trimmed line. Body: trimmed, LF line breaks only, no control or invisible formatting characters.
-- Length limits are the table's (title 1–200, body 1–20000).
create or replace function private.consent_text_valid(p_title text, p_body text)
returns boolean language sql immutable set search_path = '' as $$
  select p_title is not null and p_body is not null
    and length(p_title) between 1 and 200 and length(p_body) between 1 and 20000
    and p_title = btrim(regexp_replace(p_title, '\s+', ' ', 'g'))
    and p_body = btrim(p_body, E' \n\t')
    and p_title !~ '[\u0001-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]'
    and p_body !~ '[\u0001-\u0009\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]'
$$;

-- ---------------------------------------------------------------------------
-- 2. Studio read (full Studio authorization)
-- ---------------------------------------------------------------------------

-- Every version, newest first within each status, with the number of consent records that accepted it.
create or replace function public.studio_consent_documents()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', d.id, 'kind', d.kind, 'title', d.title, 'body', d.body, 'body_sha256', d.body_sha256, 'status', d.status,
        'approval_note', d.approval_note, 'created_at', d.created_at, 'activated_at', d.activated_at, 'retired_at', d.retired_at,
        'accepted', (select count(*) from public.consent_records r where r.document_id = d.id))
      order by d.kind, case d.status when 'active' then 0 when 'draft' then 1 else 2 end,
        coalesce(d.activated_at, d.created_at) desc, d.id)
    from public.consent_documents d), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- 3. Drafts: save (create or replace) and delete
-- ---------------------------------------------------------------------------

-- p_expected_sha256 null: create a new draft (refused if the id exists). Otherwise: replace the draft whose current
-- text hash is p_expected_sha256 (refused if it changed meanwhile, or is no longer a draft). The kind never changes.
-- A draft was never acceptable (place_order/issue_download require status active), so no consent record refers to it.
create or replace function public.studio_consent_draft_save(p_id text, p_kind text, p_title text, p_body text, p_expected_sha256 text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  cur public.consent_documents;
  saved public.consent_documents;
begin
  if p_id is null or p_id !~ '^[a-z0-9][a-z0-9._-]{2,63}$' or p_kind is null or p_kind not in ('purchase', 'download') then
    perform private.fail('CN_CONSENT_FIELDS');
  end if;
  if not private.consent_text_valid(p_title, p_body) then
    perform private.fail('CN_CONSENT_TEXT');
  end if;
  select * into cur from public.consent_documents where id = p_id for update;
  if p_expected_sha256 is null then
    if found then
      perform private.fail('CN_CONSENT_ID_TAKEN');
    end if;
  else
    if not found or cur.status <> 'draft' then
      perform private.fail('CN_CONSENT_NOT_DRAFT');
    end if;
    if cur.kind <> p_kind then
      perform private.fail('CN_CONSENT_FIELDS');
    end if;
    if cur.body_sha256 <> p_expected_sha256 then
      perform private.fail('CN_CONSENT_STALE');
    end if;
    if cur.title = p_title and cur.body = p_body then
      return jsonb_build_object('id', cur.id, 'body_sha256', cur.body_sha256, 'changed', false);
    end if;
    delete from public.consent_documents where id = cur.id;
  end if;
  insert into public.consent_documents (id, kind, title, body) values (p_id, p_kind, p_title, p_body)
    on conflict (id) do nothing
    returning * into saved;
  if saved.id is null then
    perform private.fail('CN_CONSENT_ID_TAKEN'); -- created concurrently by another session
  end if;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'consent_draft_saved', jsonb_build_object('id', saved.id, 'kind', saved.kind, 'sha256', saved.body_sha256,
      'replaced', p_expected_sha256 is not null));
  return jsonb_build_object('id', saved.id, 'body_sha256', saved.body_sha256, 'changed', true);
end $$;

create or replace function public.studio_consent_draft_delete(p_id text, p_expected_sha256 text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  cur public.consent_documents;
begin
  select * into cur from public.consent_documents where id = p_id for update;
  if not found or cur.status <> 'draft' then
    perform private.fail('CN_CONSENT_NOT_DRAFT');
  end if;
  if p_expected_sha256 is null or cur.body_sha256 <> p_expected_sha256 then
    perform private.fail('CN_CONSENT_STALE');
  end if;
  delete from public.consent_documents where id = cur.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'consent_draft_deleted', jsonb_build_object('id', cur.id, 'kind', cur.kind, 'sha256', cur.body_sha256));
end $$;

-- ---------------------------------------------------------------------------
-- 4. Activation (separate, explicit)
-- ---------------------------------------------------------------------------

-- Activates draft p_id, whose text hash must equal p_expected_sha256 (the text the operator reviewed), with the
-- operator's approval note. p_expected_active is the version the operator saw active for this kind (null: none);
-- if another activation happened meanwhile, nothing changes. The previously active version is retired in the same
-- transaction (its text and every consent record that accepted it stay as they are).
create or replace function public.studio_consent_activate(p_id text, p_expected_sha256 text, p_expected_active text, p_approval_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  cur public.consent_documents;
  active_id text;
  note text := btrim(regexp_replace(coalesce(p_approval_note, ''), '\s+', ' ', 'g'));
begin
  if length(note) not between 1 and 500
     or note ~ '[\u0001-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]' then
    perform private.fail('CN_CONSENT_NOTE');
  end if;
  select * into cur from public.consent_documents where id = p_id;
  if not found then
    perform private.fail('CN_CONSENT_NOT_DRAFT');
  end if;
  -- One activation per kind at a time; then re-read both rows under lock.
  perform pg_advisory_xact_lock(hashtextextended('coconenne.consent.' || cur.kind, 0));
  select * into cur from public.consent_documents where id = p_id for update;
  if not found or cur.status <> 'draft' then
    perform private.fail('CN_CONSENT_NOT_DRAFT');
  end if;
  if p_expected_sha256 is null or cur.body_sha256 <> p_expected_sha256 then
    perform private.fail('CN_CONSENT_STALE');
  end if;
  select id into active_id from public.consent_documents where kind = cur.kind and status = 'active' for update;
  if active_id is distinct from p_expected_active then
    perform private.fail('CN_CONSENT_STALE');
  end if;
  if active_id is not null then
    update public.consent_documents set status = 'retired' where id = active_id;
  end if;
  update public.consent_documents set status = 'active', approval_note = note where id = cur.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'consent_activated', jsonb_build_object('id', cur.id, 'kind', cur.kind, 'sha256', cur.body_sha256, 'retired', active_id));
  return jsonb_build_object('id', cur.id, 'kind', cur.kind, 'retired', active_id);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_consent_documents(), public.studio_consent_draft_save(text, text, text, text, text),
  public.studio_consent_draft_delete(text, text), public.studio_consent_activate(text, text, text, text)
  from public, anon, authenticated, service_role;
-- Operators only (each re-checks full Studio authorization in SQL).
grant execute on function public.studio_consent_documents(), public.studio_consent_draft_save(text, text, text, text, text),
  public.studio_consent_draft_delete(text, text), public.studio_consent_activate(text, text, text, text) to authenticated;
