# Supabase, Google OAuth and Vercel setup
Updated 2026-12-11 (Asia/Seoul). These steps require owner accounts and were **not performed** by the implementing agent. The owner reported the Supabase project as created on 2026-12-11; nothing has been applied remotely by the agent. Nothing here has been verified against a live Supabase project, Google Cloud project or Vercel deployment. Never commit real keys, client secrets, customer data or paid PDFs.

## What the code expects

| Variable | Where | Purpose |
|---|---|---|
| `SUPABASE_URL` | Vercel (all envs), `.env.local` | Project URL `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Vercel (all envs), `.env.local` | Publishable key (`sb_publishable_…`) or legacy anon key. Used with the visitor's session under RLS |
| `SUPABASE_SECRET_KEY` | Vercel Production (sensitive) | Secret key (`sb_secret_…`) or legacy service_role. Server-only; used only to read paid PDFs after `begin_download` authorizes an attempt |
| `COCONENNE_SITE_URL` | Vercel Production, `.env.local` | Exact public origin. The OAuth `redirectTo` is always exactly `<origin>/auth/callback`. Required: without it login reports “not configured” (no preview-URL fallback) |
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
   7. [`supabase/verify.sql`](../supabase/verify.sql) (read-only). Expected one row: `tables 12`, `tables_without_rls 0`, `bucket_public false`, `functions 14`, `anon_reads_orders false`, `authenticated_writes_orders false`, `service_role_inserts_verifications true`, `definer_reads_auth_sessions true`, `studio_tables 3`, `definer_reads_mfa_factors true`, `authenticated_registers_mfa false`, `service_role_registers_mfa true`, `anon_reads_studio_state false`, `authenticated_records_attempts false`, `anon_records_attempts false`, `service_role_records_attempts true`, `api_privileges_on_studio_tables 0`, `authenticated_renames_factors true`, `anon_renames_factors false`, `authenticated_reads_metrics true`, `anon_reads_metrics false`, `metrics_security_invoker true`, `authenticated_begins_replacement false`, `service_role_begins_replacement true`, `authenticated_revokes_replaced true`, `anon_revokes_replaced false` (26 values, after migrations 5 and 6: `functions` **19**, `studio_tables` **4**). Before migration 6 the query fails on the functions it names; between 5 and 6 use `supabase/checks/studio_metrics_state.sql`. The 19 values the owner confirmed after migration 4 were the set without the last seven. (Before the third migration, the query fails: it names functions that don't exist yet. Use the rollout steps in §1.1.)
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
4. **Verify:** `supabase/verify.sql` → the 26 values in §1 item 7, and `supabase/checks/studio_metrics_state.sql` still `true, true, false, true`.
5. **Deploy**, then (operator) open 설정 → 보안: both authenticators show **이 인증 앱 교체**; nothing else changes until one is used.

**If it fails:**
- Pre-check still `false`: nothing changed; keep the error text and report it.
- `authenticated_begins_replacement true` or `anon_revokes_replaced true`: re-run only the migration's final `revoke`/`grant` block. Never grant `studio_replacement_begin` to `authenticated`: it must stay secret-key only.
- Partial state (table exists but a function is missing): do not restore the older `studio_access`/`studio_mfa_register` by hand and do not drop the table; studio access rules are unchanged by a partial state. Keep the output and prepare a forward fix.
- No rollback is needed for safety. A replacement that is stuck after its old factor was revoked (stage `revoked`) does not expire; the operator finishes it with **제거 다시 시도** or cancels it, and the revoked factor stays unapproved either way (ADMIN “Replacing an authenticator”).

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
1. Import `lunalism/coconenne`. Framework: Next.js. Node.js 24.x (matches `engines`). Install command `pnpm install --frozen-lockfile`.
2. Add the variables from the table per environment. Mark `SUPABASE_SECRET_KEY` sensitive and scope it to Production (and Preview only if previews use a separate staging Supabase project). Do not set `COCONENNE_SITE_URL` for Preview unless it points at a staging project's exact URL.
3. Do not set `COCONENNE_DEMO`. `/demo/*` and `/api/demo/receipt` return 404 on Vercel regardless.
4. Production URL: `https://coconenne.net` (DEC-036); set `COCONENNE_SITE_URL=https://coconenne.net` exactly. Keep `www.coconenne.net` as a redirect to the apex. `lunalism.com` is unchanged.
5. Pushing to `main` triggers the connected Vercel production deployment; push only when the owner asks.
6. Optional visitor analytics (DEC-050/051, Umami Cloud Hobby): `UMAMI_WEBSITE_ID`, `UMAMI_SCRIPT_URL`, `UMAMI_DASHBOARD_URL` (and `UMAMI_HOST_URL` only if the snippet has it) per ANALYTICS “Setup steps”. No API key on Hobby. Collection stays off unless `COCONENNE_ANALYTICS_TRACKING=1`; leave it unset until the privacy policy is published.

## 5. Administrator bootstrap
Status 2026-12-11: the administrator is the owner's existing Google account (DEC-044, replacing DEC-036's administrator part). The owner grants it in the SQL Editor by its User UID; no other account gets a grant. Until then `/studio` returns 403 for every signed-in user, and `/admin` is a 404.

Operator access is an `admin_grants` row keyed by the Supabase user id **plus** a TOTP second factor verified through `/studio/mfa` (DEC-043). The API roles cannot read or write `admin_grants`.

Before the first grant:
1. Apply the third migration and check `verify.sql` (§1).
2. In **Authentication → Multi-Factor**, confirm that TOTP (app authenticator) is enabled. It is enabled by default on Supabase projects. Read only; don't change other MFA settings.

To grant, use the runbook in [ADMIN.md](ADMIN.md#runbooks-sql-editor-replace-the-placeholders-nothing-here-has-been-run-on-the-live-project): a grant with a short `enroll_until`, two enrolled devices, then closing the window. Recovery, revocation and lockout handling are in the same section.
Keep Google 2-Step Verification on for the operator's Google account too. The two protect different things.

## 6. Consent documents (only with owner-approved text)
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

## 7. Products and paid files (only with owner-approved data)
No product, price or file is seeded. The storefront shows the real catalog from `lib/catalog.ts` (12 monthly issues, slugs `bimoji-monthly-01`…`bimoji-monthly-12`). An issue page offers ordering only when a **published** `public.products` row with the same slug has a price and a current file version, and an active purchase notice exists. Optional first step: run `supabase/drafts/monthly_products_draft.sql` to register the 12 issues as unpriced drafts. If they were registered with the earlier Japanese titles (as on production, 2026-12-11), run `supabase/drafts/monthly_products_retitle.sql` once **before the first real order**: order receipts keep the title at order time (`title_snapshot`).
1. Upload the final PDF in **Storage → paid-workbooks** at `<slug>/<label>.pdf`, for example `bimoji-monthly-01/v1.pdf`.
2. Locally compute the exact size and digest of the same file: `stat -f%z 1월.pdf` and `shasum -a 256 1월.pdf` (expected values are in the archive's `Bimoji_Manifest.json`).
3. Register it (values come from the owner; nothing here is a real price):
   ```sql
   insert into public.products (slug, title, price_krw) values ('<slug>', '<owner title>', <owner-approved KRW integer>);
   insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
     select id, '<slug>/<label>.pdf', <bytes>, '<sha256 lowercase hex>', '<label>' from public.products where slug = '<slug>';
   update public.products set current_asset_version_id =
     (select a.id from public.asset_versions a join public.products p on p.id = a.product_id where p.slug = '<slug>' and a.label = '<label>')
     where slug = '<slug>';
   ```
4. In `/studio/products`, press “저장된 파일 크기·해시 검증”. The server streams the stored object through SHA-256 and records the result. Publishing is refused without a price, a file version and a passing verification of that version. Asset versions are immutable; a corrected file is a new label and version.
5. Customers download directly from Storage with a 60-second signed URL issued after the database authorizes the attempt; the browser verifies size and SHA-256 and the server counts the receipt only on an exact match.

### 7.1 Free workbook (public, no login)
The free workbook is not a product. Only with owner approval to publish it:
1. Run `supabase/drafts/free_workbook_bucket.sql` (public bucket `free-workbooks`, PDF only, 25 MiB).
2. Upload the distribution copy `Bimoji_Vol01_83p_Free_Optimized.pdf` (20,082,209 bytes, SHA-256 `418e2caf7a9a786eb887dd3dd80633072ada214f1ad46a5937d62a7af6103e3e`), for example as `bimoji-vol01-free-v1.pdf`. Never upload a paid issue here.
3. Check the public URL: `curl -sI <url>` shows `content-length: 20082209`, and `curl -s <url> | shasum -a 256` matches.
4. Set `COCONENNE_FREE_WORKBOOK_URL=<url>` in Vercel Production and redeploy. `/free-workbook` then shows a direct download link, and the footer says “무료 교정 워크북 배포 중”. The file never passes through Vercel.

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
