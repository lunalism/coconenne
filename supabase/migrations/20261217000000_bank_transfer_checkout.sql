-- COCONENNE migration 7: monthly-workbook pricing and manual bank-transfer checkout (DEC-052).
-- Applies on top of migrations 1–6. Extends the existing commerce flow; no parallel order system.
--
-- 1. Payment accounts live in the private schema (no Data API privilege at all). Operators manage them
--    through SECURITY DEFINER functions that require full Studio authorization (public.is_admin():
--    grant + app-registered aal2 session). New accounts start inactive; only active accounts can be
--    chosen for new orders; accounts referenced by orders are archived, never deleted. Audit rows record
--    which account and which fields changed, never the bank, number or payee.
-- 2. Each new order stores an immutable payment-destination snapshot (order_payments): the chosen
--    account's id, bank, number, payee, the exact amount and the depositor name the customer entered.
--    Later edits, deactivation or archival of the account never change an existing order.
-- 3. Sale readiness has one definition (private.product_blockers), used by place_order and by the
--    storefront (public.catalog_sale). Price alone never enables sales: the product must be published
--    with a price, a current file version whose latest verification passed, active purchase and
--    download notices, and at least one active payment account.
--    set_product_status additionally requires the active purchase and download notices to publish.
-- 4. place_order takes the payment account, the depositor name and the price the customer saw
--    (a changed price is refused, never silently charged). confirm_payment takes the deposit amount
--    the operator actually saw in the bank account; it must equal the order amount.
-- 5. report_transfer records the customer's “입금했습니다” notice. It never confirms payment and never
--    unlocks downloads. There is no automatic expiry of unpaid orders (owner decision pending).
-- 6. Products carry their own storefront data (description, cover, display order), so a product
--    registered in Studio (single or bulk) appears in the catalog without code changes. Covers live in
--    a public image bucket (product-covers) or are site assets (/covers/…); paid PDFs stay in the
--    private paid-workbooks bucket and are registered as asset versions, then verified by the server.
--    Publishing also needs a description and a cover. New products are drafts.
-- 7. Product categories live in the database (handwriting, diary, font to start; operators can add
--    more). A new product's URL is /products/{category code}-{sequence}, the sequence allocated per
--    category under a row lock and never reused (six digits, growing past 999999). Creation is
--    idempotent per client request id, so a retried bulk row never allocates a second URL. A product's
--    slug never changes (title or category edits keep the URL). Existing slugs are not touched.
--    Category codes are immutable once used; used categories are archived, never deleted. Diary
--    products may carry duration, dated/undated, a year or year-month range and colour; workbooks an
--    issue month and, only if stated, a year (the 12 issues get their month, no year). Details arrive as
--    one jsonb object validated by private.product_details (also for filename-assisted Studio
--    suggestions, which are only suggestions); none is part of the URL. The font
--    category cannot be sold until a font file and licence workflow exists (readiness blocker).
-- No prices, accounts, products or notices are inserted here; only the three starting categories.

-- ---------------------------------------------------------------------------
-- 0. Product storefront fields and the public cover bucket
-- ---------------------------------------------------------------------------

alter table public.products
  add column description text check (description is null or (description = btrim(description) and length(description) between 1 and 2000)),
  -- 'products/<product id>/<file>' in the product-covers bucket, or a site asset '/covers/<file>'.
  add column cover_path text check (cover_path is null or cover_path ~ '^(products/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}|/covers/[A-Za-z0-9._-]{1,100})$'),
  add column sort_order integer not null default 1000 check (sort_order between 0 and 100000);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-covers', 'product-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Categories. kind decides which optional fields apply ('diary') and whether sales are possible
-- ('font': not yet). next_number is the next URL sequence; it only grows.
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9]{1,19}$'),
  name text not null check (name = btrim(name) and length(name) between 1 and 40),
  kind text not null check (kind in ('workbook', 'diary', 'font')),
  status text not null default 'active' check (status in ('active', 'archived')),
  sort_order integer not null default 1000 check (sort_order between 0 and 100000),
  next_number bigint not null default 1 check (next_number >= 1),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  check ((status = 'archived') = (archived_at is not null))
);
alter table public.product_categories enable row level security;
revoke all on public.product_categories from anon, authenticated;
-- Names and codes are public catalog data; writes only through the Studio functions below.
grant select on public.product_categories to anon, authenticated;
create policy product_categories_read on public.product_categories for select to anon, authenticated using (true);

insert into public.product_categories (code, name, kind, sort_order) values
  ('handwriting', '손글씨 교재', 'workbook', 1), ('diary', '다이어리 PDF', 'diary', 2), ('font', '폰트', 'font', 3)
on conflict (code) do nothing;

-- A code or kind can change only while unused (no product, no number ever allocated); the starting
-- three never change code or kind; the sequence never goes back.
create or replace function private.product_categories_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.code in ('handwriting', 'diary', 'font') or old.next_number > 1
       or exists (select 1 from public.products where category_id = old.id) then
      raise exception 'CN_CATEGORY_REFERENCED' using errcode = 'P0001';
    end if;
    return old;
  end if;
  if new.next_number < old.next_number then
    raise exception 'CN_CATEGORY_LOCKED' using errcode = 'P0001';
  end if;
  if (new.code <> old.code or new.kind <> old.kind) and (old.code in ('handwriting', 'diary', 'font') or old.next_number > 1
     or exists (select 1 from public.products where category_id = old.id)) then
    raise exception 'CN_CATEGORY_LOCKED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger product_categories_guard before update or delete on public.product_categories
  for each row execute function private.product_categories_guard();

alter table public.products
  add column category_id uuid references public.product_categories (id) on delete restrict,
  -- Optional diary details (kind 'diary' only). Never part of the URL. A date range is years, or
  -- year-months when both month ends are known; a year range alone says nothing about month boundaries.
  -- Duration is separate and must agree with the range (private.product_details).
  add column duration_months integer check (duration_months is null or duration_months between 1 and 60),
  add column dated boolean,
  add column year_from integer check (year_from is null or year_from between 2000 and 2100),
  add column month_from integer check (month_from is null or month_from between 1 and 12),
  add column year_to integer check (year_to is null or year_to between 2000 and 2100),
  add column month_to integer check (month_to is null or month_to between 1 and 12),
  add column colour text check (colour is null or (colour = btrim(colour) and length(colour) between 1 and 40)),
  -- Optional issue details (kind 'workbook' only): the month an issue belongs to, and a year only when
  -- the content states one (the 12 monthly issues have none).
  add column issue_year integer check (issue_year is null or issue_year between 2000 and 2100),
  add column issue_month integer check (issue_month is null or issue_month between 1 and 12),
  add constraint products_years check (
    (year_from is null and year_to is null and month_from is null and month_to is null)
    or (year_from is not null and dated is true and (year_to is null or year_to between year_from and year_from + 10)
        and (month_from is null) = (month_to is null)
        and (month_from is null or (year_to is not null and (year_to, month_to) >= (year_from, month_from))))),
  add constraint products_issue check (issue_year is null or issue_month is not null);
-- Every existing product (the 12 monthly issues) is a handwriting workbook. Their slugs stay as they are.
update public.products set category_id = (select id from public.product_categories where code = 'handwriting') where category_id is null;
-- The issues' month is stated by their slug and title (N월호); no year is stated, so none is set.
update public.products set issue_month = substring(slug from '^bimoji-monthly-(\d{2})$')::integer
  where slug ~ '^bimoji-monthly-(0[1-9]|1[0-2])$';
alter table public.products alter column category_id set not null;
create index products_category on public.products (category_id);

-- Slugs never change (URLs stay stable through title and category edits). A missing category on a
-- direct insert means handwriting; an archived category cannot take new products; diary details only
-- on diary products.
create or replace function private.products_category_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  cat public.product_categories;
begin
  if tg_op = 'UPDATE' and new.slug <> old.slug then
    raise exception 'CN_SLUG_IMMUTABLE' using errcode = 'P0001';
  end if;
  if new.category_id is null then
    select id into new.category_id from public.product_categories where code = 'handwriting';
  end if;
  select * into cat from public.product_categories where id = new.category_id;
  if (tg_op = 'INSERT' or new.category_id <> old.category_id) and cat.status <> 'active' then
    raise exception 'CN_CATEGORY_ARCHIVED' using errcode = 'P0001';
  end if;
  if cat.kind <> 'diary' and (new.duration_months is not null or new.dated is not null or new.year_from is not null
     or new.month_from is not null or new.year_to is not null or new.month_to is not null or new.colour is not null) then
    raise exception 'CN_DIARY_FIELDS' using errcode = 'P0001';
  end if;
  if cat.kind <> 'workbook' and (new.issue_year is not null or new.issue_month is not null) then
    raise exception 'CN_ISSUE_FIELDS' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger products_category_guard before insert or update on public.products
  for each row execute function private.products_category_guard();

-- Idempotency of Studio product creation: one row per client request id.
create table private.product_requests (
  request_id uuid primary key,
  product_id uuid not null unique references public.products (id) on delete cascade,
  operator uuid not null,
  created_at timestamptz not null default now()
);
revoke all on private.product_requests from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 1. Payment accounts (private)
-- ---------------------------------------------------------------------------

create table private.payment_accounts (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null check (bank_name = btrim(bank_name) and length(bank_name) between 1 and 40),
  -- Digits with single hyphens between groups, as printed by Korean banks.
  account_number text not null check (account_number ~ '^[0-9]+(-[0-9]+)*$' and length(account_number) between 6 and 40),
  account_holder text not null check (account_holder = btrim(account_holder) and length(account_holder) between 1 and 60),
  status text not null default 'inactive' check (status in ('inactive', 'active', 'archived')),
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check ((status = 'archived') = (archived_at is not null))
);

create index payment_accounts_order on private.payment_accounts (sort_order);

create trigger payment_accounts_touch before update on private.payment_accounts
  for each row execute function private.touch_updated_at();

-- Archived is final: an archived account keeps its details for the orders that used it.
create or replace function private.payment_accounts_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = 'archived' then
    perform private.fail('CN_ACCOUNT_ARCHIVED');
  end if;
  return new;
end $$;

create trigger payment_accounts_guard before update on private.payment_accounts
  for each row execute function private.payment_accounts_guard();

revoke all on private.payment_accounts from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Order payment-destination snapshot and the customer's transfer notice
-- ---------------------------------------------------------------------------

create table public.order_payments (
  order_id uuid primary key references public.orders (id),
  user_id uuid not null references auth.users (id) on delete restrict,
  account_id uuid not null references private.payment_accounts (id) on delete restrict,
  bank_name text not null,
  account_number text not null,
  account_holder text not null,
  amount_krw integer not null check (amount_krw > 0),
  depositor_name text not null check (depositor_name = btrim(depositor_name) and length(depositor_name) between 1 and 40),
  created_at timestamptz not null default now()
);

create index order_payments_account on public.order_payments (account_id);

create trigger order_payments_immutable before update or delete on public.order_payments
  for each row execute function private.forbid_change();

alter table public.order_payments enable row level security;
revoke all on public.order_payments from anon, authenticated;
grant select on public.order_payments to authenticated;
-- The customer sees the instructions of their own orders only; operators see all (full Studio auth).
create policy order_payments_read on public.order_payments for select to authenticated
  using ((user_id = (select auth.uid()) and (select public.session_is_active())) or (select public.is_admin()));

-- “입금했습니다”: a customer notice for operators, never a payment confirmation.
alter table public.orders add column transfer_reported_at timestamptz;

-- ---------------------------------------------------------------------------
-- 3. Sale readiness: one definition
-- ---------------------------------------------------------------------------

-- Product-level reasons a product cannot be ordered, in the order the storefront explains them.
-- Account availability is separate (it is shared by all products): see private.has_active_account().
create or replace function private.product_blockers(p_product uuid)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  prod public.products;
  blockers text[] := '{}';
begin
  select * into prod from public.products where id = p_product;
  if not found then
    return array['not_found'];
  end if;
  if prod.status <> 'published' then
    blockers := array_append(blockers, 'not_published');
  end if;
  if (select kind from public.product_categories where id = prod.category_id) = 'font' then
    blockers := array_append(blockers, 'not_sellable'); -- fonts need their own file and licence workflow
  end if;
  if prod.price_krw is null or prod.price_krw <= 0 then
    blockers := array_append(blockers, 'no_price');
  end if;
  if prod.description is null then
    blockers := array_append(blockers, 'no_description');
  end if;
  if prod.cover_path is null then
    blockers := array_append(blockers, 'no_cover');
  end if;
  if prod.current_asset_version_id is null then
    blockers := array_append(blockers, 'no_file');
  elsif not coalesce((
    select v.ok from public.asset_verifications v
    where v.asset_version_id = prod.current_asset_version_id order by v.id desc limit 1
  ), false) then
    blockers := array_append(blockers, 'file_unverified');
  end if;
  if not exists (select 1 from public.consent_documents where kind = 'purchase' and status = 'active') then
    blockers := array_append(blockers, 'no_purchase_notice');
  end if;
  if not exists (select 1 from public.consent_documents where kind = 'download' and status = 'active') then
    blockers := array_append(blockers, 'no_download_notice');
  end if;
  return blockers;
end $$;

create or replace function private.has_active_account()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.payment_accounts where status = 'active');
$$;

-- Storefront availability for published products (drafts stay invisible, as under RLS). Returns no
-- account details. orderable = no product blocker and at least one active payment account.
create or replace function public.catalog_sale()
returns table (slug text, title text, description text, cover_path text, sort_order integer,
  price_krw integer, orderable boolean, reason text, category text, category_name text,
  duration_months integer, dated boolean, year_from integer, month_from integer, year_to integer, month_to integer,
  colour text, issue_year integer, issue_month integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  accounts boolean := private.has_active_account();
begin
  return query
    select p.slug, p.title, p.description, p.cover_path, p.sort_order, p.price_krw, b.blockers = '{}'::text[] and accounts,
      case when b.blockers <> '{}'::text[] then b.blockers[1] when not accounts then 'no_payment_account' end,
      c.code, c.name, p.duration_months, p.dated, p.year_from, p.month_from, p.year_to, p.month_to,
      p.colour, p.issue_year, p.issue_month
    from public.products p
    join public.product_categories c on c.id = p.category_id
    cross join lateral (select private.product_blockers(p.id) as blockers) b
    where p.status = 'published'
    order by p.sort_order, p.slug;
end $$;

-- Bank choices for the order form: names only. Numbers and payees are shown only on the customer's
-- own order, from its snapshot.
create or replace function public.checkout_payment_accounts()
returns table (id uuid, bank_name text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.bank_name from private.payment_accounts a where a.status = 'active' order by a.sort_order, a.created_at;
$$;

-- ---------------------------------------------------------------------------
-- 4. Ordering and confirmation
-- ---------------------------------------------------------------------------

drop function public.place_order(text, text);
create function public.place_order(p_slug text, p_consent_document text, p_account uuid, p_depositor text, p_expected_price integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  prod public.products;
  doc public.consent_documents;
  acct private.payment_accounts;
  depositor text := btrim(coalesce(p_depositor, ''));
  existing uuid;
  created uuid;
begin
  -- Locks the product row against a concurrent price or status change until this order commits.
  select * into prod from public.products where slug = p_slug for share;
  -- A missing purchase notice is reported by active_consent below (CN_CONSENT_*), as before.
  if not found or array_remove(private.product_blockers(prod.id), 'no_purchase_notice') <> '{}'::text[] then
    perform private.fail('CN_PRODUCT_UNAVAILABLE');
  end if;
  if p_expected_price is distinct from prod.price_krw then
    perform private.fail('CN_PRICE_CHANGED');
  end if;
  doc := private.active_consent(p_consent_document, 'purchase');
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || prod.id::text, 0));
  select id into existing from public.orders
    where user_id = uid and product_id = prod.id and status <> 'cancelled';
  if found then
    return existing; -- a repeated submission keeps the original order and its payment instructions
  end if;
  if length(depositor) not between 1 and 40 then
    perform private.fail('CN_DEPOSITOR_REQUIRED');
  end if;
  -- Locks the account row: a concurrent deactivation waits for this order, or this order sees it inactive.
  select * into acct from private.payment_accounts where id = p_account for share;
  if not found or acct.status <> 'active' then
    perform private.fail(case when private.has_active_account() then 'CN_ACCOUNT_UNAVAILABLE' else 'CN_NO_PAYMENT_ACCOUNT' end);
  end if;
  insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw)
    values (uid, prod.id, prod.current_asset_version_id, prod.title, prod.price_krw)
    returning id into created;
  insert into public.order_payments (order_id, user_id, account_id, bank_name, account_number, account_holder, amount_krw, depositor_name)
    values (created, uid, acct.id, acct.bank_name, acct.account_number, acct.account_holder, prod.price_krw, depositor);
  insert into public.consent_records (user_id, order_id, document_id, kind, body_sha256, session_id)
    values (uid, created, doc.id, 'purchase', doc.body_sha256, sid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (created, uid, 'order_created', jsonb_build_object('purchase_consent', doc.id, 'account', acct.id));
  return created;
end $$;

create or replace function public.report_transfer(p_order uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  o public.orders;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  if o.transfer_reported_at is not null then
    return o.transfer_reported_at; -- repeated presses change nothing
  end if;
  update public.orders set transfer_reported_at = now() where id = o.id returning transfer_reported_at into o.transfer_reported_at;
  insert into public.audit_events (order_id, actor, kind) values (o.id, uid, 'transfer_reported');
  return o.transfer_reported_at;
end $$;

-- The operator enters the amount actually deposited; it must equal the order amount. A repeated
-- confirmation of a paid order changes nothing and says so; other states are refused.
drop function public.confirm_payment(uuid, text);
create function public.confirm_payment(p_order uuid, p_evidence_ref text, p_amount_krw integer)
returns text language plpgsql security definer set search_path = '' as $$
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
    return 'already_confirmed';
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  if p_amount_krw is distinct from o.price_krw then
    perform private.fail('CN_AMOUNT_MISMATCH');
  end if;
  insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, evidence_ref)
    values (o.id, p_amount_krw, uid, btrim(p_evidence_ref));
  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  insert into public.notification_outbox (order_id, kind) values (o.id, 'library_ready')
    on conflict do nothing;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'payment_confirmed', jsonb_build_object('amount_krw', p_amount_krw));
  return 'confirmed';
end $$;

-- Publishing now also requires active purchase and download notices (same rule as the storefront,
-- minus the shared payment-account check, which catalog_sale applies to every product at once).
create or replace function public.set_product_status(p_slug text, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod public.products;
  blockers text[];
begin
  if p_status not in ('draft', 'published', 'archived') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  select * into prod from public.products where slug = p_slug for update;
  if not found then
    perform private.fail('CN_PRODUCT_NOT_FOUND');
  end if;
  if p_status = 'published' then
    blockers := array_remove(private.product_blockers(prod.id), 'not_published');
    if 'not_sellable' = any(blockers) then
      perform private.fail('CN_CATEGORY_NOT_SELLABLE');
    elsif blockers && array['no_price', 'no_file', 'no_description', 'no_cover'] then
      perform private.fail('CN_PRODUCT_INCOMPLETE');
    elsif 'file_unverified' = any(blockers) then
      perform private.fail('CN_ASSET_UNVERIFIED');
    elsif blockers <> '{}'::text[] then
      perform private.fail('CN_NOTICE_REQUIRED');
    end if;
  end if;
  update public.products set status = p_status where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_status', jsonb_build_object('slug', p_slug, 'from', prod.status, 'to', p_status));
end $$;

-- ---------------------------------------------------------------------------
-- 5. Studio: prices and payment accounts (full Studio authorization in SQL)
-- ---------------------------------------------------------------------------

-- Prices are whole won. A change applies to new orders only (orders keep price_krw and their snapshot).
create or replace function public.studio_set_product_price(p_slug text, p_price_krw integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod public.products;
begin
  if p_price_krw is null or p_price_krw not between 1 and 10000000 then
    perform private.fail('CN_PRICE_INVALID');
  end if;
  select * into prod from public.products where slug = p_slug for update;
  if not found then
    perform private.fail('CN_PRODUCT_NOT_FOUND');
  end if;
  if prod.price_krw is not distinct from p_price_krw then
    return;
  end if;
  update public.products set price_krw = p_price_krw where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_price', jsonb_build_object('slug', prod.slug, 'from', prod.price_krw, 'to', p_price_krw));
end $$;

create or replace function private.account_audit(p_actor uuid, p_kind text, p_detail jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.audit_events (actor, kind, detail) values (p_actor, p_kind, p_detail);
$$;

-- Full details for the operator (Studio → 설정 → 입금 계좌), with how many orders used each account.
create or replace function public.studio_payment_accounts()
returns table (id uuid, bank_name text, account_number text, account_holder text, status text, sort_order integer,
  created_at timestamptz, updated_at timestamptz, archived_at timestamptz, order_count bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select a.id, a.bank_name, a.account_number, a.account_holder, a.status, a.sort_order, a.created_at, a.updated_at, a.archived_at,
      (select count(*) from public.order_payments op where op.account_id = a.id)
    from private.payment_accounts a
    order by a.status = 'archived', a.sort_order, a.created_at;
end $$;

-- Adds (p_id null; starts inactive, last in order) or edits an account. Values are validated here;
-- the audit row lists only the changed field names.
create or replace function public.studio_payment_account_save(p_id uuid, p_bank text, p_number text, p_holder text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  bank text := btrim(coalesce(p_bank, ''));
  acct_number text := regexp_replace(btrim(coalesce(p_number, '')), '\s+', '', 'g');
  holder text := btrim(coalesce(p_holder, ''));
  acct private.payment_accounts;
  changed text[] := '{}';
  created uuid;
begin
  if length(bank) not between 1 and 40 or holder = '' or length(holder) > 60
     or acct_number !~ '^[0-9]+(-[0-9]+)*$' or length(acct_number) not between 6 and 40 then
    perform private.fail('CN_ACCOUNT_INVALID');
  end if;
  if p_id is null then
    perform pg_advisory_xact_lock(hashtextextended('payment_accounts', 0));
    insert into private.payment_accounts (bank_name, account_number, account_holder, sort_order)
      values (bank, acct_number, holder, coalesce((select max(sort_order) from private.payment_accounts), 0) + 1)
      returning id into created;
    perform private.account_audit(uid, 'payment_account_created', jsonb_build_object('account', created));
    return created;
  end if;
  select * into acct from private.payment_accounts where id = p_id for update;
  if not found then
    perform private.fail('CN_ACCOUNT_NOT_FOUND');
  end if;
  if acct.status = 'archived' then
    perform private.fail('CN_ACCOUNT_ARCHIVED');
  end if;
  if acct.bank_name <> bank then changed := array_append(changed, 'bank_name'); end if;
  if acct.account_number <> acct_number then changed := array_append(changed, 'account_number'); end if;
  if acct.account_holder <> holder then changed := array_append(changed, 'account_holder'); end if;
  if changed = '{}'::text[] then
    return acct.id;
  end if;
  update private.payment_accounts set bank_name = bank, account_number = acct_number, account_holder = holder where id = acct.id;
  perform private.account_audit(uid, 'payment_account_updated', jsonb_build_object('account', acct.id, 'fields', to_jsonb(changed)));
  return acct.id;
end $$;

-- inactive <-> active, or any non-archived -> archived (final). Waits for in-flight orders that
-- locked this account, so an order either commits with it or sees it inactive.
create or replace function public.studio_payment_account_set_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  acct private.payment_accounts;
begin
  if p_status not in ('inactive', 'active', 'archived') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  select * into acct from private.payment_accounts where id = p_id for update;
  if not found then
    perform private.fail('CN_ACCOUNT_NOT_FOUND');
  end if;
  if acct.status = 'archived' then
    perform private.fail('CN_ACCOUNT_ARCHIVED');
  end if;
  if acct.status = p_status then
    return;
  end if;
  update private.payment_accounts
    set status = p_status, archived_at = case when p_status = 'archived' then now() end
    where id = acct.id;
  perform private.account_audit(uid, 'payment_account_status', jsonb_build_object('account', acct.id, 'from', acct.status, 'to', p_status));
end $$;

-- Moves an account one place up (-1) or down (+1) among non-archived accounts.
create or replace function public.studio_payment_account_move(p_id uuid, p_offset integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  ids uuid[];
  pos integer;
  neighbour integer;
begin
  if p_offset not in (-1, 1) then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('payment_accounts', 0));
  select array_agg(r.id order by r.sort_order, r.created_at) into ids
    from (select pa.id, pa.sort_order, pa.created_at from private.payment_accounts pa where pa.status <> 'archived' for update) r;
  pos := array_position(ids, p_id);
  if pos is null then
    perform private.fail('CN_ACCOUNT_NOT_FOUND');
  end if;
  neighbour := pos + p_offset;
  if neighbour < 1 or neighbour > cardinality(ids) then
    return;
  end if;
  ids[pos] := ids[neighbour];
  ids[neighbour] := p_id;
  -- Renumber densely in the new order.
  update private.payment_accounts pa set sort_order = o.n::integer
    from unnest(ids) with ordinality as o(account, n) where pa.id = o.account and pa.sort_order <> o.n;
  perform private.account_audit(uid, 'payment_account_reordered', jsonb_build_object('account', p_id, 'offset', p_offset));
end $$;

-- Deletes an inactive account that no order ever used; otherwise archive it.
create or replace function public.studio_payment_account_delete(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  acct private.payment_accounts;
begin
  select * into acct from private.payment_accounts where id = p_id for update;
  if not found then
    perform private.fail('CN_ACCOUNT_NOT_FOUND');
  end if;
  if acct.status = 'active' then
    perform private.fail('CN_ACCOUNT_ACTIVE');
  end if;
  if exists (select 1 from public.order_payments where account_id = acct.id) then
    perform private.fail('CN_ACCOUNT_REFERENCED');
  end if;
  delete from private.payment_accounts where id = acct.id;
  perform private.account_audit(uid, 'payment_account_deleted', jsonb_build_object('account', acct.id));
end $$;

-- ---------------------------------------------------------------------------
-- 6. Studio: product registration (single and bulk use the same function), cover and paid file
-- ---------------------------------------------------------------------------

create or replace function private.clean_text(p_value text)
returns text language sql immutable set search_path = '' as $$
  -- Control characters except line feed are removed; empty becomes null.
  select nullif(btrim(regexp_replace(coalesce(p_value, ''), '[\x01-\x09\x0B-\x1F\x7F]', '', 'g')), '');
$$;

-- Product details from Studio, as one jsonb object (keys below; absent or null = not set). Typed,
-- validated and returned as a record; the same rules run in the browser and the server action
-- (lib/admin/products.ts), but this function is the authority. Diary keys only for diary categories,
-- issue keys only for workbook categories; unknown keys or wrong types are refused.
create type private.product_detail as (duration_months integer, dated boolean, year_from integer, month_from integer,
  year_to integer, month_to integer, colour text, issue_year integer, issue_month integer);
create or replace function private.product_details(p_kind text, p_details jsonb)
returns private.product_detail language plpgsql stable set search_path = '' as $$
declare
  d jsonb := coalesce(p_details, '{}'::jsonb);
  r private.product_detail;
  k text;
  expected text;
  years integer;
  span integer;
begin
  if jsonb_typeof(d) <> 'object' then
    perform private.fail('CN_PRODUCT_FIELDS');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('duration_months', 'dated', 'year_from', 'month_from', 'year_to', 'month_to', 'colour', 'issue_year', 'issue_month') then
      perform private.fail('CN_PRODUCT_FIELDS');
    end if;
    expected := case k when 'dated' then 'boolean' when 'colour' then 'string' else 'number' end;
    if jsonb_typeof(d -> k) not in ('null', expected) then
      perform private.fail('CN_PRODUCT_FIELDS');
    end if;
    if jsonb_typeof(d -> k) = 'number' and (d ->> k) !~ '^[0-9]{1,6}$' then
      perform private.fail('CN_PRODUCT_FIELDS');
    end if;
  end loop;
  r.duration_months := (d ->> 'duration_months')::integer;
  r.dated := (d ->> 'dated')::boolean;
  r.year_from := (d ->> 'year_from')::integer;
  r.month_from := (d ->> 'month_from')::integer;
  r.year_to := (d ->> 'year_to')::integer;
  r.month_to := (d ->> 'month_to')::integer;
  r.colour := private.clean_text(d ->> 'colour');
  r.issue_year := (d ->> 'issue_year')::integer;
  r.issue_month := (d ->> 'issue_month')::integer;
  if p_kind <> 'diary' and (r.duration_months is not null or r.dated is not null or r.year_from is not null or r.month_from is not null
     or r.year_to is not null or r.month_to is not null or r.colour is not null) then
    perform private.fail('CN_DIARY_FIELDS');
  end if;
  if p_kind <> 'workbook' and (r.issue_year is not null or r.issue_month is not null) then
    perform private.fail('CN_ISSUE_FIELDS');
  end if;
  if (r.issue_month is not null and r.issue_month not between 1 and 12)
     or (r.issue_year is not null and (r.issue_month is null or r.issue_year not between 2000 and 2100)) then
    perform private.fail('CN_ISSUE_FIELDS');
  end if;
  if (r.duration_months is not null and r.duration_months not between 1 and 60)
     or (r.colour is not null and length(r.colour) > 40)
     or (r.year_from is null and (r.year_to is not null or r.month_from is not null or r.month_to is not null))
     or (r.year_from is not null and (r.dated is not true or r.year_from not between 2000 and 2100))
     or (r.year_to is not null and r.year_to not between r.year_from and r.year_from + 10)
     or ((r.month_from is null) <> (r.month_to is null))
     or (r.month_from is not null and (r.month_from not between 1 and 12 or r.month_to not between 1 and 12
         or r.year_to is null or (r.year_to, r.month_to) < (r.year_from, r.month_from))) then
    perform private.fail('CN_DIARY_FIELDS');
  end if;
  -- Duration must agree with the range: exactly, when both month ends are known; otherwise within what
  -- the years allow (a 2027–2031 range spans 38 to 60 months, depending on boundaries not stated).
  if r.duration_months is not null and r.year_from is not null then
    if r.month_from is not null then
      span := (r.year_to - r.year_from) * 12 + (r.month_to - r.month_from) + 1;
      if r.duration_months <> span then
        perform private.fail('CN_DIARY_FIELDS');
      end if;
    else
      years := coalesce(r.year_to, r.year_from) - r.year_from + 1;
      if r.duration_months > years * 12 or r.duration_months < greatest(1, (years - 2) * 12 + 2) then
        perform private.fail('CN_DIARY_FIELDS');
      end if;
    end if;
  end if;
  return r;
end $$;

-- The next URL of a category: '{code}-{six digits}', growing past 999999 (never wrapping). The row
-- lock serializes concurrent allocations; a number taken by a product is never handed out again.
create or replace function private.allocate_slug(p_category uuid)
returns text language plpgsql set search_path = '' as $$
declare
  v_code text;
  n bigint;
  candidate text;
begin
  loop
    update public.product_categories set next_number = next_number + 1
      where id = p_category and status = 'active' returning code, next_number - 1 into v_code, n;
    if not found then
      perform private.fail('CN_CATEGORY_ARCHIVED');
    end if;
    candidate := v_code || '-' || case when n < 1000000 then lpad(n::text, 6, '0') else n::text end;
    -- A slug registered by hand could collide; skip that number (gaps are fine).
    exit when not exists (select 1 from public.products where slug = candidate);
  end loop;
  return candidate;
end $$;

-- Creates one draft product with an allocated URL. p_request is a client-generated id: repeating a
-- request (a retried bulk row, a double submit) returns the product it created, with the same URL,
-- and allocates nothing. Returns {id, slug, replayed}.
create or replace function public.studio_create_product(p_request uuid, p_category text, p_title text, p_description text,
  p_price_krw integer, p_sort_order integer, p_details jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_title text := private.clean_text(p_title);
  v_description text := private.clean_text(p_description);
  det private.product_detail;
  cat public.product_categories;
  earlier private.product_requests;
  v_slug text;
  created uuid;
begin
  if p_request is null then
    perform private.fail('CN_PRODUCT_FIELDS');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('product-request:' || p_request::text, 0));
  select * into earlier from private.product_requests where request_id = p_request;
  if found then
    if earlier.operator <> uid then
      perform private.fail('CN_REQUEST_CONFLICT');
    end if;
    return jsonb_build_object('id', earlier.product_id, 'replayed', true,
      'slug', (select slug from public.products where id = earlier.product_id));
  end if;
  if v_title is null or length(v_title) > 200 or (v_description is not null and length(v_description) > 2000) then
    perform private.fail('CN_PRODUCT_FIELDS');
  end if;
  if p_price_krw is not null and p_price_krw not between 1 and 10000000 then
    perform private.fail('CN_PRICE_INVALID');
  end if;
  if p_sort_order is not null and p_sort_order not between 0 and 100000 then
    perform private.fail('CN_PRODUCT_FIELDS');
  end if;
  select * into cat from public.product_categories where code = p_category;
  if not found then
    perform private.fail('CN_CATEGORY_NOT_FOUND');
  elsif cat.status <> 'active' then
    perform private.fail('CN_CATEGORY_ARCHIVED');
  end if;
  det := private.product_details(cat.kind, p_details);
  v_slug := private.allocate_slug(cat.id);
  insert into public.products (slug, title, description, price_krw, sort_order, category_id, duration_months, dated,
      year_from, month_from, year_to, month_to, colour, issue_year, issue_month)
    values (v_slug, v_title, v_description, p_price_krw, coalesce(p_sort_order, 1000), cat.id, det.duration_months, det.dated,
      det.year_from, det.month_from, det.year_to, det.month_to, det.colour, det.issue_year, det.issue_month)
    returning id into created;
  insert into private.product_requests (request_id, product_id, operator) values (p_request, created, uid);
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_created', jsonb_build_object('slug', v_slug, 'category', cat.code, 'price_krw', p_price_krw));
  return jsonb_build_object('id', created, 'slug', v_slug, 'replayed', false);
end $$;

-- Category, title, description, display order and diary details. The URL (slug) never changes.
-- Existing orders keep their title snapshot.
create or replace function public.studio_update_product(p_slug text, p_category text, p_title text, p_description text,
  p_sort_order integer, p_details jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod public.products;
  cat public.product_categories;
  v_title text := private.clean_text(p_title);
  v_description text := private.clean_text(p_description);
  det private.product_detail;
  changed text[] := '{}';
begin
  if v_title is null or length(v_title) > 200 or (v_description is not null and length(v_description) > 2000)
     or p_sort_order is null or p_sort_order not between 0 and 100000 then
    perform private.fail('CN_PRODUCT_FIELDS');
  end if;
  select * into prod from public.products where products.slug = p_slug for update;
  if not found then
    perform private.fail('CN_PRODUCT_NOT_FOUND');
  end if;
  select * into cat from public.product_categories where code = p_category;
  if not found then
    perform private.fail('CN_CATEGORY_NOT_FOUND');
  elsif cat.id <> prod.category_id and cat.status <> 'active' then
    perform private.fail('CN_CATEGORY_ARCHIVED');
  end if;
  det := private.product_details(cat.kind, p_details);
  if prod.status = 'published' and v_description is null then
    perform private.fail('CN_PRODUCT_FIELDS'); -- a published product keeps a description
  end if;
  if prod.status = 'published' and cat.kind = 'font' then
    perform private.fail('CN_CATEGORY_NOT_SELLABLE');
  end if;
  if prod.category_id <> cat.id then changed := array_append(changed, 'category'); end if;
  if prod.title <> v_title then changed := array_append(changed, 'title'); end if;
  if prod.description is distinct from v_description then changed := array_append(changed, 'description'); end if;
  if prod.sort_order <> p_sort_order then changed := array_append(changed, 'sort_order'); end if;
  if (prod.duration_months, prod.dated, prod.year_from, prod.month_from, prod.year_to, prod.month_to, prod.colour, prod.issue_year, prod.issue_month)
     is distinct from (det.duration_months, det.dated, det.year_from, det.month_from, det.year_to, det.month_to, det.colour, det.issue_year, det.issue_month) then
    changed := array_append(changed, 'details');
  end if;
  if changed = '{}'::text[] then
    return;
  end if;
  update public.products set category_id = cat.id, title = v_title, description = v_description, sort_order = p_sort_order,
      duration_months = det.duration_months, dated = det.dated, year_from = det.year_from, month_from = det.month_from,
      year_to = det.year_to, month_to = det.month_to, colour = det.colour, issue_year = det.issue_year, issue_month = det.issue_month
    where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_updated', jsonb_build_object('slug', prod.slug, 'fields', to_jsonb(changed)));
end $$;

-- ---------------------------------------------------------------------------
-- 6b. Studio: categories
-- ---------------------------------------------------------------------------

create or replace function public.studio_categories()
returns table (id uuid, code text, name text, kind text, status text, sort_order integer, next_number bigint,
  product_count bigint, created_at timestamptz, archived_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select c.id, c.code, c.name, c.kind, c.status, c.sort_order, c.next_number,
      (select count(*) from public.products p where p.category_id = c.id), c.created_at, c.archived_at
    from public.product_categories c order by c.status, c.sort_order, c.code;
end $$;

-- Create (p_id null) or edit. Code and kind can change only while the category is unused (trigger).
create or replace function public.studio_category_save(p_id uuid, p_code text, p_name text, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_name text := private.clean_text(p_name);
  cat public.product_categories;
  changed text[] := '{}';
  created uuid;
begin
  if v_code !~ '^[a-z][a-z0-9]{1,19}$' or v_name is null or length(v_name) > 40 or p_kind not in ('workbook', 'diary', 'font') then
    perform private.fail('CN_CATEGORY_INVALID');
  end if;
  if p_id is null then
    insert into public.product_categories (code, name, kind, sort_order)
      values (v_code, v_name, p_kind, coalesce((select max(sort_order) + 1 from public.product_categories), 1))
      on conflict (code) do nothing returning id into created;
    if created is null then
      perform private.fail('CN_CATEGORY_TAKEN');
    end if;
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'product_category_created', jsonb_build_object('category', created, 'code', v_code, 'kind', p_kind));
    return created;
  end if;
  select * into cat from public.product_categories where id = p_id for update;
  if not found then
    perform private.fail('CN_CATEGORY_NOT_FOUND');
  end if;
  if v_code <> cat.code and exists (select 1 from public.product_categories where code = v_code) then
    perform private.fail('CN_CATEGORY_TAKEN');
  end if;
  if cat.code <> v_code then changed := array_append(changed, 'code'); end if;
  if cat.name <> v_name then changed := array_append(changed, 'name'); end if;
  if cat.kind <> p_kind then changed := array_append(changed, 'kind'); end if;
  if changed <> '{}'::text[] then
    update public.product_categories set code = v_code, name = v_name, kind = p_kind where id = p_id;
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'product_category_updated', jsonb_build_object('category', p_id, 'fields', to_jsonb(changed)));
  end if;
  return p_id;
end $$;

-- Archive (no new products; existing products and their URLs stay) or reactivate.
create or replace function public.studio_category_set_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  cat public.product_categories;
begin
  if p_status not in ('active', 'archived') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  select * into cat from public.product_categories where id = p_id for update;
  if not found then
    perform private.fail('CN_CATEGORY_NOT_FOUND');
  end if;
  if cat.status = p_status then
    return;
  end if;
  update public.product_categories set status = p_status, archived_at = case when p_status = 'archived' then now() end where id = p_id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_category_status', jsonb_build_object('category', p_id, 'from', cat.status, 'to', p_status));
end $$;

-- Only a category that never had a product or an allocated number; otherwise archive it.
create or replace function public.studio_category_delete(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  cat public.product_categories;
begin
  select * into cat from public.product_categories where id = p_id for update;
  if not found then
    perform private.fail('CN_CATEGORY_NOT_FOUND');
  end if;
  delete from public.product_categories where id = p_id; -- the guard refuses used or starting categories
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_category_deleted', jsonb_build_object('category', p_id, 'code', cat.code));
end $$;

-- The cover object must sit under this product's own folder in product-covers (uploaded with a
-- server-issued signed upload URL), or be a site asset.
create or replace function public.studio_set_product_cover(p_slug text, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod public.products;
begin
  select * into prod from public.products where products.slug = p_slug for update;
  if not found then
    perform private.fail('CN_PRODUCT_NOT_FOUND');
  end if;
  if p_path is null or not (p_path like 'products/' || prod.id::text || '/%' or p_path like '/covers/%')
     or p_path !~ '^(products/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}|/covers/[A-Za-z0-9._-]{1,100})$' then
    perform private.fail('CN_COVER_INVALID');
  end if;
  update public.products set cover_path = p_path where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_cover', jsonb_build_object('slug', prod.slug, 'path', p_path));
end $$;

-- Registers an uploaded private PDF as the product's new current file version. Bytes and SHA-256 are
-- what the operator's browser computed before uploading; publishing and ordering still require the
-- server-side verification (verifyAsset streams the stored object and must match both).
create or replace function public.studio_register_asset(p_slug text, p_path text, p_bytes bigint, p_sha256 text, p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod public.products;
  label text := coalesce(private.clean_text(p_label), to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'));
  created uuid;
begin
  select * into prod from public.products where products.slug = p_slug for update;
  if not found then
    perform private.fail('CN_PRODUCT_NOT_FOUND');
  end if;
  if p_path is null or p_path !~ ('^products/' || prod.id::text || '/[A-Za-z0-9._-]{1,100}\.pdf$')
     or p_bytes is null or p_bytes not between 1 and 5368709120 or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' or length(label) > 80 then
    perform private.fail('CN_ASSET_INVALID');
  end if;
  select id into created from public.asset_versions where object_path = p_path;
  if found then
    perform private.fail('CN_ASSET_INVALID'); -- one version per stored object
  end if;
  insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    values (prod.id, p_path, p_bytes, p_sha256, label) returning id into created;
  update public.products set current_asset_version_id = created where id = prod.id;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'product_asset', jsonb_build_object('slug', prod.slug, 'asset', created, 'bytes', p_bytes));
  return created;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public;
revoke execute on function public.catalog_sale(), public.checkout_payment_accounts(),
  public.place_order(text, text, uuid, text, integer), public.report_transfer(uuid), public.confirm_payment(uuid, text, integer),
  public.studio_set_product_price(text, integer), public.studio_payment_accounts(),
  public.studio_payment_account_save(uuid, text, text, text), public.studio_payment_account_set_status(uuid, text),
  public.studio_payment_account_move(uuid, integer), public.studio_payment_account_delete(uuid),
  public.studio_create_product(uuid, text, text, text, integer, integer, jsonb),
  public.studio_update_product(text, text, text, text, integer, jsonb),
  public.studio_categories(), public.studio_category_save(uuid, text, text, text), public.studio_category_set_status(uuid, text),
  public.studio_category_delete(uuid),
  public.studio_set_product_cover(text, text), public.studio_register_asset(text, text, bigint, text, text)
  from public, anon, authenticated, service_role;
-- Storefront: availability and bank names only.
grant execute on function public.catalog_sale(), public.checkout_payment_accounts() to anon, authenticated;
-- Customers (each re-checks the Google session) and operators (each re-checks full Studio auth).
grant execute on function public.place_order(text, text, uuid, text, integer), public.report_transfer(uuid),
  public.confirm_payment(uuid, text, integer), public.studio_set_product_price(text, integer), public.studio_payment_accounts(),
  public.studio_payment_account_save(uuid, text, text, text), public.studio_payment_account_set_status(uuid, text),
  public.studio_payment_account_move(uuid, integer), public.studio_payment_account_delete(uuid),
  public.studio_create_product(uuid, text, text, text, integer, integer, jsonb),
  public.studio_update_product(text, text, text, text, integer, jsonb),
  public.studio_categories(), public.studio_category_save(uuid, text, text, text), public.studio_category_set_status(uuid, text),
  public.studio_category_delete(uuid),
  public.studio_set_product_cover(text, text), public.studio_register_asset(text, text, bigint, text, text)
  to authenticated;
