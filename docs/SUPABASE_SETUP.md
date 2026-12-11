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
   3. [`supabase/verify.sql`](../supabase/verify.sql) (read-only). Expected one row: `tables 12`, `tables_without_rls 0`, `bucket_public false`, `functions 9`, `anon_reads_orders false`, `authenticated_writes_orders false`, `service_role_inserts_verifications true`, `definer_reads_auth_sessions true`.
   If a file fails, stop and keep the error text; a multi-statement run normally executes as one implicit transaction, but confirm with `verify.sql` before re-running anything.
3. Project settings compatibility (tested in PGlite with the same configuration, `tests/database.test.ts`):
   - **Automatic table grants disabled**: supported. The migrations grant exactly what is needed: `SELECT` for `anon` on `products` and `consent_documents`; `SELECT` for `authenticated` on the readable tables; `SELECT, INSERT` for `service_role` on `asset_verifications`; `EXECUTE` on the RPC functions. No INSERT/UPDATE/DELETE goes to `anon`/`authenticated`.
   - **Automatic RLS enabled**: supported. The migrations enable RLS on every table themselves; the automatic setting is redundant, not conflicting.
   - Functions read `auth.sessions` as their owner (`postgres`); `verify.sql` checks that read works. Do not add storage policies for `paid-workbooks`.
4. **Project Settings → API Keys**: copy the publishable key and the secret key into Vercel and `.env.local`.
5. Recommended: **Authentication → JWT Keys / Signing Keys**: use asymmetric (ES256) signing keys so `getClaims()` verifies tokens locally. Optionally shorten the access-token lifetime (Supabase advises not below 5 minutes). See “Logged-out tokens” below for what remains possible until expiry.
6. **Storage → Settings**: the global upload limit on the Free plan cannot exceed 50 MB. The paid monthly issues are 4,574,595–22,296,508 bytes. The free workbook distribution copy is 20,082,209 bytes (the 57 MB original is not distributed; DEC-037). All fit the Free plan limit. Leave `paid-workbooks` without its own lower limit.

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

## 5. Administrator bootstrap
Status 2026-12-11: **deferred**. The intended administrator Google account cannot be created yet; do not grant admin to any other account in the meantime (DEC-036). Until then `/admin` returns 403 for everyone.

Admin access is a row in `public.admin_grants` keyed by the Supabase user id. The API roles cannot read or write that table.
1. The owner signs in once at `/login` with the Google account that will operate the store.
2. In **SQL Editor**, confirm the account and copy its id:
   ```sql
   select id, email, created_at from auth.users order by created_at desc limit 5;
   ```
3. Grant it (replace the UUID, keep a dated note):
   ```sql
   insert into public.admin_grants (user_id, granted_by) values ('<user-uuid>', 'owner bootstrap 2026-12-xx');
   ```
4. Revoke with `update public.admin_grants set revoked_at = now() where user_id = '<user-uuid>';`
5. Turn on Google 2-Step Verification for the operator account. App-level MFA (Supabase AAL2) is not implemented yet.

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
4. In `/admin/products`, press “저장된 파일 크기·해시 검증”. The server streams the stored object through SHA-256 and records the result. Publishing is refused without a price, a file version and a passing verification of that version. Asset versions are immutable; a corrected file is a new label and version.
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
- Signed-in non-admin gets 403 on `/admin`; after the grant, `/admin` loads; after revocation, 403 again.
- With only the publishable key, `curl "$SUPABASE_URL/rest/v1/orders" -H "apikey: $KEY"` returns a permission error or no rows; `rest/v1/admin_grants` is refused.
- Logout returns to `/`; reopening `/library` requires sign-in.
- In staging only: sign in, copy the access token from the `sb-…-auth-token` cookie in devtools, sign out, then call the Data API with that token and the publishable key: `POST $SUPABASE_URL/rest/v1/rpc/request_refund` must fail with `CN_SESSION_REVOKED`, and `GET rest/v1/orders` must return `[]`.
- In a staging project with a synthetic test PDF: verify the file in `/admin/products`, activate test consent text, confirm payment from `/admin/orders`, download from the order page, and see one verified receipt in history. Then request a refund and confirm downloads stop.
- With the largest paid file (3월호, 22,296,508 bytes), confirm that the browser download from Storage works cross-origin (CORS) on the target browsers and finishes within the size-based lease.
- Free workbook: the `/free-workbook` link downloads the 20,082,209-byte copy directly from Storage, and its SHA-256 matches.

## Optional
- Generate database types after linking: `supabase gen types typescript --linked > lib/supabase/database.types.ts`, then replace the hand-written row types in `lib/commerce/types.ts`.
- Local Supabase (`supabase start`) needs Docker; it is not configured here. The repository's tests use PGlite plus a Supabase stub instead (`tests/database.test.ts`).
