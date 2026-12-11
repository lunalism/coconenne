-- COCONENNE production foundation (Supabase Postgres).
--
-- Identity comes from Supabase Auth with Google as the only customer sign-in.
-- Customers and administrators read through RLS; every state transition goes
-- through a SECURITY DEFINER function that re-checks auth.uid(), the Google
-- OAuth claims and, for operators, an explicit admin_grants row. API roles
-- (anon, authenticated) have no INSERT/UPDATE/DELETE privilege on any table.
--
-- Receipt/refund invariants mirror the local demo (lib/demo/store.ts):
--   * only a server-verified full byte length + SHA-256 counts as a receipt;
--   * issued/transferring/failed/ambiguous attempts never remove refund rights;
--   * a refund request locks the order row and suspends new transfers;
--   * an acknowledgement that loses the race to a refund request is ambiguous;
--   * a remedy request stays available after a verified receipt.
-- Money is integer KRW; instants are timestamptz (UTC), shown in Asia/Seoul.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Helpers (private schema, not exposed through the Data API)
-- ---------------------------------------------------------------------------

create or replace function private.fail(code text, state text default 'P0001')
returns void language plpgsql volatile set search_path = '' as $$
begin
  raise exception using errcode = state, message = code;
end $$;

-- Authenticated Google OAuth user, or an exception. The Data API is reachable
-- with the publishable key, so the Google-only rule is enforced here too, not
-- only in the Next.js server.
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
  return uid;
end $$;

create or replace function private.session_id()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  sid text := auth.jwt() ->> 'session_id';
begin
  if sid is null or sid !~ '^[0-9a-fA-F-]{36}$' then
    perform private.fail('CN_SESSION_REQUIRED', '28000');
  end if;
  return sid::uuid;
end $$;

create or replace function private.forbid_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform private.fail('CN_IMMUTABLE');
  return null;
end $$;

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

-- Email stays in auth.users; the profile keeps only an optional display name.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or length(display_name) <= 120),
  created_at timestamptz not null default now()
);

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Operator authorization. Rows are written only from the SQL editor or with
-- the service role (see docs/SUPABASE_SETUP.md); never from client input or
-- because of an email address.
create table public.admin_grants (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_by text not null check (length(granted_by) between 1 and 120),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_grants g
    where g.user_id = auth.uid() and g.revoked_at is null
  );
$$;

create or replace function private.require_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not public.is_admin() then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  return uid;
end $$;

-- ---------------------------------------------------------------------------
-- Catalog and private assets
-- ---------------------------------------------------------------------------

-- price_krw is nullable on purpose: a product without an owner-approved price
-- cannot be ordered. No prices are seeded by this migration.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  title text not null check (length(title) between 1 and 200),
  price_krw integer check (price_krw is null or price_krw >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  current_asset_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger products_touch before update on public.products
  for each row execute function private.touch_updated_at();

-- Immutable record of one uploaded paid PDF in the private bucket.
create table public.asset_versions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  storage_bucket text not null default 'paid-workbooks' check (storage_bucket = 'paid-workbooks'),
  object_path text not null unique check (object_path ~ '^[A-Za-z0-9][A-Za-z0-9/_.-]{0,250}$' and object_path !~ '\.\.'),
  byte_length bigint not null check (byte_length > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  label text not null check (length(label) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (product_id, label)
);

create trigger asset_versions_immutable before update or delete on public.asset_versions
  for each row execute function private.forbid_change();

alter table public.products
  add constraint products_current_asset_fk
  foreign key (current_asset_version_id) references public.asset_versions (id);

create or replace function private.check_current_asset()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.current_asset_version_id is not null and not exists (
    select 1 from public.asset_versions a
    where a.id = new.current_asset_version_id and a.product_id = new.id
  ) then
    perform private.fail('CN_ASSET_PRODUCT_MISMATCH');
  end if;
  return new;
end $$;

create trigger products_current_asset before insert or update of current_asset_version_id on public.products
  for each row execute function private.check_current_asset();

-- ---------------------------------------------------------------------------
-- Orders, payment confirmation, receipts and audit
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default (
    'CN-' || to_char(now() at time zone 'Asia/Seoul', 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))
  ),
  -- restrict: financial records must not disappear with an account deletion.
  user_id uuid not null references auth.users (id) on delete restrict,
  product_id uuid not null references public.products (id),
  asset_version_id uuid not null references public.asset_versions (id),
  title_snapshot text not null,
  price_krw integer not null check (price_krw >= 0),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'paid', 'cancelled', 'refund_requested')),
  refund_reason text check (refund_reason in ('change', 'remedy')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  first_receipt_at timestamptz,
  refund_requested_at timestamptz
);

create unique index orders_one_open_per_product
  on public.orders (user_id, product_id)
  where status <> 'cancelled';
create index orders_user_created on public.orders (user_id, created_at desc);
create index orders_status_created on public.orders (status, created_at desc);

create trigger orders_no_delete before delete on public.orders
  for each row execute function private.forbid_change();

create table public.payment_confirmations (
  order_id uuid primary key references public.orders (id),
  amount_krw integer not null check (amount_krw >= 0),
  confirmed_by uuid not null references auth.users (id),
  confirmed_at timestamptz not null default now(),
  -- A private reference to the bank evidence, never the statement itself.
  evidence_ref text not null check (length(evidence_ref) between 1 and 200)
);

create trigger payment_confirmations_immutable before update or delete on public.payment_confirmations
  for each row execute function private.forbid_change();

create table public.download_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  user_id uuid not null references auth.users (id),
  -- Binds the attempt to the Supabase Auth session that issued it.
  session_id uuid not null,
  asset_version_id uuid not null references public.asset_versions (id),
  state text not null default 'issued'
    check (state in ('issued', 'transferring', 'receipt_verified', 'failed', 'ambiguous')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  received_at timestamptz,
  byte_length bigint not null,
  sha256 text not null,
  check ((state = 'receipt_verified') = (received_at is not null))
);

create index download_attempts_order on public.download_attempts (order_id, created_at desc);
create index download_attempts_user on public.download_attempts (user_id, created_at desc);

create trigger download_attempts_no_delete before delete on public.download_attempts
  for each row execute function private.forbid_change();

create table public.audit_events (
  id bigint generated always as identity primary key,
  order_id uuid references public.orders (id),
  actor uuid,
  kind text not null,
  detail jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index audit_events_order on public.audit_events (order_id, id);

create trigger audit_events_immutable before update or delete on public.audit_events
  for each row execute function private.forbid_change();

-- Durable notification intent. There is no delivery worker yet; a queued row
-- is never reported as a delivered message.
create table public.notification_outbox (
  order_id uuid not null references public.orders (id),
  kind text not null check (kind in ('library_ready')),
  state text not null default 'queued' check (state in ('queued', 'attempted', 'provider_accepted', 'delivered', 'failed')),
  created_at timestamptz not null default now(),
  primary key (order_id, kind)
);

-- ---------------------------------------------------------------------------
-- State transitions
-- ---------------------------------------------------------------------------

create or replace function public.place_order(p_slug text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  prod public.products;
  existing uuid;
  created uuid;
begin
  select * into prod from public.products where slug = p_slug for share;
  if not found or prod.status <> 'published' or prod.price_krw is null or prod.current_asset_version_id is null then
    perform private.fail('CN_PRODUCT_UNAVAILABLE');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || prod.id::text, 0));
  select id into existing from public.orders
    where user_id = uid and product_id = prod.id and status <> 'cancelled';
  if found then
    return existing;
  end if;
  insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw)
    values (uid, prod.id, prod.current_asset_version_id, prod.title, prod.price_krw)
    returning id into created;
  insert into public.audit_events (order_id, actor, kind) values (created, uid, 'order_created');
  return created;
end $$;

create or replace function public.confirm_payment(p_order uuid, p_evidence_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  o public.orders;
begin
  if p_evidence_ref is null or length(btrim(p_evidence_ref)) not between 1 and 200 then
    perform private.fail('CN_EVIDENCE_REQUIRED');
  end if;
  select * into o from public.orders where id = p_order for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status = 'paid' then
    return; -- idempotent retry
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, evidence_ref)
    values (o.id, o.price_krw, uid, btrim(p_evidence_ref));
  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  insert into public.notification_outbox (order_id, kind) values (o.id, 'library_ready')
    on conflict do nothing;
  insert into public.audit_events (order_id, actor, kind) values (o.id, uid, 'payment_confirmed');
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
  update public.products set status = p_status where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_status', jsonb_build_object('slug', p_slug, 'from', prod.status, 'to', p_status));
end $$;

create or replace function public.request_refund(p_order uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  o public.orders;
  next_status text;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status in ('cancelled', 'refund_requested') then
    return o.status;
  end if;
  if p_reason is null or p_reason not in ('change', 'remedy') then
    perform private.fail('CN_REASON_REQUIRED');
  end if;
  if p_reason = 'change' and exists (
    select 1 from public.download_attempts where order_id = o.id and state = 'receipt_verified'
  ) then
    perform private.fail('CN_CHANGE_OF_MIND_RESTRICTED');
  end if;
  next_status := case when o.status = 'awaiting_payment' then 'cancelled' else 'refund_requested' end;
  update public.orders
    set status = next_status, refund_reason = p_reason, refund_requested_at = now()
    where id = o.id;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, next_status, jsonb_build_object('reason', p_reason));
  return next_status;
end $$;

create or replace function public.issue_download(p_order uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  o public.orders;
  asset public.asset_versions;
  created uuid;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status <> 'paid' then
    perform private.fail('CN_NOT_PAID');
  end if;
  if exists (
    select 1 from public.download_attempts
    where order_id = o.id and state in ('issued', 'transferring') and expires_at > now()
  ) then
    perform private.fail('CN_ATTEMPT_ACTIVE');
  end if;
  select * into asset from public.asset_versions where id = o.asset_version_id;
  insert into public.download_attempts (order_id, user_id, session_id, asset_version_id, expires_at, byte_length, sha256)
    values (o.id, uid, sid, asset.id, now() + interval '120 seconds', asset.byte_length, asset.sha256)
    returning id into created;
  return created;
end $$;

-- Lock order: always the order row first, then the attempt row.
create or replace function public.begin_download(p_attempt uuid)
returns table (object_path text, byte_length bigint, sha256 text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  target uuid;
  o public.orders;
  a public.download_attempts;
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
  update public.download_attempts set state = 'transferring' where id = a.id;
  return query
    select v.object_path, v.byte_length, v.sha256 from public.asset_versions v where v.id = a.asset_version_id;
end $$;

create or replace function public.finish_download(p_attempt uuid, p_bytes bigint, p_digest text, p_failed boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  target uuid;
  o public.orders;
  a public.download_attempts;
  failed boolean := coalesce(p_failed, false);
  matches boolean;
  verified boolean;
  next_state text;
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
  matches := not failed and p_bytes is not distinct from a.byte_length and p_digest is not distinct from a.sha256;
  if a.state = 'receipt_verified' then
    return matches; -- replay never counts twice
  end if;
  if a.state not in ('issued', 'transferring') then
    return false;
  end if;
  verified := a.state = 'transferring' and o.status = 'paid' and a.expires_at > now() and matches;
  next_state := case when verified then 'receipt_verified' when failed then 'failed' else 'ambiguous' end;
  update public.download_attempts
    set state = next_state, received_at = case when verified then now() end
    where id = a.id;
  if verified then
    update public.orders set first_receipt_at = coalesce(first_receipt_at, now()) where id = o.id;
  end if;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'download_' || next_state, jsonb_build_object('attempt', a.id));
  return verified;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security and privileges
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.admin_grants enable row level security;
alter table public.products enable row level security;
alter table public.asset_versions enable row level security;
alter table public.orders enable row level security;
alter table public.payment_confirmations enable row level security;
alter table public.download_attempts enable row level security;
alter table public.audit_events enable row level security;
alter table public.notification_outbox enable row level security;

revoke all on public.profiles, public.admin_grants, public.products, public.asset_versions, public.orders,
  public.payment_confirmations, public.download_attempts, public.audit_events, public.notification_outbox
  from anon, authenticated;

grant select on public.products to anon, authenticated;
grant select on public.profiles, public.asset_versions, public.orders, public.payment_confirmations,
  public.download_attempts, public.audit_events, public.notification_outbox to authenticated;
-- admin_grants: no API privilege at all; use public.is_admin().

create policy products_read on public.products for select to anon, authenticated
  using (status = 'published' or (select public.is_admin()));
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy asset_versions_read on public.asset_versions for select to authenticated
  using ((select public.is_admin()));
create policy orders_read on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy payment_confirmations_read on public.payment_confirmations for select to authenticated
  using ((select public.is_admin()));
create policy download_attempts_read on public.download_attempts for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy audit_events_read on public.audit_events for select to authenticated
  using ((select public.is_admin()));
create policy notification_outbox_read on public.notification_outbox for select to authenticated
  using ((select public.is_admin()));

revoke execute on all functions in schema private from public;
revoke execute on function public.is_admin(), public.place_order(text), public.confirm_payment(uuid, text),
  public.set_product_status(text, text), public.request_refund(uuid, text), public.issue_download(uuid),
  public.begin_download(uuid), public.finish_download(uuid, bigint, text, boolean)
  from public, anon;
grant execute on function public.is_admin(), public.place_order(text), public.confirm_payment(uuid, text),
  public.set_product_status(text, text), public.request_refund(uuid, text), public.issue_download(uuid),
  public.begin_download(uuid), public.finish_download(uuid, bigint, text, boolean)
  to authenticated;
-- The products policy evaluates is_admin() for anonymous readers too; it only
-- ever answers false for them.
grant execute on function public.is_admin() to anon;

-- ---------------------------------------------------------------------------
-- Private storage for paid PDFs
-- ---------------------------------------------------------------------------

-- No storage.objects policy is created for this bucket, so only the service
-- role (used server-side after begin_download authorizes an attempt) can read.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('paid-workbooks', 'paid-workbooks', false, array['application/pdf'])
on conflict (id) do update set public = false;
