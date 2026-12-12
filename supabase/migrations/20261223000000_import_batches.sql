-- Migration 13: durable bulk-registration batches and selective publication (DEC-070).
--
-- A batch is the operator's record of one bulk registration: its items (the product request id the browser
-- generated, the reviewed draft values, and the name, size and SHA-256 of the PDF and cover chosen for it).
-- The products, covers, file versions and verifications themselves stay where they always were; the state of
-- an item is read from them (studio_import_state), never from what a browser reported. A batch lets the
-- operator reconcile and resume after a refresh, a lost answer or a new login. One browser tab at a time runs
-- a batch (a short lease, renewed while it runs). Nothing here publishes, prices or deletes anything.
-- Publication of several products is a separate, explicit call (studio_publish_products) that re-checks each
-- product exactly as set_product_status does and reports each outcome. The Studio product list changes the status
-- of selected products the same way (studio_set_products_status, DEC-072): publishing uses the same rule
-- (private.publish_blocker); moving to draft (준비 중) or archived (보관) only changes visibility for new orders.
-- Orders, their price and title snapshots, purchased access and download history are keyed by the order and its
-- asset version, never by product status, so no status change revokes anything (DEC-072).
-- Writes no rows. Requires migration 12 only for ordering; it does not use the series column.

create table public.import_batches (
  id uuid primary key,
  label text not null check (length(label) between 1 and 200),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  state text not null default 'open' check (state in ('open', 'stopped', 'finished')),
  holder uuid,
  lease_until timestamptz,
  check ((holder is null) = (lease_until is null))
);

create table public.import_batch_items (
  batch_id uuid not null references public.import_batches (id) on delete restrict,
  item_no integer not null check (item_no between 1 and 300),
  request_id uuid not null unique,
  draft jsonb not null check (jsonb_typeof(draft) = 'object' and length(draft::text) <= 8000),
  pdf_name text check (pdf_name is null or length(pdf_name) between 1 and 255),
  pdf_bytes bigint check (pdf_bytes is null or pdf_bytes between 1 and 5368709120),
  pdf_sha256 text check (pdf_sha256 is null or pdf_sha256 ~ '^[0-9a-f]{64}$'),
  cover_name text check (cover_name is null or length(cover_name) between 1 and 255),
  cover_bytes bigint check (cover_bytes is null or cover_bytes between 1 and 2097152),
  cover_sha256 text check (cover_sha256 is null or cover_sha256 ~ '^[0-9a-f]{64}$'),
  last_stage text check (last_stage is null or last_stage in ('create', 'cover', 'pdf', 'verify', 'done')),
  last_error text check (last_error is null or last_error ~ '^CN_[A-Z_]{2,40}$'),
  updated_at timestamptz not null default now(),
  primary key (batch_id, item_no),
  check ((pdf_name is null) = (pdf_bytes is null) and (pdf_name is null) = (pdf_sha256 is null)),
  check ((cover_name is null) = (cover_bytes is null) and (cover_name is null) = (cover_sha256 is null))
);

alter table public.import_batches enable row level security;
alter table public.import_batch_items enable row level security;
revoke all on public.import_batches, public.import_batch_items from public, anon, authenticated, service_role;
grant select on public.import_batches, public.import_batch_items to authenticated;
create policy import_batches_read on public.import_batches for select to authenticated using ((select public.is_admin()));
create policy import_batch_items_read on public.import_batch_items for select to authenticated using ((select public.is_admin()));

-- Opens (or reopens) a batch and takes its run lease for this tab. The first call records the items; later calls
-- must name exactly the same request ids (the same batch); an item whose product does not exist yet may carry
-- corrected draft values and files, an item whose product exists keeps what it recorded. Refuses while another
-- tab holds an unexpired lease (CN_BATCH_BUSY). Returns the number of items.
create or replace function public.studio_import_open(p_batch uuid, p_label text, p_items jsonb, p_holder uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  b public.import_batches;
  item jsonb;
  n integer;
  v_request uuid;
  v_position integer;
  existing integer;
begin
  if p_batch is null or p_holder is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
    perform private.fail('CN_BATCH_INVALID');
  end if;
  n := jsonb_array_length(p_items);
  if n not between 1 and 300 or private.clean_text(p_label) is null or length(private.clean_text(p_label)) > 200 then
    perform private.fail('CN_BATCH_INVALID');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('import-batch:' || p_batch::text, 0));
  select * into b from public.import_batches where id = p_batch for update;
  if found and b.holder is not null and b.holder <> p_holder and b.lease_until > now() then
    perform private.fail('CN_BATCH_BUSY');
  end if;
  if not found then
    insert into public.import_batches (id, label, created_by) values (p_batch, private.clean_text(p_label), uid);
  else
    select count(*) into existing from public.import_batch_items where batch_id = p_batch;
    if existing <> n or exists (
      select 1 from jsonb_array_elements(p_items) e
      where not exists (select 1 from public.import_batch_items i where i.batch_id = p_batch
        and i.request_id = (e ->> 'request')::uuid and i.item_no = (e ->> 'position')::integer)) then
      perform private.fail('CN_BATCH_CHANGED');
    end if;
  end if;
  begin
    for item in select * from jsonb_array_elements(p_items) loop
      v_request := (item ->> 'request')::uuid;
      v_position := (item ->> 'position')::integer;
      if v_request is null or v_position is null or jsonb_typeof(item -> 'draft') is distinct from 'object' then
        perform private.fail('CN_BATCH_INVALID');
      end if;
      insert into public.import_batch_items as i (batch_id, item_no, request_id, draft, pdf_name, pdf_bytes, pdf_sha256,
          cover_name, cover_bytes, cover_sha256)
        values (p_batch, v_position, v_request, item -> 'draft', item ->> 'pdf_name', (item ->> 'pdf_bytes')::bigint, item ->> 'pdf_sha256',
          item ->> 'cover_name', (item ->> 'cover_bytes')::bigint, item ->> 'cover_sha256')
        on conflict (batch_id, item_no) do update set draft = excluded.draft, pdf_name = excluded.pdf_name, pdf_bytes = excluded.pdf_bytes,
          pdf_sha256 = excluded.pdf_sha256, cover_name = excluded.cover_name, cover_bytes = excluded.cover_bytes,
          cover_sha256 = excluded.cover_sha256, updated_at = now()
          where not exists (select 1 from private.product_requests r where r.request_id = i.request_id);
    end loop;
  exception
    when unique_violation then perform private.fail('CN_REQUEST_CONFLICT'); -- a request id of another batch
    when check_violation or invalid_text_representation or numeric_value_out_of_range then perform private.fail('CN_BATCH_INVALID');
  end;
  update public.import_batches set holder = p_holder, lease_until = now() + interval '2 minutes', state = 'open', updated_at = now()
    where id = p_batch;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'import_batch_open', jsonb_build_object('batch', p_batch, 'items', n));
  return n;
end $$;

-- Renews this tab's lease and optionally records the stage and error code of one item (informational: the state
-- of an item is always read from products, covers, file versions and verifications). Refuses another tab.
create or replace function public.studio_import_note(p_batch uuid, p_holder uuid, p_request uuid, p_stage text, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  b public.import_batches;
begin
  select * into b from public.import_batches where id = p_batch for update;
  if not found then
    perform private.fail('CN_BATCH_NOT_FOUND');
  end if;
  if b.holder is distinct from p_holder or b.lease_until <= now() then
    -- An expired lease of this same tab is renewed only if nobody else took the batch meanwhile.
    if b.holder is not null and b.holder <> p_holder and b.lease_until > now() then
      perform private.fail('CN_BATCH_BUSY');
    end if;
  end if;
  if p_stage is not null and p_stage not in ('create', 'cover', 'pdf', 'verify', 'done') or p_error is not null and p_error !~ '^CN_[A-Z_]{2,40}$' then
    perform private.fail('CN_BATCH_INVALID');
  end if;
  update public.import_batches set holder = p_holder, lease_until = now() + interval '2 minutes', updated_at = now() where id = p_batch;
  if p_request is not null then
    update public.import_batch_items set last_stage = p_stage, last_error = p_error, updated_at = now()
      where batch_id = p_batch and request_id = p_request;
    if not found then
      perform private.fail('CN_BATCH_INVALID');
    end if;
  end if;
end $$;

-- Releases this tab's lease and records how the run ended ('stopped' by the operator or 'finished'). Repeating it is safe.
create or replace function public.studio_import_close(p_batch uuid, p_holder uuid, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  b public.import_batches;
begin
  if p_state not in ('stopped', 'finished') then
    perform private.fail('CN_BATCH_INVALID');
  end if;
  select * into b from public.import_batches where id = p_batch for update;
  if not found then
    perform private.fail('CN_BATCH_NOT_FOUND');
  end if;
  if b.holder is not null and b.holder <> p_holder and b.lease_until > now() then
    perform private.fail('CN_BATCH_BUSY');
  end if;
  update public.import_batches set holder = null, lease_until = null, state = p_state, updated_at = now() where id = p_batch;
  insert into public.audit_events (actor, kind, detail) values (uid, 'import_batch_close', jsonb_build_object('batch', p_batch, 'state', p_state));
end $$;

-- The authoritative state of every item: its product (by request id), whether a cover in the product's own
-- folder is set, the current file version, whether it has exactly the recorded size and SHA-256, and whether
-- its latest server verification passed; plus the product's status, price, series and description presence.
create or replace function public.studio_import_state(p_batch uuid)
returns table (item_no integer, request_id uuid, draft jsonb, pdf_name text, pdf_bytes bigint, pdf_sha256 text,
  cover_name text, cover_bytes bigint, cover_sha256 text, last_stage text, last_error text,
  slug text, status text, price_krw integer, series text, has_description boolean, cover_set boolean,
  asset_id uuid, asset_matches boolean, asset_verified boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  if not exists (select 1 from public.import_batches where id = p_batch) then
    perform private.fail('CN_BATCH_NOT_FOUND');
  end if;
  return query
    select i.item_no, i.request_id, i.draft, i.pdf_name, i.pdf_bytes, i.pdf_sha256, i.cover_name, i.cover_bytes, i.cover_sha256,
      i.last_stage, i.last_error, p.slug, p.status, p.price_krw, p.series, p.description is not null,
      p.cover_path is not null and p.cover_path like 'products/' || p.id::text || '/%',
      a.id, a.id is not null and a.byte_length = i.pdf_bytes and a.sha256 = i.pdf_sha256,
      coalesce((select v.ok from public.asset_verifications v where v.asset_version_id = a.id order by v.id desc limit 1), false)
    from public.import_batch_items i
    left join private.product_requests r on r.request_id = i.request_id
    left join public.products p on p.id = r.product_id
    left join public.asset_versions a on a.id = p.current_asset_version_id
    where i.batch_id = p_batch
    order by i.item_no;
end $$;

-- Why a product cannot be published now (the reason code set_product_status raises), or null when it can.
-- One rule for selective publication and bulk status changes.
create or replace function private.publish_blocker(p_product uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  blockers text[] := array_remove(private.product_blockers(p_product), 'not_published');
begin
  return case
    when 'not_found' = any(blockers) then 'CN_PRODUCT_NOT_FOUND'
    when 'not_sellable' = any(blockers) then 'CN_CATEGORY_NOT_SELLABLE'
    when blockers && array['no_price', 'no_file', 'no_description', 'no_cover'] then 'CN_PRODUCT_INCOMPLETE'
    when 'file_unverified' = any(blockers) then 'CN_ASSET_UNVERIFIED'
    when blockers <> '{}'::text[] then 'CN_NOTICE_REQUIRED' end;
end $$;

-- Sets the status of exactly the named products (1–300 distinct slugs). Full Studio authorization. Every named
-- product is locked first in a fixed order (by id), so concurrent calls cannot deadlock; then each is handled on its
-- own: one blocked product never stops the others. Publishing re-checks the product's current readiness here, at the
-- moment of the change (a preview is never trusted). Returns one row per slug, in the order given:
--   'changed' (with the previous status), 'already' (had that status; nothing changed), 'blocked' (publish only, with
--   the reason code) or 'not_found'. Repeating the call is safe. Never touches prices, series, files, orders,
--   purchased access or download history.
create or replace function public.studio_set_products_status(p_slugs text[], p_status text)
returns table (slug text, outcome text, code text, from_status text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_admin();
  v_slug text;
  prod public.products;
  reason text;
begin
  if p_status is null or p_status not in ('draft', 'published', 'archived') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  if p_slugs is null or cardinality(p_slugs) not between 1 and 300 or array_position(p_slugs, null) is not null
     or (select count(distinct s) from unnest(p_slugs) s) <> cardinality(p_slugs) then
    perform private.fail('CN_BATCH_INVALID');
  end if;
  perform 1 from public.products p where p.slug = any(p_slugs) order by p.id for update;
  foreach v_slug in array p_slugs loop
    select * into prod from public.products p where p.slug = v_slug;
    if not found then
      slug := v_slug; outcome := 'not_found'; code := 'CN_PRODUCT_NOT_FOUND'; from_status := null; return next; continue;
    end if;
    from_status := prod.status;
    if prod.status = p_status then
      slug := v_slug; outcome := 'already'; code := null; return next; continue;
    end if;
    if p_status = 'published' then
      reason := private.publish_blocker(prod.id);
      if reason is not null then
        slug := v_slug; outcome := 'blocked'; code := reason; return next; continue;
      end if;
    end if;
    update public.products set status = p_status where id = prod.id;
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'product_status', jsonb_build_object('slug', v_slug, 'from', prod.status, 'to', p_status, 'bulk', true));
    slug := v_slug; outcome := 'changed'; code := null; return next;
  end loop;
end $$;

-- Publishes exactly the named products (the batch page's 공개 tab): studio_set_products_status with 'published',
-- reported as before ('published' instead of 'changed'). Repeating the call is safe.
create or replace function public.studio_publish_products(p_slugs text[])
returns table (slug text, outcome text, code text)
language sql security definer set search_path = '' as $$
  select r.slug, case r.outcome when 'changed' then 'published' else r.outcome end, r.code
  from public.studio_set_products_status(p_slugs, 'published') r;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke execute on function public.studio_import_open(uuid, text, jsonb, uuid), public.studio_import_note(uuid, uuid, uuid, text, text),
  public.studio_import_close(uuid, uuid, text), public.studio_import_state(uuid), public.studio_publish_products(text[]),
  public.studio_set_products_status(text[], text)
  from public, anon, authenticated, service_role;
revoke execute on function private.publish_blocker(uuid) from public, anon, authenticated, service_role;
grant execute on function public.studio_import_open(uuid, text, jsonb, uuid), public.studio_import_note(uuid, uuid, uuid, text, text),
  public.studio_import_close(uuid, uuid, text), public.studio_import_state(uuid), public.studio_publish_products(text[]),
  public.studio_set_products_status(text[], text)
  to authenticated;
