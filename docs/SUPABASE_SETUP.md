# Supabase, Google OAuth and Vercel setup
Updated 2026-12-11 (Asia/Seoul). These steps require owner accounts and were **not performed** by the implementing agent. The owner reported the Supabase project as created on 2026-12-11; nothing has been applied remotely by the agent. Nothing here has been verified against a live Supabase project, Google Cloud project or Vercel deployment. Never commit real keys, client secrets, customer data or paid PDFs.

## What the code expects

| Variable | Where | Purpose |
|---|---|---|
| `SUPABASE_URL` | Vercel (all envs), `.env.local` | Project URL `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Vercel (all envs), `.env.local` | Publishable key (`sb_publishable_…`) or legacy anon key. Used with the visitor's session under RLS |
| `SUPABASE_SECRET_KEY` | Vercel Production (sensitive) | Secret key (`sb_secret_…`) or legacy service_role. Server-only; used only to read paid PDFs after `begin_download` authorizes an attempt |
| `COCONENNE_SITE_URL` | Vercel Production, `.env.local` | Exact public origin. The OAuth `redirectTo` is always exactly `<origin>/auth/callback`. Required: without it login reports “not configured” (no preview-URL fallback) |
| `TELEGRAM_BOT_TOKEN` | Vercel Production (Sensitive) | Bot token for operator notifications (DEC-058). Server-only. Sending also needs `VERCEL_ENV=production`, `TELEGRAM_CHAT_ID`, an https `COCONENNE_SITE_URL` and `SUPABASE_SECRET_KEY` |
| `TELEGRAM_CHAT_ID` | Vercel Production (Sensitive) | Numeric id of the operator's private chat with the bot (`scripts/telegram-setup.py`) |
| `COCONENNE_DEMO` | local only | `1` enables `/demo/*` on loopback hosts. Ignored on Vercel. Do not set in Vercel |

All are server-side; there are no `NEXT_PUBLIC_*` variables. See [.env.example](../.env.example). Missing Supabase settings make login show "not configured" and protected routes redirect to `/login`. The demo is never used as a fallback.

## 1. Supabase project
1. Create a project in the owner's Supabase organization. Choosing a region near Korean customers, for example Seoul, is a recommendation, not a recorded decision.
2. In **SQL Editor**, run each file whole, once, in this order (or `supabase link` + `supabase db push` with the CLI, which is not installed here):
   1. [`supabase/migrations/20261211000000_foundation.sql`](../supabase/migrations/20261211000000_foundation.sql)
   2. [`supabase/migrations/20261212000000_sessions_consent_delivery.sql`](../supabase/migrations/20261212000000_sessions_consent_delivery.sql)
   3. [`supabase/migrations/20261213000000_studio_mfa_audit.sql`](../supabase/migrations/20261213000000_studio_mfa_audit.sql). **New in session 15; applied to the live project by the owner on 2026-12-11 (owner-observed: state check `true, 3, 3, 3, true, 0`; `verify.sql` permission values matched, per the owner's screenshots; not observed by the agent).** It adds studio MFA, the enrolment window, the attempt throttle and the append-only audit (DEC-043). Apply it before deploying the `/studio` code: the new app calls `studio_access`, which the live database doesn't have yet. Once it is applied, the live project refuses operator access to every session that hasn't verified through the new step. That is intended, and nobody holds a grant today.
   4. [`supabase/migrations/20261214000000_studio_factor_labels.sql`](../supabase/migrations/20261214000000_studio_factor_labels.sql). **New in session 16.** It adds authenticator labels (DEC-045), applied by the owner on 2026-12-11 (owner-observed). See §1.2.
   5. [`supabase/migrations/20261215000000_studio_metrics.sql`](../supabase/migrations/20261215000000_studio_metrics.sql). **New in session 18 (queue extended in session 19), not applied.** Read-only dashboard aggregates (DEC-047). See §1.3.
   6. [`supabase/migrations/20261216000000_studio_factor_replacement.sql`](../supabase/migrations/20261216000000_studio_factor_replacement.sql). **New in session 19, not applied.** Authenticator replacement (DEC-048). See §1.4.
   7. [`supabase/migrations/20261217000000_bank_transfer_checkout.sql`](../supabase/migrations/20261217000000_bank_transfer_checkout.sql). **New in session 23, not applied.** Prices, readiness, payment accounts, order payment snapshots, product registration (DEC-052). See §1.5.
   8. [`supabase/verify.sql`](../supabase/verify.sql) (read-only). **After migration 7 it returns 40 values: the 26 below, unchanged, plus the 14 listed in §1.5.** Expected one row: `tables 12`, `tables_without_rls 0`, `bucket_public false`, `functions 14`, `anon_reads_orders false`, `authenticated_writes_orders false`, `service_role_inserts_verifications true`, `definer_reads_auth_sessions true`, `studio_tables 3`, `definer_reads_mfa_factors true`, `authenticated_registers_mfa false`, `service_role_registers_mfa true`, `anon_reads_studio_state false`, `authenticated_records_attempts false`, `anon_records_attempts false`, `service_role_records_attempts true`, `api_privileges_on_studio_tables 0`, `authenticated_renames_factors true`, `anon_renames_factors false`, `authenticated_reads_metrics true`, `anon_reads_metrics false`, `metrics_security_invoker true`, `authenticated_begins_replacement false`, `service_role_begins_replacement true`, `authenticated_revokes_replaced true`, `anon_revokes_replaced false` (26 values, after migrations 5 and 6: `functions` **19**, `studio_tables` **4**). Before migration 6 the query fails on the functions it names; between 5 and 6 use `supabase/checks/studio_metrics_state.sql`. The 19 values the owner confirmed after migration 4 were the set without the last seven. (Before the third migration, the query fails: it names functions that don't exist yet. Use the rollout steps in §1.1.)
   If a file fails, stop and keep the error text; a multi-statement run normally executes as one implicit transaction, but confirm with `verify.sql` before re-running anything.
### 1.1 Rollout of migration 3 (studio MFA) on the live project
**Status:** steps 1–4 were run by the owner on 2026-12-11. The owner reported the state check result as `true, 3, 3, 3, true, 0` and said the `verify.sql` permission values matched the expected ones (screenshots). These are owner-observed, not observed by the agent. Steps 5–6 are the session 15 deployment (see HANDOFF). Nobody holds an admin grant.

**Compatibility with what is deployed (`d8e415b`)**
- **Unchanged functions:** migration 3 changes no function used by the public login, library, ordering or download flows. `place_order`, `request_refund`, `issue_download`, `begin_download`, `finish_download`, `session_is_active` and the customer policies keep their signatures and logic.
- **The one changed function:** `public.is_admin()` gets stricter. It is evaluated once per query in policies (`(select public.is_admin())`). For anonymous and ordinary signed-in callers it returns false before reading any table, exactly as before, because they have no grant.
- **Deployed `/admin`:** after the migration it returns 403 for everyone. Today it already does, since there are no grants.
- **Tests:** in PGlite, all customer, order, download and catalog tests run on all three migrations. `tests/postgres/studio-throttle.mjs` ran the throttle on PostgreSQL 17.12. Neither was run against the live project.

**Order**
1. **Pre-check (read-only, SQL Editor):** run `supabase/checks/studio_mfa_state.sql`. Expect `enroll_column false`, `studio_tables 0`, `studio_functions 0`, `studio_triggers 0`, `is_admin_plpgsql false`, `admin_grants_rows 0`. If anything else appears, stop.
2. **Apply:** run `supabase/migrations/20261213000000_studio_mfa_audit.sql` whole, once. PostgreSQL runs a multi-statement script sent as one query as a single transaction, so a failure should leave nothing behind. Step 3 confirms that rather than assuming it.
3. **State check:** run `supabase/checks/studio_mfa_state.sql` again. Expect `true, 3, 3, 3, true, 0`.
4. **Verify:** run `supabase/verify.sql`. With migration 3 only, the query fails on `studio_factor_rename`, which arrives in migration 4. The 17 values checked on 2026-12-11 were the ones before migration 4; after §1.2, expect the 19 values in §1 item 5.
5. **Deploy:** only then deploy the `/studio` code, which needs `SUPABASE_SECRET_KEY` in Vercel Production (already listed there; check it's present without displaying it).
6. **Live checks:** run the §9 checks. Public pages, `/login`, `/library` and a free download should behave exactly as before. `/admin` should return 404, and `/studio` should go to login, or 403 for signed-in users.

**If something fails (never weaken security to recover)**
- **Step 2 reports an error and step 3 shows the "not applied" values:** nothing changed. Keep the error text, fix the cause in a reviewed change, and re-run from step 1. Never remove revokes or grant checks to get past an error.
- **Step 3 shows anything in between (partial state):** don't re-run the file, and don't put back the old `is_admin()`. The old version doesn't require a second factor. A partial state is safe for customers, because the new `is_admin()` returns false for everyone without a registered aal2 session. Keep the output and prepare a forward fix.
- **Step 4 differs:**
  - `*_records_attempts`, `*_registers_mfa` or `api_privileges_on_studio_tables` wrong: re-run only the revoke/grant statements from section 8 of the migration, then step 4 again.
  - `definer_reads_mfa_factors` fails or the query errors on `auth.mfa_factors`: the definer can't read Supabase's MFA table. Studio access then stays refused, which is safe. Stop and investigate; don't grant broader access.
- **The app deployment fails or misbehaves after step 4:** roll back to the previous production deployment in Vercel (`d8e415b`, the current one). The old app works with the new database: public flows are unchanged and its `/admin` returns 403. The database stays forward; there is no SQL rollback.
- **The app is deployed before the migration by mistake:** public pages, login, library and downloads keep working. `/studio` returns a server error until steps 1–4 are done. Apply the migration rather than rolling back the code.

### 1.2 Rollout of migration 4 (authenticator labels)
**Status:** applied by the owner on 2026-12-11. The owner reported all 19 `verify.sql` values as matching, including `functions 13`, `studio_tables 3`, `api_privileges_on_studio_tables 0`, `authenticated_renames_factors true` and `anon_renames_factors false`. These are owner-observed, not observed by the agent. Step 5 is the session 16 deployment. Migration 4 changes no access rule.
- **What it changes:**
  - adds a `label` column to `private.studio_factors`;
  - replaces `public.studio_access()`, adding a `factors` list with ids and labels and keeping every earlier field and check;
  - adds `public.studio_factor_rename(factor, label)` for fully authenticated operators.
- **What it doesn't touch:** factors, secrets, sessions and grants.
- **Order matters:** apply it **before** deploying the session 16 code. The new `/studio/mfa` reads factor labels from `studio_access`. Against migration 3 alone, the new page shows no approved factors, so it would show "등록 기간도 열려 있지 않습니다" and not the code prompt. That refuses access rather than granting it, but it would block you until the migration is applied. The deployed code ignores the new field, so applying the migration first is safe.

1. **Pre-check:** run `supabase/checks/studio_mfa_state.sql`. Expect `true, 3, 3, 3, true, false, 1`, where `label_column false` means not yet applied and `1` is your grant.
2. **Apply:** run `supabase/migrations/20261214000000_studio_factor_labels.sql` whole, once.
3. **State check:** expect `label_column true`; the rest is unchanged.
4. **Verify:** run `supabase/verify.sql` and expect the 19 values in §1 item 5.
5. **Deploy, then rename:** deploy the code. Sign in to `/studio` and rename each authenticator in the 인증 앱 section. Each form is bound to that factor's id; the card shows the factor's current name, enrolment time and id prefix.

**If it fails:**
- **Step 2 errors and step 3 still shows `label_column false`:** nothing changed. Keep the error text and re-run after a reviewed fix.
- **`label_column true` but `verify.sql` differs:** re-run only the last three revoke/grant lines of migration 4.
- **Never revert `studio_access()` to an earlier body to recover.** The new body keeps every check, so there is nothing to undo for safety.

### 1.3 Rollout of migration 5 (dashboard aggregates)
**Applied by the owner on 2026-12-11 (owner-observed; see §1.4 for the combined verify.sql result).** It adds one read-only function and changes no table, policy, grant or existing function.
- **Order:** apply it before or after deploying the session 18 code. Without it, the dashboard shows "불러오지 못했습니다: 대시보드 집계" with code `PGRST202` in place of the numbers, while order confirmation, product actions, the download list and the audit log keep working (tested). Applying it first avoids that window.
1. **Pre-check (read-only):** run `supabase/checks/studio_metrics_state.sql` → `applied false` (the other three empty).
2. **Apply:** run `supabase/migrations/20261215000000_studio_metrics.sql` whole, once.
3. **Check:** the same file → `applied true`, `authenticated_reads_metrics true`, `anon_reads_metrics false`, `metrics_security_invoker true`.
4. **Do not run `verify.sql` yet:** it names migration 6's functions and fails with `function public.studio_replacement_begin(...) does not exist` until migration 6 is applied (tested). Run it after §1.4.
5. **Deploy**, then open `/studio` after the second-factor step. Today's production data should show zeros and empty states (no orders yet), 12 products with "가격 미정".

**If it fails:**
- The pre-check still says `false`: nothing changed; keep the error text.
- `verify.sql` shows `anon_reads_metrics true` or `metrics_security_invoker false`: re-run only the last two lines of the migration (revoke/grant), or report it; do not widen any grant.
- Nothing needs rolling back for safety: the function only reads, under row-level security, for operators. To remove it: `drop function public.studio_metrics(date, date, text);` (the dashboard then shows the error panel again).

3. Project settings compatibility (tested in PGlite with the same configuration, `tests/database.test.ts`):
   - **Automatic table grants disabled**: supported. The migrations grant exactly what is needed: `SELECT` for `anon` on `products` and `consent_documents`; `SELECT` for `authenticated` on the readable tables; `SELECT, INSERT` for `service_role` on `asset_verifications`; `EXECUTE` on the RPC functions. No INSERT/UPDATE/DELETE goes to `anon`/`authenticated`.
   - **Automatic RLS enabled**: supported. The migrations enable RLS on every table themselves; the automatic setting is redundant, not conflicting.
   - Functions read `auth.sessions` as their owner (`postgres`); `verify.sql` checks that read works. Do not add storage policies for `paid-workbooks`.
4. **Project Settings → API Keys**: copy the publishable key and the secret key into Vercel and `.env.local`.
5. Recommended: **Authentication → JWT Keys / Signing Keys**: use asymmetric (ES256) signing keys so `getClaims()` verifies tokens locally. Optionally shorten the access-token lifetime (Supabase advises not below 5 minutes). See “Logged-out tokens” below for what remains possible until expiry.
6. **Storage → Settings**: the global upload limit on the Free plan cannot exceed 50 MB. The paid monthly issues are 4,574,595–22,296,508 bytes. The free workbook distribution copy is 20,082,209 bytes (the 57 MB original is not distributed; DEC-037). All fit the Free plan limit. Leave `paid-workbooks` without its own lower limit.

### 1.4 Rollout of migration 6 (authenticator replacement)
**Applied by the owner on 2026-12-11 after migration 5; all 26 `verify.sql` values matched exactly (owner-observed, not seen by Claude).** It adds `private.studio_replacements` and five functions, and replaces `public.studio_access` and `public.studio_mfa_register` (every earlier check kept; adds: a revoked approval is never restored, and a replacement may approve one new factor in its own session). No existing row changes.
- **Order:** after migration 5 (file order), ideally before deploying the session 19 code. If the code goes first, everything else keeps working: `studio_access` simply has no replacement fields, so no replacement panel or leftover list appears; pressing 확인하고 교체 시작 verifies the kept app, then `studio_replacement_begin` is missing, the session is re-registered with the kept factor and the page shows an error. Nothing is revoked or removed in that case.
1. **Pre-check (read-only):** `select to_regclass('private.studio_replacements') is not null as applied;` → `false`.
2. **Apply:** run `supabase/migrations/20261216000000_studio_factor_replacement.sql` whole, once.
3. **Check:** the pre-check returns `true`, and `select count(*) from private.studio_replacements;` → `0`.
4. **Verify:** `supabase/verify.sql` → the 26 values in §1 item 8, and `supabase/checks/studio_metrics_state.sql` still `true, true, false, true`.
5. **Deploy**, then (operator) open 설정 → 보안: both authenticators show **이 인증 앱 교체**; nothing else changes until one is used.

**If it fails:**
- Pre-check still `false`: nothing changed; keep the error text and report it.
- `authenticated_begins_replacement true` or `anon_revokes_replaced true`: re-run only the migration's final `revoke`/`grant` block. Never grant `studio_replacement_begin` to `authenticated`: it must stay secret-key only.
- Partial state (table exists but a function is missing): do not restore the older `studio_access`/`studio_mfa_register` by hand and do not drop the table; studio access rules are unchanged by a partial state. Keep the output and prepare a forward fix.
- No rollback is needed for safety. A replacement that is stuck after its old factor was revoked (stage `revoked`) does not expire; the operator finishes it with **제거 다시 시도** or cancels it, and the revoked factor stays unapproved either way (ADMIN “Replacing an authenticator”).

### 1.5 Rollout of migration 7 (bank-transfer checkout, DEC-052)
Not applied. It adds `products.description`, `cover_path` and `sort_order`; a public `product-covers` bucket (JPEG/PNG/WebP, 2 MiB); `private.payment_accounts` (no API privileges); `public.order_payments` (immutable per-order payment snapshot, readable by its owner and operators only); `orders.transfer_reported_at`; one readiness definition (`private.product_blockers`) used by `public.catalog_sale()`, ordering and publishing; the Studio functions for prices, accounts and product registration; and (DEC-053) `public.product_categories` with the three starting categories, `products.category_id` (existing rows are backfilled to `handwriting`) and the optional diary columns (DEC-054: duration, dated, start year/month, end year/month, colour) and workbook issue columns (`issue_month`, optional `issue_year`), backfilling `issue_month` from the slug of the 12 `bimoji-monthly-NN` issues with **no year**; `private.product_requests` (idempotent creation), automatic immutable `/products/<code>-<NNNNNN>` slugs and the category functions. Studio sends product details as one `jsonb` argument validated by `private.product_details` (allowed keys and JSON types by category kind, month pairs, ordered ranges, duration consistent with the range); file-name analysis in Studio only suggests values and is never trusted by the server. It **replaces** `place_order(text, text)` with `place_order(slug, consent, account, depositor, expected_price)` and `confirm_payment(uuid, text)` with `confirm_payment(order, evidence, amount)`.

**No real data goes into SQL.** The owner's bank accounts are entered later by hand in Studio → 설정 → 입금 계좌; they never appear in this repository, its SQL or its tests.

- **Order: apply migration 7, then deploy the session 23 code soon after.** While the old code (a7e8ad0) runs on the new database, its ordering calls the removed signatures and fails; no product is published and no price is set on production, so no customer can reach ordering in that window. The new code on the old database fails closed: `catalog_sale` is missing, so every issue reads “판매 정보 확인 중” and ordering is refused.
1. **Pre-check (read-only):** run `supabase/checks/checkout_state.sql` → `false, 0, 0, 2, false` (accounts_table, checkout_tables, checkout_functions, old_signatures, transfer_column).
2. **Apply:** run `supabase/migrations/20261217000000_bank_transfer_checkout.sql` whole, once.
3. **Check:** `checkout_state.sql` again → `true, 4, 23, 0, true`.
4. **Verify:** `supabase/verify.sql` → 49 values: the 26 in §1 item 8, unchanged (`tables 12`, `functions 19`, `studio_tables 4`), plus `checkout_tables 4`, `api_privileges_on_payment_accounts 0`, `anon_reads_order_payments false`, `old_checkout_signatures 0`, `anon_reads_catalog_sale true`, `anon_places_orders false`, `authenticated_places_orders true`, `authenticated_lists_accounts true`, `anon_lists_accounts false`, `service_role_lists_accounts false`, `authenticated_confirms_payment true`, `authenticated_creates_products true`, `anon_creates_products false`, `covers_bucket_public true`, `starting_categories 3`, `products_without_category 0`, `anon_reads_categories true`, `anon_writes_categories false`, `api_privileges_on_product_requests 0`, `authenticated_saves_categories true`, `anon_saves_categories false`, `authenticated_updates_products true`, `issues_without_month 0` (all 12 issues have their month and no year).
5. **Deploy**, then check signed out that every issue still shows “판매 준비 중” and the footer reads “월간 교재 12권 판매 준비 중”.
6. **Optional, owner-approved data only:** `supabase/drafts/monthly_products_pricing.sql` sets the 12 Korean titles, ₩1,500, descriptions, covers, order and issue month (no year) on the existing drafts. It does **not** publish anything and does not touch files or notices. Its last query lists what still blocks each product (expected: `{not_published,no_file,…}` plus the notices until §6 is done).

**If it fails:**
- `checkout_state.sql` still shows the pre-check values: nothing changed; keep the error text and report it.
- `api_privileges_on_payment_accounts` not 0, or `anon_lists_accounts`/`service_role_lists_accounts`/`anon_places_orders`/`anon_creates_products` `true`: re-run only the migration's final `revoke`/`grant` block. Never grant table access on `private.payment_accounts`; never grant the Studio functions to `anon`.
- `old_checkout_signatures` not 0: an old overload survived; drop exactly `public.place_order(text, text)` / `public.confirm_payment(uuid, text)` and re-run step 4. Do not restore them.
- Partial state (a table exists but functions are missing): do not drop `order_payments` or `payment_accounts` and do not restore older functions; send the output for a forward fix. Ordering stays closed because readiness is unknown.
- `anon_writes_categories true` or `api_privileges_on_product_requests` not 0: re-run only the migration's final `revoke`/`grant` block; categories are written only through the Studio functions.
- `products_without_category` not 0 or `starting_categories` not 3: stop and send the output; do not insert categories or slugs by hand.
- `issues_without_month` not 0: an issue row has an unexpected slug, month or year. Stop and send the output; do not set a year by hand (the issues state none).
- No rollback is needed for safety. Prices and accounts live only in rows the owner creates; deactivating every account closes ordering immediately.

### 1.6 Rollout of migration 8 (operator Telegram notifications, DEC-058)
**Applied in production 2026-12-12 (owner-observed):** the state file returned `true, 6, 3, true, false, true` and all 54 `verify.sql` values matched step 4. The steps below are kept as the record. It lets `notification_outbox.kind` be `transfer_reported`, adds `attempts`, `lease_until`, `last_attempt_at`, `accepted_at`, `last_error`, `updated_at` (with a touch trigger and an index), replaces `public.report_transfer(uuid)` (same signature and grants; now also queues one outbox row the first time), and adds `operator_notification_claim(uuid)` and `operator_notification_finish(uuid, integer, text, text)` (secret key / `service_role` only) and `studio_notification_requeue(uuid)` (authenticated; full Studio authorization in SQL). No data rows are written; existing `library_ready` rows are untouched.

- **Order: either is safe.** New code on the old database: `report_transfer` queues nothing, the claim RPC is missing, delivery logs `claim failed` with a code and returns; the customer's notice is unaffected; the order page shows “알림 상태를 읽지 못했습니다”; the order list still works. Old code on the new database: notices are queued and never sent until the new code is deployed (they then appear as “알림 대기” and can be sent from Studio).
1. **Pre-check (read-only):** `supabase/checks/operator_notifications_state.sql` → `false, 0, 0, false, false, false` (outbox_kind, outbox_columns, notification_functions, service_role_claims, authenticated_claims, report_transfer_queues).
2. **Apply:** run `supabase/migrations/20261218000000_operator_notifications.sql` whole, once.
3. **Check:** the state file again → `true, 6, 3, true, false, true`.
4. **Verify:** `supabase/verify.sql` → the 49 values of §1.5 unchanged plus `authenticated_claims_notifications false`, `service_role_claims_notifications true`, `authenticated_requeues_notifications true`, `anon_requeues_notifications false`, `authenticated_writes_outbox false` (54 values).
5. **Deploy** the session 29 code (owner request only). Vercel Production must already have `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (both Sensitive; owner-reported done 2026-12-12), `SUPABASE_SECRET_KEY` and `COCONENNE_SITE_URL=https://coconenne.net`. Environment variables apply to new deployments only.
6. **After deployment (owner, read-only):** Studio → 주문·입금 → any order's detail shows “텔레그램 알림 사용 중”. Do not create a real order to test sending; the first real notice is the first live send.

**If it fails:**
- State file still shows the pre-check values: nothing changed; keep the error text.
- `authenticated_claims_notifications true` or `service_role_claims_notifications false` or `authenticated_writes_outbox true`: re-run only the migration's final `revoke`/`grant` block. Never grant the claim or finish functions to `authenticated` or `anon`.
- `report_transfer_queues false` with the functions present: the `report_transfer` replacement did not apply; re-run the migration's section 2 only and re-check.
- No rollback is needed for safety: removing `TELEGRAM_BOT_TOKEN` from Vercel (and redeploying) stops all sending; rows then stay queued.

### 1.7 Rollout of migration 9 (seller and customer-support details, DEC-059)
**Applied in production 2026-12-12 (owner-observed, not queried by the agent):** the state file returned `true, 3, true, false, true, false`, `seller_settings_rows.sql` returned `1, 0, 0, 0`, and all 59 `verify.sql` values matched step 4. The steps below are kept as the record; step 6 (entering the details) is the owner's. It adds `private.seller_settings` (exactly one row, every value NULL, no Data API privilege; internal `revision`, `updated_at`, `updated_by`), the validator `private.seller_field_valid` used by the table's check constraints and the save, `public.seller_info()` (the ten display fields only; anon and authenticated), and `public.studio_seller_settings()` / `public.studio_seller_settings_save(jsonb, integer)` (authenticated; full Studio authorization in SQL; stale revision refused; audit `seller_settings_updated` with field names and the new revision, never values). It writes no seller data and does not touch products, prices, payment accounts, consent documents, consent records, orders or notifications.

**No real data goes into SQL.** The owner types the real details into Studio → 설정 → 판매자·고객지원 after deployment; they never appear in this repository, its SQL or its tests.

- **Order: either is safe; recommended migrate, check, then deploy.** New code on the old database: `seller_info` is missing, so pages render without any seller block (no placeholder, no error to customers; the server logs `Seller info query failed: PGRST202`) and the Studio page says it could not load the details (saving impossible). Old code (`ca6b020`) on the new database: nothing calls the new functions; nothing changes for customers.
1. **Pre-check (read-only):** `supabase/checks/seller_settings_state.sql` → `false, 0, false, false, false, false` (settings_table, seller_functions, anon_reads_seller_info, anon_saves_seller, authenticated_saves_seller, api_privileges_on_seller_settings). `supabase/verify.sql` fails at this point (it names the new functions); before migration 9 it is not the check to run.
2. **Apply:** run `supabase/migrations/20261219000000_seller_settings.sql` whole, once.
3. **Check:** the state file again → `true, 3, true, false, true, false`; then `supabase/checks/seller_settings_rows.sql` (after migration 9 only; counts, never values) → `1, 0, 0, 0` (rows, values_set, revision, audit_rows).
4. **Verify:** `supabase/verify.sql` → 59 values: the 54 of §1.6 unchanged plus `anon_reads_seller_info true`, `anon_reads_seller_settings false`, `authenticated_saves_seller true`, `anon_saves_seller false`, `api_privileges_on_seller_settings 0`.
5. **Deploy** the session 30 code (owner request only). No new environment variable.
6. **Enter the details (owner, in Studio):** 설정 → 판매자·고객지원. Fill the eight seller/contact fields (support hours and payment-confirmation timing are optional and stay unset unless written), check the preview, press **공개 정보 저장**. Then, signed out, check the footer of `/` and a book page. `seller_settings_rows.sql` then shows the number of filled fields and `revision`/`audit_rows` 1. The support email can be changed later (for example to a coconenne.net address) the same way, with no deployment.

**If it fails:**
- State file still shows the pre-check values: nothing changed; keep the error text.
- Mixed state values: do not run the whole file again (the table and its row already exist) and do not drop anything; send the output for a forward fix.
- `anon_saves_seller true`, `authenticated_saves_seller false`, `anon_reads_seller_info false` or `api_privileges_on_seller_settings true`/not 0: re-run only the migration's final “Privileges” block. Never grant table privileges on `private.seller_settings`.
- `seller_settings_rows.sql` shows `rows 0`: the first Studio save creates the row; or insert it with `insert into private.seller_settings (id) values (true);` (no values).
- No rollback is needed for safety: an empty row shows only “판매자 정보 준비 중”; clearing a field in Studio removes it from every page.

### 1.8 Rollout of migration 10 (purchase/download notices in Studio, DEC-060)
Applied in production 2026-12-12, owner-reported (checks reported passing). It adds `private.consent_text_valid` and four operator functions over the existing `public.consent_documents` (migration 2): `public.studio_consent_documents()` (every version with its consent-record count), `public.studio_consent_draft_save(text, text, text, text, text)` (create a draft, or replace a draft whose current text hash is given), `public.studio_consent_draft_delete(text, text)` (drafts only) and `public.studio_consent_activate(text, text, text, text)` (separate activation: the reviewed text hash, the version the operator saw active, and an approval note; the previous active version is retired in the same transaction). All are authenticated-only and re-check full Studio authorization in SQL; audit rows carry ids, kinds and hashes, never text or notes. **It inserts, changes and activates no notice** and does not touch consent records, orders, products, prices or accounts. Migrations 1–9 are unchanged.

- **Order: either is safe; recommended migrate, check, then deploy.** New code on the old database: the Studio notices page says it could not load (functions missing); checkout, downloads and the order page work as before, and the order page additionally shows the accepted purchase notice text (a plain read of `consent_documents`, already allowed since migration 2). Old code on the new database: nothing calls the new functions.
1. **Pre-check (read-only):** `supabase/checks/consent_studio_state.sql` → `0, false, false, false, false` (notice_functions, authenticated_activates_notices, anon_activates_notices, anon_saves_notice_drafts, service_role_activates_notices). Also run `supabase/checks/consent_notices_rows.sql` and keep its seven counts (drafts, active and retired per kind, consent records; owner-reported current state: no active notice, so `purchase_active` and `download_active` should be 0). `supabase/verify.sql` fails at this point (it names the new functions).
2. **Apply:** run `supabase/migrations/20261220000000_consent_studio.sql` whole, once.
3. **Check:** the state file again → `4, true, false, false, false`; `consent_notices_rows.sql` → exactly the same seven counts as step 1 (the migration writes no rows).
4. **Verify:** `supabase/verify.sql` → 64 values: the 59 of §1.7 unchanged plus `authenticated_saves_notice_drafts true`, `anon_saves_notice_drafts false`, `authenticated_activates_notices true`, `anon_activates_notices false`, `service_role_activates_notices false`.
5. **Deploy** the session 31 code (owner request only). No new environment variable.
6. **Drafts (owner, in Studio):** 설정 → 구매·다운로드 안내 → 새 초안; paste the reviewed texts (PURCHASE_NOTICE_DRAFT §1–2), save, review the preview. **Activation is a separate, explicit step** and only after legal review and owner approval (PURCHASE_NOTICE_DRAFT §5–6). Activating both notices does not publish products; products stay drafts until published in Studio.

**If it fails:**
- State file still shows the pre-check values: nothing changed; keep the error text.
- Mixed values (for example `notice_functions` 1–3): do not drop anything; re-running the whole file is safe (every statement is `create or replace` or a grant), then check again. Send the output if it still differs.
- `anon_*` or `service_role_activates_notices` true, or `authenticated_activates_notices` false: re-run only the migration's final “Privileges” block.
- `consent_notices_rows.sql` differs from step 1: stop and send both outputs (the migration itself writes no rows; something else changed notices).
- No rollback is needed for safety: without activation nothing changes for customers; a draft can be deleted; an active version can only be replaced by activating another (or retired by SQL, §6).

### 1.9 Rollout of migration 11 (payment deadline and automatic cancellation, DEC-061)
Applied in production 2026-12-12 with the scheduler, owner-reported (scheduler check `true, 1, true, true, 0, 0`; see VALIDATION). It adds `orders.payment_due_at` (not null, set by trigger to `created_at + 24 h`), `cancelled_at`, `cancel_reason` and the check that a cancelled order records how; the operator-only ledger `public.payment_reviews`; `private.expire_unpaid_orders()` (the scheduled job) and its last-run row `private.order_expiry_runs`; and `public.studio_cancel_unpaid`, `studio_late_deposit`, `studio_late_deposit_refunded`, `studio_order_expiry_status` (authenticated, full Studio authorization in SQL). It replaces `place_order`, `report_transfer`, `confirm_payment` and `request_refund` with versions that apply the deadline inline (same signatures and grants; `report_transfer` returns null and `confirm_payment` returns `'expired'` when they cancel). **Existing data:** no status changes; every existing unpaid order gets a deadline 24 hours after the migration runs (its customer was never shown one); existing cancelled orders are marked `cancel_reason = 'customer'`. Migrations 1–10 are unchanged.

- **Order: migrate first, then deploy (required).** New code on the old database: the library and Studio order pages select the new columns and fail to load. Old code on the new database: works; deadlines are enforced but not shown, and a notice after the deadline cancels the order without a clear message (the page then shows it cancelled).
1. **Pre-check (read-only):** `supabase/checks/order_expiry_state.sql` → `false, 0, false, false, false` (deadline_column, expiry_functions, authenticated_records_late_deposits, anon_cancels_unpaid, service_role_runs_expiry). Also run `supabase/checks/order_expiry_rows.sql` and keep its six counts.
2. **Apply:** run `supabase/migrations/20261221000000_payment_deadline.sql` whole, once.
3. **Check:** the state file → `true, 5, true, false, false`; `order_expiry_rows.sql` → the same six counts as step 1 (no status changed); `supabase/checks/order_expiry_backfill.sql` → `0, 0, 0, 0, 0, 0` (every order has a deadline; every unpaid order, with or without a notice, has one within the next 24 hours and not before `created_at + 24 h`; other orders exactly `created_at + 24 h`; existing cancelled orders marked `customer`). Run the backfill check before step 5.
4. **Verify:** `supabase/verify.sql` → 71 values: the 64 of §1.8 plus `orders_have_deadline true`, `authenticated_cancels_unpaid true`, `anon_cancels_unpaid false`, `authenticated_records_late_deposits true`, `anon_reads_payment_reviews false`, `authenticated_runs_expiry false`, `service_role_runs_expiry false`.
5. **Scheduler (owner, SQL Editor, role `postgres`):** run `supabase/schedule/order_expiry_cron.sql` (expected: the last statement returns one row with a job id). It stops without changing anything if migration 11 is missing; enables `pg_cron` if needed with the statements from the Supabase docs (same as Dashboard → Integrations → Cron); removes any other job that runs `expire_unpaid_orders`; and schedules `select private.expire_unpaid_orders()` every minute as `coconenne-expire-unpaid-orders` (same name = replaced in place). Running it again is safe and still leaves exactly one job. The job runs as `postgres` inside the database, with no secret or HTTP call.
6. **Check the scheduler** about two minutes later: `supabase/checks/order_expiry_scheduler.sql` → `true, 1, true, true, 0 or 1, 0` (pg_cron installed, exactly one job running the function, active, the job's role can execute it, minutes since the last run, unpaid orders without a notice more than two minutes past their deadline). Studio → 주문·입금 shows “자동 취소가 동작 중입니다” with the last run. Run history: `cron.job_run_details` (Dashboard → Cron → History).
7. **Deploy** the session 31–32 code (owner request only). No new environment variable.

**If it fails:**
- State file still shows the pre-check values: nothing changed; keep the error text.
- Mixed values: do not re-run the whole file (the `alter table … add column` statements fail the second time); send the output.
- `order_expiry_rows.sql` differs: stop and send both outputs (the migration changes no status). `order_expiry_backfill.sql` not all 0: do not enable the scheduler; send the output.
- Scheduler check shows `expiry_jobs` other than 1 or `job_active false`: re-run `order_expiry_cron.sql` (it removes duplicates); `job_role_can_run false`: send the output (the job's role cannot execute the function; do not grant it to an API role); `minutes_since_last_run` null or growing: check `cron.job_run_details` for the error. Until it runs, deadlines are still enforced whenever an order is touched, but an untouched order stays “awaiting” past its deadline (Studio shows it as overdue).
- To stop automatic cancellation: `select cron.unschedule('coconenne-expire-unpaid-orders');` (inline enforcement remains).

### 1.10 Rollout of migration 12 (diary series and per-duration prices, DEC-069)
**Applied in production 2026-12-12 (owner-reported; the agent ran no production SQL):** `diary_series_state.sql` → `true, 2, true, true, false, true, 0`; `diary_series_rows.sql` after migrations 12–13 → `products 67, published 1, priced 13, orders 0, active_notices 2`. The text below is the runbook as written before applying. It adds `products.series` (null for every existing product; a member needs duration, dated, colour and, if dated, a start year; one product per choice in a series), replaces `catalog_sale()` with the same rows plus a `series` column (same grants: anon, authenticated), and adds `public.studio_set_series` and `public.studio_series_prices` (authenticated only, full Studio authorization in SQL). It writes no product, price, order or notice row. Migrations 1–11 are unchanged.

- **Order: migrate first, then deploy (required).** New code on the old database: the storefront reads `series` from `catalog_sale()`, and the new Studio page and actions call functions that do not exist. Old code on the new database: works (it ignores the extra column; no product has a series yet).
1. **Pre-check (read-only):** `supabase/checks/diary_series_state.sql` → `false, 0, false, false, false, true, 0` (series_column, series_functions, catalog_sale_has_series, authenticated_prices_series, anon_prices_series, anon_reads_catalog_sale, series_members). Also run `supabase/checks/diary_series_rows.sql` and keep its five counts (products, published, priced, orders, active_notices).
2. **Apply:** run `supabase/migrations/20261222000000_diary_series.sql` whole, once.
3. **Check:** the state file → `true, 2, true, true, false, true, 0`; `diary_series_rows.sql` → the same five counts as step 1.
4. **Verify:** the current `supabase/verify.sql` also checks migrations 13 and 14 and fails until both are applied, so run it once at §1.12 step 4 instead (88 values). The migration 12 part is: 76 values, the 71 of §1.9 plus `catalog_sale_has_series true`, `authenticated_sets_series true`, `anon_sets_series false`, `authenticated_prices_series true`, `anon_prices_series false`.
5. **Do not deploy yet:** continue with §1.11 (migration 13) and §1.12 (migration 14), then deploy the session 45–47 code. Step 6 below comes after that deploy.
6. **Studio (owner, signed in):** 상품 → 다이어리 시리즈·가격. (a) Check the blocked list; select the 55 editions (후보 모두 선택 if exactly those), confirm, 시리즈에 넣기. (b) Check the price preview (prefilled 6개월 5,000 / 1년 10,000 / 2년 15,000 / 3년 20,000 / 4년 25,000 / 5년 30,000), confirm, 적용. This changes prices only; products stay draft until published one by one after their file is verified.

**If it fails:**
- State file still shows the pre-check values: nothing changed; keep the error text.
- Mixed values: do not re-run the whole file (`add column` fails the second time); send the output.
- `diary_series_rows.sql` differs or `series_members` is not 0 right after the migration: stop and send both outputs.
- A Studio price change says the preview is stale: reload the page and review again (nothing was changed).

### 1.11 Rollout of migration 13 (registration batches and selective publication, DEC-070)
**Applied in production 2026-12-12 (owner-reported; the agent ran no production SQL):** `import_batches_state.sql` → `true, 6, true, false, 0`. The text below is the runbook as written before applying.

Apply **after** §1.10 (migration 12). It adds `public.import_batches` and `public.import_batch_items` (RLS on; operators may read; no API role may write directly), `studio_import_open`, `studio_import_note`, `studio_import_close`, `studio_import_state`, `studio_set_products_status` (status of selected products from the product list, DEC-072) and `studio_publish_products` (the batch page's publish call, now the same function with `'published'`), all authenticated only and each requiring full Studio authorization in SQL, plus the private rule `private.publish_blocker` (no API role). It changes no product, price, file, order, consent or notice row. Migrations 1–12 are unchanged.

- **Order: migration 12, then migration 13, then deploy (required).** New code on a database without migration 13: the bulk page's batch list is empty, but saving a batch fails at `studio_import_open` and the batch page cannot load. Old code on the new database: works (it never calls the new functions).
1. **Pre-check (read-only):** `supabase/checks/import_batches_state.sql` → `false, 0, false, false, 0` (batch_tables, batch_functions, authenticated_publishes_selected, anon_publishes_selected, batches). Run `supabase/checks/diary_series_rows.sql` and keep its five counts.
2. **Apply:** run `supabase/migrations/20261223000000_import_batches.sql` whole, once.
3. **Check:** the state file → `true, 6, true, false, 0`; `diary_series_rows.sql` → the same five counts as step 1.
4. **Continue with §1.12 (migration 14)** before running `supabase/verify.sql` (it expects all fourteen migrations). Do not deploy between §1.11 and §1.12.

**If it fails:**
- State file still shows the pre-check values: nothing changed; keep the error text.
- Mixed values: do not re-run the whole file (`create table` fails the second time); send the output.
- `diary_series_rows.sql` differs or `batches` is not 0 right after the migration: stop and send both outputs.

### 1.12 Rollout of migration 14 (workbook languages, DEC-072)
**Applied in production 2026-12-12 (owner-reported; the agent ran no production SQL):** `workbook_languages_state.sql` → `language_columns true, languages 6, authenticated_sets_language true, anon_sets_language false, products_with_language 0, workbooks_without_language 12`; the full `supabase/verify.sql` output matched all 88 expected values. Deploy and step 6 remain. The text below is the runbook as written before applying.

Apply **after** §1.11 (migration 13). It adds `public.product_languages` (public read-only vocabulary: ja 일본어, en 영어, fr 프랑스어, de 독일어, es 스페인어, ko 한국어; a later language is one inserted row), the optional product columns `target_language` (the language a workbook teaches) and `explanation_language` (the language its explanations are written in), a guard that allows them on workbook-kind products only, and `studio_set_product_language` (authenticated only; full Studio authorization in SQL; audit `product_language`). **It writes no product row**: every product starts 미설정. It changes no price, status, file, order, consent or notice row.

- **Order: migration 12 → migration 13 → migration 14 → deploy (required).** The session 45–47 code reads `series`, `target_language` and `explanation_language` in Studio → 상품 and calls the new functions; on a database without them the product list fails to load. Old code on the new database: works (it reads none of the new columns or functions).
1. **Pre-check (read-only):** `supabase/checks/workbook_languages_state.sql` → `false, 0, false, false, 0, 0`.
2. **Apply:** run `supabase/migrations/20261224000000_workbook_languages.sql` whole, once.
3. **Check:** the state file → `true, 6, true, false, 0, N` (N = the number of workbook-kind products, all 미설정).
4. **Verify:** `supabase/verify.sql` → 88 values: the 81 listed up to §1.11 in session 46 plus `authenticated_sets_statuses true`, `anon_sets_statuses false` (migration 13) and `languages 6`, `anon_reads_languages true`, `anon_writes_languages false`, `authenticated_sets_language true`, `anon_sets_language false` (migration 14).
5. **Deploy** the session 45–47 code (owner request only). No new environment variable.
6. **Owner-confirmed languages (signed in, after deploy; not a SQL step):** Studio → 상품 → 분류 “손글씨 교재” → select the 12 monthly workbooks (check each title in the preview) → 교재 언어: 학습 언어 = 일본어 → 확인하기 → 선택한 12개 학습 언어 적용; then 설명 언어 = 한국어 the same way. The preview lists every product with its current and new value; non-workbooks are skipped. The state file then shows `products_with_language 12` and `workbooks_without_language` = N − 12. Do not set languages for any other product until the owner confirms them. **The free Japanese workbook (`/free-workbook`) is not a product row:** it is a fixed page defined in `lib/catalog.ts` (`freeWorkbook`), with no price, status or order path, so it is outside the product-language editor and needs no step here; do not create or publish a product for it. Recording its languages would need a separate decision (it has no product row to hold them).

**If it fails:** state file still at the pre-check values: nothing changed, keep the error text. Mixed values: do not re-run the file (`create table` fails the second time); send the output.

### 1.13 Migration 15 (who downloaded, how often, download activity timeline, DEC-082)
**Applied in production 2026-12-13 (owner-reported; the agent ran no production SQL):** the state file returned `true, true, true, false, false, false, 0`. The text below is the runbook as written before applying.

`supabase/migrations/20261225000000_studio_download_customers.sql`. **Why a migration:** a customer's email exists only in `auth.users`, which no API role can read; search, per-customer totals and the timeline must cover every matching record rather than the loaded page; and a “PDF 저장” click has no record today.

It adds:
- the private filter `private.studio_download_scope` (no API role may execute it);
- three Studio readers, `public.studio_download_attempts`, `public.studio_download_customers` and `public.studio_download_activity`. They are security definer with `search_path = ''`, executable by `authenticated`, and each refuses anyone who is not a fully verified Studio operator (`public.is_admin()`: grant, aal2 and a registered Studio session) before reading anything;
- the table `public.download_save_events` (RLS on, no API role may read or write it, append-only trigger) and `public.record_download_save`, which records one 'PDF 저장' click for the caller's own verified attempt from the same session, once per click id, at most 50 per attempt.

No existing table, row, policy or function changes. Request and receipt events are read from `download_attempts`; nothing is copied or backfilled.

**Compatibility with the deployed code (`57135e9`):** the deployed code calls none of these functions and reads none of the new table, so applying the migration changes nothing customers or Studio see until the new code is deployed. Apply **before** deploying the new code. If the new code ever ran without the migration, Studio would show the old attempt list with a note, and save reports would fail silently without blocking the PDF save.

1. **Pre-check (read-only):** run `supabase/checks/studio_download_customers_state.sql` → `false, false, false, false, false, false, 0`.
2. **Apply:** run the migration file whole, once, in SQL Editor. `create table` fails on a second run. If the pre-check had shown anything but the values above, stop.
3. **Check (read-only):** the same state file → `true, true, true, false, false, false, 0`. The columns are functions, save_table_rls, authenticated_calls, anon_calls, authenticated_calls_helpers, api_reads_table and save_events.
4. **Rollback (if wanted):** `drop function public.record_download_save(uuid, uuid); drop function public.studio_download_activity(date, date, text, text, text, uuid, boolean, integer, integer); drop function public.studio_download_attempts(date, date, text, text, text, uuid, boolean, integer, integer); drop function public.studio_download_customers(date, date, text, text, text, uuid, integer, integer); drop table public.download_save_events; drop function private.download_save_events_append_only(); drop function private.studio_download_scope(date, date, text, text, text, uuid);` (the table drop also removes its trigger).

**If it fails:** if the state file still shows the pre-check values, nothing changed; keep the error text. If it shows mixed values, do not re-run the file; send the output.

### 1.14 Migration 17 (storefront language publication, Studio → 설정 → 언어 관리, DEC-086)
**Applied in production 2026-12-16 (owner-run; the agent ran no production SQL).**
- **State check:** 8/8 schema and privilege checks pass (`true, 3, true, false, true, false, false, true`).
- **Rows check:** ko published at revision 0; en and ja unpublished at revision 0; every `updated_by` null; 0 language audit events.
- **Migration 16 (refund) remains unapplied.**

The text below is the runbook as written before applying.

`supabase/migrations/20261227000000_storefront_locales.sql`. It adds:
- `private.storefront_locales` (locale, published, revision, updated_at, updated_by). Seeded with Korean ON, English OFF and Japanese OFF. No API role can read or write the table. A check and a trigger keep Korean published and undeletable.
- `public.storefront_locale_publication()`: locale and published only, for `anon` and `authenticated`. The storefront reads it with the publishable key over GET.
- `public.studio_storefront_locales()` and `public.studio_storefront_locale_set(text, boolean, integer)`: for `authenticated` only. Each calls `private.require_admin()` (grant plus registered aal2 MFA), so a signed-in customer is refused in SQL.
  - A change must name the revision it saw; otherwise `CN_LOCALE_STALE` and nothing changes.
  - Every change writes one `audit_events` row, `locale_published` or `locale_unpublished`, with locale, before, after and revision.
  - A language the application adds later needs no migration: its row is created by its first change.

No existing table, row, policy or function changes.

**Independent of migration 16 (refund settlement, `feature/refund-management`, unapplied).** 17 uses only objects from migrations 1–15 (`private.fail`, `private.require_admin`, `public.audit_events`, `auth.users`, `public.profiles`). Verified on a disposable PostgreSQL 17.12 cluster (`tests/postgres/studio-throttle.mjs` step M and an ordering run):
- 15→16→17, 15→17→16 and 15→17 all apply.
- The 17 state check is identical in every order, and so is 16's own state.

**Ordering recommendation:**
- The repository order stays 16 (`20261226…`) then 17 (`20261227…`). Neither file is renumbered.
- Production applies migrations by hand in the SQL Editor, so 17 may be applied before 16 is released; 16 then still applies unchanged.
- If anyone uses `supabase db push` instead, a 17-before-16 history needs `--include-all` for 16. Prefer the SQL Editor as with 1–15.
- Any later localization migration gets a timestamp after both.

**Compatibility with the deployed code (`0daee0f`):** the deployed code calls none of these functions, so applying 17 changes nothing visible. With the i18n release deployed **before** 17, every publication read fails (PGRST202) and the storefront safely serves Korean only, and Studio → 언어 관리 explains that migration 17 is missing. Applying 17 first is therefore not required, but it is the tidier order.

1. **Pre-check (read-only):** `supabase/checks/storefront_locales_state.sql` → `false, 0, false, false, false, false, false, null`.
2. **Apply:** run the migration file whole, once. If the pre-check showed anything else, stop.
3. **Check (read-only):** the same file → `true, 3, true, false, true, false, false, true`. Then `supabase/checks/storefront_locales_rows.sql`: three rows, ko true, en false, ja false, all at revision 0 with no `updated_by`, and no language audit events.
4. **Enable English (first production configuration B), only when the owner decides:** in Studio → 설정 → 언어 관리, switch English on and confirm. Not by SQL: the Studio action records the operator, audits the change and invalidates the storefront cache at once. A change made in SQL reaches `/en` and `/ja` at the next request, but Korean pages can show the old header for up to 60 s.
5. **Rollback:** switch the language off in Studio; that is immediate and audited. To remove the feature entirely: `drop function public.studio_storefront_locale_set(text, boolean, integer); drop function public.studio_storefront_locales(); drop function public.storefront_locale_publication(); drop table private.storefront_locales; drop function private.storefront_locales_guard(); drop function private.storefront_locale_valid(text);`. The storefront then serves Korean only (read failure = Korean only). Audit rows stay.

### 1.14 Migration 16 (refund management and manual settlement, DEC-097) — prepared, NOT applied
`supabase/migrations/20261226000000_refund_settlement.sql`, check `supabase/checks/refund_settlement_state.sql`. Do not re-run migrations 1–15. Migration 17 is already applied; 16 after 17 is tested (REFUND-09).

It adds:
- `orders.status` value `refunded` and `orders.refunded_at` (set only together); the one-open-order-per-product index and the open-order checks in `place_order` and `studio_late_deposit` now exclude `refunded` as well as `cancelled` (a refunded customer may buy again). Function bodies are otherwise those of migration 11.
- `public.refund_requests` (one row per request; at most one active and one completed per order; final rows immutable by trigger), `public.refund_settlements` (immutable; one per request and per order) and `public.refund_notes` (append-only internal notes). RLS on all three; no API role may insert, update or delete; customers read only the customer columns of their own requests with an active session; settlements and notes are operator-only.
- `request_refund(p_order, p_reason, p_note default null)` replacing `request_refund(uuid, text)`: the deployed code's two-argument call still resolves to it. Operator functions `studio_refund_begin_review`, `studio_refund_approve`, `studio_refund_reject`, `studio_refund_complete`, `studio_refund_note` and readers `studio_refunds`, `studio_refund_detail`, `studio_refund_metrics`, all security definer, `search_path = ''`, executable by `authenticated` only, each refusing non-operators (`is_admin()`: grant + aal2 + registered Studio session).
- **Backfill:** one `migrated` request row (state `requested`, no note) for each order currently in `refund_requested`, so those orders can be reviewed. It changes no order, attempt, consent, payment snapshot, confirmation, review, audit or outbox row.

**Order with the code:** apply **before** deploying the session 53 code (the new pages call the new functions; before the migration they degrade: no refund cards, Studio says the refund metrics are unavailable). The deployed code works unchanged after the migration.

1. **Pre-check (read-only):** run the state file → `false, 0, false, false, false, false, false, N, 0, false` (N = orders now in refund_requested). Anything else: stop.
2. **Apply:** run the migration file whole, once, in SQL Editor (it is one transaction in the editor; `create table` fails on a second run).
3. **Check (read-only):** the state file → `true, 3, true, true, false, false, true, N, N, true` with the same N.
4. **Rollback (only while no order is `refunded` and no new request exists):** restore the migration 11 `place_order`, `studio_late_deposit` and two-argument `request_refund` bodies, drop the nine new public functions and the private helpers, drop the three tables, recreate `orders_one_open_per_product` with `where status <> 'cancelled'`, drop `orders_refund_recorded` and `refunded_at`, and restore `orders_status_check` without `refunded`. The exact script is kept with the owner's release notes, outside this repository. It was rehearsed on PostgreSQL 17 (apply, roll back, apply again) and stops by itself when a new request, note, settlement or refunded order exists.

**If it fails:** if the state file still shows the pre-check values, nothing changed; keep the error text. If it shows mixed values, do not re-run the file; send the output.

### 1.15 Migrations 18–21 (seller profile, account closure, refund deadlines, retention; DEC-101 to DEC-104) — prepared, NOT applied
Files, in this order, after migration 16: `20261228000000_seller_profile.sql`, `20261229000000_account_closure.sql`, `20261230000000_refund_deadlines.sql`, `20261231000000_retention_readiness.sql`. Check: `supabase/checks/compliance_state.sql` (read-only).

They change no order, payment, consent, download or refund row. Both switches start off, and no Cron job is added.

1. **Backup** of the database, then migration 16 with its own check (§1.14).
2. **Pre-check:** `compliance_state.sql` → `false, false, false, false, false, false, false, null, null, null`.
3. **Apply** 18, 19, 20, 21, each whole and once. Each is one transaction: a failure leaves nothing, and a second run is refused.
4. **Check:** `compliance_state.sql` → `true, true, true, true, true, false, false, false, false, 0`.
5. **Deploy the code after the migrations.** The code deployed before them keeps working: the seller form's ten fields and the refund calls are unchanged.
6. **Turn on account closure (separate owner approval).** Try it first with a second Google account that has no purchase. Set `COCONENNE_ACCOUNT_CLOSURE=enabled` in Vercel **Production only** and redeploy, then:
   ```sql
   update private.feature_switches set enabled = true, changed_at = now() where name = 'account_closure';
   ```
   Off again: the same statement with `false`. It takes effect at once, without a deployment.
7. **Destruction of expired records stays off.** Procedure: OPERATIONS, “Retention”.

**Rollback:** the script (kept with the owner's release notes) returns the schema to the state before 18 and was rehearsed on PostgreSQL 17: apply, roll back (schema dump identical), apply again. It stops by itself once an account has been closed, a closure or message refund exists, a hold is open, or records were destroyed. After that, turn the switch off and fix forward.

**Sign-in records at the provider:** a soft delete clears the email, name and Google id of the Auth user. Supabase's own Auth audit entries and logs may still hold the address. Check their retention in the dashboard before publishing the privacy policy.

### 1.16 Migrations 22 and 23 (policies in Studio, card payments; DEC-105, DEC-106) — prepared, NOT applied
22 needs 18. 23 needs 16, 19 and 22. The final schema is the same whichever permitted order is used. Each file runs whole, once, in one transaction; a failure leaves nothing and a second run is refused (rehearsed on PostgreSQL 17 with synthetic rows).

| Release | Migrations, in order | What changes for customers | Switches |
|---|---|---|---|
| A · policies and seller details | 18, 22 | Policy pages once the owner publishes | none; nothing is published by the migration |
| B · refunds and closure | 16, 19, 20, 21 | Refund progress and account pages | closure and destruction stay off |
| C · card payments | 23 | none | both card switches off |
| D · live payments | a later release | card choice at checkout | needs the provider's approval |

1. Back up first: the free plan has no automatic backup.
2. Run `supabase/checks/compliance_state.sql` and `supabase/checks/policies_payments_state.sql` before and after each file and compare with the expected values in their headers.
3. Before 19: `select has_table_privilege('postgres', 'auth.audit_log_entries', 'DELETE');`. If false, closures finish with `audit_log_kept` (DEC-108).
4. Deploy the application after its migrations. The code also runs before them: missing functions mean the texts in the code, no card choice, and Studio pages that say what is missing.
5. Rollback scripts for A, B and C are kept with the owner, outside this repository. Each refuses to run once records exist that must be kept; then turn the switch off and leave the tables.

## 2. Google Cloud OAuth client
1. Google Cloud Console → **APIs & Services → OAuth consent screen**: user type External, app name `coconenne`, the owner's real support email and privacy policy URL, and scopes `openid`, `email`, `profile` only. Publish the app when ready. Testing mode limits sign-in to listed test users.
2. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized redirect URI (exactly one): `https://<project-ref>.supabase.co/auth/v1/callback`. Supabase receives Google's response; the app's `/auth/callback` then receives Supabase's code.
   - Authorized JavaScript origins: the production origin only (as Supabase's Google guide suggests). The redirect flow does not run Google scripts on the site, so local or preview origins are not needed.
3. Keep the client secret only in Supabase, not in this repository or Vercel.

## 3. Supabase Auth configuration
1. **Authentication → Sign In / Providers → Google**: enable it and paste the client ID and client secret.
2. Disable every other provider, including **Email** (enabled by default), phone and anonymous sign-ins. The app and the SQL functions both reject non-Google sessions, but disabling them keeps unused accounts from being created.
3. **Authentication → URL Configuration**:
   - Site URL: the production origin (Supabase also uses it as the fallback redirect).
   - Redirect URLs, exact and without wildcards: `https://coconenne.net/auth/callback`, and `http://127.0.0.1:3000/auth/callback` only while testing locally against this project (remove it afterwards if the project serves real customers).
   - No wildcard is needed: the app never adds a query string to `redirectTo` (the return path is kept in a 10-minute HttpOnly `cn_auth_next` cookie scoped to `/auth/callback`). Vercel preview login is not supported by default. If staging login is wanted later, use a separate staging Supabase project and a stable staging domain listed exactly; a pattern such as `https://*-<team>.vercel.app/auth/callback` would admit any preview deployment of the team and is not recommended for the production project.

## 4. Vercel project
1. Import `lunalism/coconenne`. Framework: Next.js. Node.js 26.x (matches `engines` `26.x`; DEC-057). Install command `pnpm install --frozen-lockfile`.
2. Add the variables from the table per environment. Mark `SUPABASE_SECRET_KEY` sensitive and scope it to Production (and Preview only if previews use a separate staging Supabase project). Do not set `COCONENNE_SITE_URL` for Preview unless it points at a staging project's exact URL.
3. Do not set `COCONENNE_DEMO`. `/demo/*` and `/api/demo/receipt` return 404 on Vercel regardless.
4. Production URL: `https://coconenne.net` (DEC-036); set `COCONENNE_SITE_URL=https://coconenne.net` exactly. Keep `www.coconenne.net` as a redirect to the apex. `lunalism.com` is unchanged.
5. Pushing to `main` triggers the connected Vercel production deployment; push only when the owner asks.
6. Operator notifications (DEC-058): `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in **Production only**, both marked **Sensitive**. Do not add them to Preview or Development (code also refuses to send outside `VERCEL_ENV=production`). Never set `COCONENNE_TELEGRAM_TEST_API` or `COCONENNE_TELEGRAM_TEST_TIMEOUT_MS` on Vercel (TEST ONLY; refused when `VERCEL` is set). To rotate the token: revoke it in @BotFather, replace the Vercel value, redeploy.
7. Optional visitor analytics (DEC-050/051, Umami Cloud Hobby): `UMAMI_WEBSITE_ID`, `UMAMI_SCRIPT_URL`, `UMAMI_DASHBOARD_URL` (and `UMAMI_HOST_URL` only if the snippet has it) per ANALYTICS “Setup steps”. No API key on Hobby. Collection stays off unless `COCONENNE_ANALYTICS_TRACKING=1`; leave it unset until the privacy policy is published.

## 5. Administrator bootstrap
Status 2026-12-11: the administrator is the owner's existing Google account (DEC-044, replacing DEC-036's administrator part). The owner grants it in the SQL Editor by its User UID; no other account gets a grant. Until then `/studio` returns 403 for every signed-in user, and `/admin` is a 404.

Operator access is an `admin_grants` row keyed by the Supabase user id **plus** a TOTP second factor verified through `/studio/mfa` (DEC-043). The API roles cannot read or write `admin_grants`.

Before the first grant:
1. Apply the third migration and check `verify.sql` (§1).
2. In **Authentication → Multi-Factor**, confirm that TOTP (app authenticator) is enabled. It is enabled by default on Supabase projects. Read only; don't change other MFA settings.

To grant, use the runbook in [ADMIN.md](ADMIN.md#runbooks-sql-editor-replace-the-placeholders-nothing-here-has-been-run-on-the-live-project): a grant with a short `enroll_until`, two enrolled devices, then closing the window. Recovery, revocation and lockout handling are in the same section.
Keep Google 2-Step Verification on for the operator's Google account too. The two protect different things.

## 6. Consent documents (only with owner-approved text)
After migration 10 the normal path is Studio → 설정 → 구매·다운로드 안내 (§1.8; drafts, preview, separate activation with an approval note). The SQL below remains the fallback.
Ordering and downloading are offered only when an **active** consent document of that kind exists. The repository seeds none and the app has no built-in fallback text. Accepted versions are recorded per order (purchase) and per download attempt (download) with the text's SHA-256.
```sql
-- 1. Insert the reviewed text as a draft (ids are your version labels).
insert into public.consent_documents (id, kind, title, body)
values ('purchase-2027-01', 'purchase', '<title>', '<final purchase/refund disclosure approved by the owner>');
-- 2. Activate it with a note recording who approved it and on what basis.
update public.consent_documents set status = 'active', approval_note = '<approver, date, basis>' where id = 'purchase-2027-01';
-- Same for kind 'download'. To replace a version: retire the old one, then activate the new one.
update public.consent_documents set status = 'retired' where id = '<old id>';
```
Text and kind cannot change after insert; non-draft documents cannot be deleted; only one active document per kind. A staging project may use clearly labeled test text; do not activate test text in the production project.

## 7. Products, prices and paid files (Studio, after migration 7; only with owner-approved data)
The storefront reads published products from the database (`catalog_sale`). The 12 monthly issues keep their pages and previews from `lib/catalog.ts` at `/books/bimoji-monthly-NN`. Every other published product is rendered from database data at `/products/<slug>` and listed by its category: handwriting on `/books` under “다른 교재”, diaries on `/diaries`; no code change is needed (DEC-053). A product is **orderable only when** it is published, has a price, a description, a cover, a current file version whose stored bytes passed verification, an active purchase notice and an active download notice, and at least one payment account is active. A price alone never opens sales; this rule lives in one SQL function, `private.product_blockers`.

**Add a product:** Studio → 상품 → **상품 등록** (one) or **여러 상품 등록** (many). Category, title, description, price (optional), display order; for diaries optional dated/undated, duration, start year (and month), end year (and month) and colour; for workbooks optional issue month and, only if the content states one, issue year. There is no address field: the database assigns `/products/<category code>-<6-digit number>` on the first successful save (the form shows only the format before that), and the saved row shows the full address with a copy button. New products are always drafts. In bulk mode, choose all PDFs and covers first. The **파일 이름 분석** table shows what each file name suggests, what needs checking (확인 필요, with the reason) and a suggested cover with its thumbnail; **분석 결과로 상품 행 만들기** creates one row per PDF with those suggestions. Each suggested PDF and cover mapping must be confirmed in its row (choosing a file yourself counts as confirming it), and the batch is confirmed once more before saving. **검토하기** shows missing fields, category and diary problems and double-mapped files without reserving any number; saving runs item by item and **실패한 항목 다시 시도** repeats only unfinished steps. Each row carries its own request id, so a retry after a lost response returns the product (and address) already created instead of creating another or spending another number.

**CSV import (DEC-068):** on **여러 상품 등록**, **CSV 불러오기** fills editable rows from a CSV (e.g. `~/Documents/다이어리/상품표지/상품등록_manifest.csv`). It works before or after choosing the PDFs and covers; rows link to the file with exactly the name in `pdf_file` / `cover_file` among the files you picked (paths and URLs in the CSV are never opened). The summary lists rows read, new/changed/unchanged rows, errors with their CSV line (those rows are not imported), files still to pick, extra files and same-name files. **이름이 정확히 같은 연결 모두 확인** confirms the exact-name links; values you typed are never replaced by a re-import — each difference offers **CSV 값으로 바꾸기** or **직접 입력 유지**. A blank price stays unset. Then 검토하기, the batch confirmation and 준비 중 상태로 저장 as usual; nothing is reserved or uploaded before that. Each pick of PDFs or covers adds to the selection, so pick one folder at a time; picking the same files again adds nothing, and a different file with an already selected name is flagged and must be removed (선택한 파일 보기·빼기) before saving. For the 55 diaries: pick the PDFs folder by folder (6개월, then each of the two folders under 1년–5년: 11 picks), the 55 covers from `상품표지` in one pick, and the CSV, in any order; then **이름이 정확히 같은 연결 모두 확인**, 검토하기, the batch confirmation and save.

**File-name suggestions (DEC-054):** files are never renamed or changed; names only suggest values, and the address never comes from a name. Recognised forms (separators `_ - . space`, any case, full-width digits; Korean and Japanese words such as 다이어리/手帳, 날짜있음/日付あり, 만년형/日付なし, N월/N月号):
- `diary_dated_2027-2031_sage.pdf` → diary, dated, 2027–2031, sage. Duration stays blank: a year range does not say which months it covers (2027–2031 may be 38 to 60 months).
- `diary_undated_5y_sage.pdf` → diary, undated, 60 months, sage.
- `diary_dated_2027-01_2027-06_oatmeal.pdf` → diary, dated, January–June 2027, oatmeal.
- `handwriting_2027-01.pdf` → handwriting, January 2027 issue. `handwriting_month-01.pdf` → handwriting, January, no year.
- The owner's diary files (DEC-067), with no category word: `coconenne_<N>year|6month_<dated_YYYY[_YYYY]|undated>_photo_<colour>.pdf`, e.g. `coconenne_2year_dated_2027_2028_photo_aqua_2027.pdf` → diary (the one active diary-kind category), 24 months, dated, 2027–2028, colour `aqua_2027`; `coconenne_6month_undated_photo_oatmeal.pdf` → diary, 6 months, undated, oatmeal. The duration comes from `Nyear`/`6month`; months are never derived; a colour containing digits (`aqua_2027`) is never a year. All 55 files in the owner's diary folder give complete suggestions without warnings. A name that does not match exactly falls back to the general rules (no category).
- Existing names: `1월.pdf` → January (category 확인 필요), `bimoji-monthly-01` and `365日の美文字習慣_1月号` → handwriting, January, **no year**.

Missing years are never taken from today's date, the upload time or file times. Unrecognised or conflicting parts (invalid months, reversed or over-10-year ranges, two-digit years, several candidates, a duration that contradicts the range) are left blank and listed under 확인 필요. A value you type is yours: **파일 이름 다시 적용** or picking another file never overwrites it and shows the suggestion beside it. The server action and the database validate the final values again.

**Filters:** Studio → 상품 filters by category, date format, year and colour (`?category=&format=&year=&colour=`). `/diaries` offers 기간, 날짜, 연도 and 색상 chips (`?duration=&format=&year=&colour=`) built from published diaries only; colours of the verified files are shown by Korean name.

**Categories:** Studio → 설정 → 상품 분류. Add a category with a name, a code (lowercase letters and digits, 2–20, starting with a letter; it becomes the address prefix) and a kind (교재, 다이어리, 폰트). A code cannot change once a number has been allocated or a product uses it; such a category can be archived (no new products, no moves into it; existing products and addresses stay) but not deleted. Changing a product's category in 상품 → 관리 moves it to that category's list and keeps its address. A font category's products cannot be published in this release.

**Files:** the browser uploads covers and PDFs straight to Storage with a one-time signed upload URL; the server chooses the path (`products/<product id>/<random>.pdf|jpg|png|webp`), so nothing passes through Vercel. The browser computes the PDF's SHA-256; the server registers the version and then streams the stored object to check size and SHA-256 (the existing verification). A failed check leaves the version unverified and publishing refused. Asset versions are immutable; a corrected file is a new version. The Supabase Free plan limits a single upload to 50 MB (the monthly PDFs are 4.6–22.3 MB). **Not verified:** signed uploads against real Supabase Storage (tested against the local mock only).

**Change a price:** Studio → 상품 → 관리 → 가격. Existing orders keep their price and title snapshot; only new orders use the new price. A customer who loaded the old price is refused (`CN_PRICE_CHANGED`) rather than charged a different amount.

**Payment accounts:** Studio → 설정 → 입금 계좌. New accounts start **사용 안 함**; only active accounts are offered at checkout, in the order shown. Editing, deactivating or archiving an account never changes an existing order's payment instructions (each order stores its own copy). An account used by orders can be archived but not deleted; an unused, inactive account can be deleted. With no active account, ordering is closed and pages say so. The audit log stores the account id and changed field names only, never numbers or names.

**Publish:** Studio → 상품 → 관리 → 공개(으)로 변경. Refused with the missing items until all requirements above are met.

**Confirm a payment:** Studio → 주문·입금. Check the actual bank statement, then enter a confirmation reference and the amount that actually arrived; a different amount is refused (`CN_AMOUNT_MISMATCH`). A customer's **입금했습니다** is shown as “고객 입금 알림 (확인 아님)” and changes nothing else. Confirming twice is harmless; cancelled or refunded orders cannot be confirmed.

**Earlier manual path (still valid):** the SQL in previous versions of this section (`insert into public.asset_versions …` for `<slug>/<label>.pdf`) still works for files uploaded in the dashboard, followed by “저장된 파일 크기·해시 검증”.

### 7.1 Free workbook (public, no login)
The free workbook is not a product. Only with owner approval to publish it:
1. Run `supabase/drafts/free_workbook_bucket.sql` (public bucket `free-workbooks`, PDF only, 25 MiB).
2. Upload the distribution copy `Bimoji_Vol01_83p_Free_Optimized.pdf` (20,082,209 bytes, SHA-256 `418e2caf7a9a786eb887dd3dd80633072ada214f1ad46a5937d62a7af6103e3e`), for example as `bimoji-vol01-free-v1.pdf`. Never upload a paid issue here.
3. Check the public URL: `curl -sI <url>` shows `content-length: 20082209`, and `curl -s <url> | shasum -a 256` matches.
4. Set `COCONENNE_FREE_WORKBOOK_URL=<url>` in Vercel Production and redeploy. `/free-workbook` then shows a direct download link, and the footer says “무료 교정 워크북 배포 중”. The file never passes through Vercel.

### 7.2 English free workbook (Beautiful Korean Handwriting v1.1; public, no login)
Not done. Only after the owner approves publishing it; uploading is publication. Independent of language publication (§1.14): the files can be published while English is off, and the page only exists when English is on.

- **Source:** `~/Documents/손글씨/한국어/Base Lang = ENG/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf`, 11,388,887 bytes, SHA-256 `76e6b37e29d3a8b3da543faf5d89385f7270dd8992e9ad53aed3903dc70d859f`, 83 pages. Never copied into Git or `public/`.
- **Viewer images:** generated by `node scripts/korean-handwriting.mjs free` into the git-ignored `.coconenne/review/korean-handwriting-en-free/v1.1/pages/`: 83 pages at 1241 px plus 83 thumbnails, about 19 MB, with `manifest.json` recording each image's SHA-256 and the PDF they came from.
- **Layout in Storage:** one folder per file version, never changed once published.
  - `free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf`
  - `free-workbook-pages/korean-handwriting-en/v1.1/p01.jpg … p83.jpg, t01.jpg … t83.jpg`

Steps:
1. Run `supabase/drafts/free_workbook_bucket.sql`, if not already done (§7.1). Then run `supabase/drafts/free_workbook_pages_bucket.sql`: a public bucket, JPEG only, 2 MiB per image.
2. Run `node scripts/korean-free-upload.mjs plan`. It checks every file locally against the catalog and the manifest and prints the two settings. Nothing is uploaded.
3. Run `SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/korean-free-upload.mjs upload --confirm-publication`. The key is read from the environment only and is never printed or stored.
   - The script uploads 167 objects (`Cache-Control: max-age=3600`) and never overwrites an existing one.
   - It then downloads every object anonymously from its public address and compares the SHA-256. It also checks that `?download=` answers as an attachment with the original file name.
   - If verification fails, do not set the variables. Remove the objects and upload again.
4. Set `COCONENNE_KOREAN_FREE_URL` (the PDF's public URL) and `COCONENNE_KOREAN_FREE_PAGES_URL` (the `…/v1.1/` folder URL) in Vercel Production, then redeploy.
   - The app accepts them only if both are https and name the catalog's current file and version. A v1.0 file or folder is refused, and the page says the download is coming soon.
   - The download link and the viewer then point straight at Storage; no PDF or page image passes through a Vercel Function.
   - The review routes `/api/free-workbook/korean-handwriting/**` stay 404 in production.
5. Run `node scripts/korean-free-upload.mjs verify` at any time to re-check the public objects anonymously.

Rollback:
1. Unset the two variables and redeploy. The page then says “Free download coming soon”.
2. Run `node scripts/korean-free-upload.mjs remove --confirm-removal` to delete this version's 167 objects.
3. Browsers and the Storage CDN may keep serving a removed object for up to one hour (`max-age=3600`).

A new file version, for example v1.2, means: regenerate the catalog (`node scripts/korean-handwriting.mjs catalog --catalog <product_catalog.json>`) and the images, upload them into a new `v1.2/` folder, switch both variables, redeploy, then remove v1.1.

**Static promotional images (policy):**
- **May stay in `public/`:** the cover (page 1, `public/covers/korean-handwriting-en-free.jpg`), the one interior sample (page 5, `public/previews/korean-handwriting/en-free.jpg`), and the 12 monthly covers and page-3 samples. They are promotional single pages, deployed with the site, and visible even while the workbook is unpublished.
- **Never in `public/`:** the full page set and the PDF. The unit tests refuse any PDF or viewer page image in `public/`.
- **Pending:** the owner's confirmation of rights to the cover artwork.

## 8. Logged-out tokens: what is enforced where
- **Provider (Supabase Auth):** sign-out deletes the session row and revokes its refresh token, but an access token cannot be revoked before `exp` (default 1 hour). The Data API and Storage check only signature and expiry.
- **App:** every protected page and route calls `getUser()`, so a signed-out session is rejected immediately.
- **Database (implemented):** every RPC function and the customer read policies also require the token's `session_id` to exist in `auth.sessions` (and not be past `not_after`). A copied access token after logout can still read published `products` and active `consent_documents` (public anyway). It cannot read orders, attempts or consent records, and it cannot call any function.
- **Storage:** the paid bucket has no policies, so access tokens cannot read it at all. A signed URL already issued stays valid for up to 60 seconds and cannot be revoked.

## 9. Live verification checklist (not yet run)
Record results in HANDOFF with date, environment and commit.
- `/library` while signed out redirects to `/login?next=%2Flibrary`; Google sign-in returns to `/library`.
- A second Google account cannot open the first account's `/orders/<id>` (404) or history.
- `/admin` and `/admin/orders` return 404 with no `Location` header.
- Signed-in non-admin gets 403 on `/studio` and `/studio/mfa`. With a grant but no verified factor, `/studio` goes to `/studio/mfa`. After enrolment inside the window, `/studio` loads. After revocation, 403 again, and `/studio/audit` (seen before revocation) shows the grant events.
- With only the publishable key, `curl "$SUPABASE_URL/rest/v1/orders" -H "apikey: $KEY"` returns a permission error or no rows; `rest/v1/admin_grants` is refused.
- Logout returns to `/`; reopening `/library` requires sign-in.
- In staging only: sign in, copy the access token from the `sb-…-auth-token` cookie in devtools, sign out, then call the Data API with that token and the publishable key: `POST $SUPABASE_URL/rest/v1/rpc/request_refund` must fail with `CN_SESSION_REVOKED`, and `GET rest/v1/orders` must return `[]`.
- In a staging project with a synthetic test PDF: verify the file in `/studio/products`, activate test consent text, confirm payment from `/studio/orders`, download from the order page, and see one verified receipt in history. Then request a refund and confirm downloads stop.
- With the largest paid file (3월호, 22,296,508 bytes), confirm that the browser download from Storage works cross-origin (CORS) on the target browsers and finishes within the size-based lease.
- Free workbook: the `/free-workbook` link downloads the 20,082,209-byte copy directly from Storage, and its SHA-256 matches.

## Optional
- Generate database types after linking: `supabase gen types typescript --linked > lib/supabase/database.types.ts`, then replace the hand-written row types in `lib/commerce/types.ts`.
- Local Supabase (`supabase start`) needs Docker; it is not configured here. The repository's tests use PGlite plus a Supabase stub instead (`tests/database.test.ts`).
