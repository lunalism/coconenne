-- COCONENNE: session revocation, versioned consent, direct private delivery.
-- Applies on top of 20261211000000_foundation.sql.
--
-- 1. Logged-out access tokens. Supabase cannot revoke an access token before
--    `exp`; the Data API and Storage verify only signature and expiry. Sign-out
--    deletes the auth.sessions row, so every customer/admin function and the
--    customer read policies now also require that row to exist (the check the
--    Supabase sessions guide describes for sensitive actions).
-- 2. Versioned consent. Disclosure texts live in consent_documents and only an
--    owner-activated document (with an approval note) can be accepted. Orders
--    and download attempts record which exact text (SHA-256) was accepted.
--    No document is seeded: no legal text or seller terms are invented here.
-- 3. Delivery. Paid PDFs are fetched by the browser directly from Storage with
--    a short signed URL issued after begin_download (Vercel Function responses
--    are capped at 4.5 MB unless streamed, and duration includes sending). The
--    transfer lease now scales with file size. Publishing requires a server-side
--    verification that the stored object matches the registered length/digest.

-- ---------------------------------------------------------------------------
-- 1. Session must still exist
-- ---------------------------------------------------------------------------

create or replace function public.session_is_active()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  sid text := auth.jwt() ->> 'session_id';
begin
  if auth.uid() is null or sid is null or sid !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return exists (
    select 1 from auth.sessions s
    where s.id = sid::uuid and s.user_id = auth.uid() and (s.not_after is null or s.not_after > now())
  );
end $$;

revoke execute on function public.session_is_active() from public, anon;
grant execute on function public.session_is_active() to authenticated;

create or replace function private.require_user()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  uid uuid := auth.uid();
  claims jsonb := auth.jwt();
begin
  if uid is null then
    perform private.fail('CN_AUTH_REQUIRED', '28000');
  end if;
  if (coalesce(claims -> 'app_metadata' -> 'providers', '[]'::jsonb) ? 'google') is not true
     or not exists (
       select 1 from jsonb_array_elements(coalesce(claims -> 'amr', '[]'::jsonb)) as m(entry)
       where m.entry ->> 'method' = 'oauth' or m.entry = '"oauth"'::jsonb
     ) then
    perform private.fail('CN_GOOGLE_REQUIRED', '28000');
  end if;
  if not public.session_is_active() then
    perform private.fail('CN_SESSION_REVOKED', '28000');
  end if;
  return uid;
end $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.session_is_active() and exists (
    select 1 from public.admin_grants g
    where g.user_id = auth.uid() and g.revoked_at is null
  );
$$;

drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using ((id = (select auth.uid()) and (select public.session_is_active())) or (select public.is_admin()));
drop policy orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using ((user_id = (select auth.uid()) and (select public.session_is_active())) or (select public.is_admin()));
drop policy download_attempts_read on public.download_attempts;
create policy download_attempts_read on public.download_attempts for select to authenticated
  using ((user_id = (select auth.uid()) and (select public.session_is_active())) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 2. Versioned consent
-- ---------------------------------------------------------------------------

create table public.consent_documents (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{2,63}$'),
  kind text not null check (kind in ('purchase', 'download')),
  title text not null check (length(title) between 1 and 200),
  body text not null check (length(body) between 1 and 20000),
  -- Set from body on insert (trigger below); body can never change afterwards.
  body_sha256 text not null default '',
  status text not null default 'draft' check (status in ('draft', 'active', 'retired')),
  -- Entered by the owner when activating: who approved the text and on what basis.
  approval_note text check (approval_note is null or length(approval_note) between 1 and 500),
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  retired_at timestamptz,
  check (status = 'draft' or approval_note is not null)
);

create unique index consent_documents_one_active on public.consent_documents (kind) where status = 'active';

create or replace function private.guard_consent_document()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      perform private.fail('CN_IMMUTABLE');
    end if;
    return old;
  end if;
  if new.id <> old.id or new.kind <> old.kind or new.title <> old.title or new.body <> old.body
     or new.body_sha256 <> old.body_sha256 or new.created_at <> old.created_at then
    perform private.fail('CN_IMMUTABLE');
  end if;
  if not (old.status = new.status
          or (old.status = 'draft' and new.status = 'active')
          or (old.status = 'active' and new.status = 'retired')) then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  if old.status = 'draft' and new.status = 'active' then
    new.activated_at := now();
  elsif old.status = 'active' and new.status = 'retired' then
    new.retired_at := now();
  end if;
  if old.status <> 'draft' and new.approval_note is distinct from old.approval_note then
    perform private.fail('CN_IMMUTABLE');
  end if;
  return new;
end $$;

create trigger consent_documents_guard before update or delete on public.consent_documents
  for each row execute function private.guard_consent_document();

create or replace function private.hash_consent_document()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.body_sha256 := encode(sha256(convert_to(new.body, 'UTF8')), 'hex');
  return new;
end $$;

create trigger consent_documents_hash before insert on public.consent_documents
  for each row execute function private.hash_consent_document();

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  order_id uuid not null references public.orders (id),
  document_id text not null references public.consent_documents (id),
  kind text not null check (kind in ('purchase', 'download')),
  body_sha256 text not null,
  session_id uuid not null,
  recorded_at timestamptz not null default now()
);

create index consent_records_order on public.consent_records (order_id, recorded_at);

create trigger consent_records_immutable before update or delete on public.consent_records
  for each row execute function private.forbid_change();

alter table public.download_attempts add column consent_id uuid references public.consent_records (id);

create or replace function private.active_consent(p_document text, p_kind text)
returns public.consent_documents language plpgsql stable set search_path = '' as $$
declare
  doc public.consent_documents;
begin
  if p_document is null then
    perform private.fail('CN_CONSENT_REQUIRED');
  end if;
  select * into doc from public.consent_documents where id = p_document;
  if not found or doc.kind <> p_kind or doc.status <> 'active' then
    perform private.fail('CN_CONSENT_INVALID');
  end if;
  return doc;
end $$;

alter table public.consent_documents enable row level security;
alter table public.consent_records enable row level security;
revoke all on public.consent_documents, public.consent_records from anon, authenticated;
grant select on public.consent_documents to anon, authenticated;
grant select on public.consent_records to authenticated;
create policy consent_documents_read on public.consent_documents for select to anon, authenticated
  using (status <> 'draft' or (select public.is_admin()));
create policy consent_records_read on public.consent_records for select to authenticated
  using ((user_id = (select auth.uid()) and (select public.session_is_active())) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 3. Asset verification (written only by the server with the secret key)
-- ---------------------------------------------------------------------------

create table public.asset_verifications (
  id bigint generated always as identity primary key,
  asset_version_id uuid not null references public.asset_versions (id),
  ok boolean not null,
  observed_bytes bigint,
  observed_sha256 text,
  checked_by uuid references auth.users (id),
  checked_at timestamptz not null default now()
);

create index asset_verifications_asset on public.asset_verifications (asset_version_id, id desc);
create trigger asset_verifications_immutable before update or delete on public.asset_verifications
  for each row execute function private.forbid_change();
alter table public.asset_verifications enable row level security;
revoke all on public.asset_verifications from anon, authenticated;
grant select on public.asset_verifications to authenticated;
create policy asset_verifications_read on public.asset_verifications for select to authenticated
  using ((select public.is_admin()));
-- The server writes verification results with the secret key (service_role).
-- Explicit because projects may disable automatic table grants.
grant select, insert on public.asset_verifications to service_role;

-- ---------------------------------------------------------------------------
-- Functions replaced or added
-- ---------------------------------------------------------------------------

drop function public.place_order(text);
create function public.place_order(p_slug text, p_consent_document text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  prod public.products;
  doc public.consent_documents;
  existing uuid;
  created uuid;
begin
  select * into prod from public.products where slug = p_slug for share;
  if not found or prod.status <> 'published' or prod.price_krw is null or prod.current_asset_version_id is null then
    perform private.fail('CN_PRODUCT_UNAVAILABLE');
  end if;
  doc := private.active_consent(p_consent_document, 'purchase');
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || prod.id::text, 0));
  select id into existing from public.orders
    where user_id = uid and product_id = prod.id and status <> 'cancelled';
  if found then
    return existing; -- consent was recorded when this order was created
  end if;
  insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw)
    values (uid, prod.id, prod.current_asset_version_id, prod.title, prod.price_krw)
    returning id into created;
  insert into public.consent_records (user_id, order_id, document_id, kind, body_sha256, session_id)
    values (uid, created, doc.id, 'purchase', doc.body_sha256, sid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (created, uid, 'order_created', jsonb_build_object('purchase_consent', doc.id));
  return created;
end $$;

drop function public.issue_download(uuid);
create function public.issue_download(p_order uuid, p_consent_document text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  o public.orders;
  asset public.asset_versions;
  doc public.consent_documents;
  consent uuid;
  created uuid;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status <> 'paid' then
    perform private.fail('CN_NOT_PAID');
  end if;
  doc := private.active_consent(p_consent_document, 'download');
  if exists (
    select 1 from public.download_attempts
    where order_id = o.id and state in ('issued', 'transferring') and expires_at > now()
  ) then
    perform private.fail('CN_ATTEMPT_ACTIVE');
  end if;
  select * into asset from public.asset_versions where id = o.asset_version_id;
  insert into public.consent_records (user_id, order_id, document_id, kind, body_sha256, session_id)
    values (uid, o.id, doc.id, 'download', doc.body_sha256, sid)
    returning id into consent;
  insert into public.download_attempts (order_id, user_id, session_id, asset_version_id, expires_at, byte_length, sha256, consent_id)
    values (o.id, uid, sid, asset.id, now() + interval '120 seconds', asset.byte_length, asset.sha256, consent)
    returning id into created;
  return created;
end $$;

-- The issue lease (120 s) covers starting the transfer. Once the transfer
-- begins, the lease covers a full download at an assumed minimum of 128 KiB/s
-- plus 120 s, capped at 30 minutes (57 MB -> about 9.4 minutes).
drop function public.begin_download(uuid);
create function public.begin_download(p_attempt uuid)
returns table (object_path text, byte_length bigint, sha256 text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  target uuid;
  o public.orders;
  a public.download_attempts;
  deadline timestamptz;
begin
  select d.order_id into target from public.download_attempts d where d.id = p_attempt and d.user_id = uid;
  if not found then
    perform private.fail('CN_ATTEMPT_NOT_FOUND');
  end if;
  select * into o from public.orders where id = target for update;
  select * into a from public.download_attempts d where d.id = p_attempt for update;
  if a.session_id <> sid then
    perform private.fail('CN_ATTEMPT_OTHER_SESSION', '42501');
  end if;
  if o.status <> 'paid' or a.expires_at <= now() or a.state <> 'issued' then
    perform private.fail('CN_ATTEMPT_UNUSABLE');
  end if;
  deadline := now() + make_interval(secs => least(1800, 120 + ceil(a.byte_length / 131072.0)));
  update public.download_attempts d set state = 'transferring', expires_at = deadline where d.id = a.id;
  return query
    select v.object_path, v.byte_length, v.sha256, deadline from public.asset_versions v where v.id = a.asset_version_id;
end $$;

create or replace function public.set_product_status(p_slug text, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod public.products;
begin
  if p_status not in ('draft', 'published', 'archived') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  select * into prod from public.products where slug = p_slug for update;
  if not found then
    perform private.fail('CN_PRODUCT_NOT_FOUND');
  end if;
  if p_status = 'published' and (prod.price_krw is null or prod.current_asset_version_id is null) then
    perform private.fail('CN_PRODUCT_INCOMPLETE');
  end if;
  if p_status = 'published' and not coalesce((
    select v.ok from public.asset_verifications v
    where v.asset_version_id = prod.current_asset_version_id order by v.id desc limit 1
  ), false) then
    perform private.fail('CN_ASSET_UNVERIFIED');
  end if;
  update public.products set status = p_status where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_status', jsonb_build_object('slug', p_slug, 'from', prod.status, 'to', p_status));
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.place_order(text, text), public.issue_download(uuid, text),
  public.begin_download(uuid) from public, anon;
grant execute on function public.place_order(text, text), public.issue_download(uuid, text),
  public.begin_download(uuid) to authenticated;
