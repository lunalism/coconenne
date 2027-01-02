# Security, privacy and consumer policy
## Current boundary
Application code plus documentation; not deployed. Remote inspection on 2026-12-06 showed Public visibility, even though Private had been recommended earlier. Visibility was not changed. Treat all Git content as public. No secrets, account details, paid PDFs, production screenshots or customer lists may be committed. `.env*` files are ignored except `.env.example`, which holds names only.

## Identity and authorization
Owner decision DEC-025: Google is the only customer login, through Supabase Auth (OAuth with PKCE). Implementation (DEC-026):
- Auth cookies are HttpOnly, SameSite=Lax, Secure on https origins; no tokens in URLs or analytics. The OAuth `redirectTo` uses the configured `COCONENNE_SITE_URL`, never request headers. Post-login `next` is limited to an allowlist of relative paths.
- Every protected page, server action and route handler verifies the session server-side: signed JWT, Google OAuth claims, and an Auth-server `getUser()` check so signed-out or revoked sessions fail immediately. The database repeats the Google check in `private.require_user()` because the Data API is reachable with the publishable key.
- Ownership is enforced by RLS and by the SQL functions. Download attempts are bound to the issuing Supabase session.
- Operator role is an explicit `admin_grants` row by user UUID, written only from the SQL editor or with the service role, never from email text, client input or an unlisted URL. It also needs a TOTP second factor verified through the app (aal2, DEC-043). The database checks the grant, the session's aal2 level, the approved factor and the app's registration of the session on every operator call. The console lives at `/studio`, and `/admin` is a 404. Neither path is a security boundary. See ADMIN, "Studio access and MFA", for what each limit protects.
- Logout is a same-origin POST that revokes the current session and clears cookies. Server actions use Next.js origin checks; route handlers that change state check `Origin`.
- Known gaps:
  - The Data API accepts an unexpired access token after logout until it expires; SQL functions refuse it (AUTH-03).
  - Studio MFA (DEC-043) is implemented locally but not yet applied to the live project.
  - The studio attempt throttle covers only attempts made through the app. Direct Auth API guesses are bounded only by Supabase's per-IP MFA limit, and a code found that way still yields a session the database refuses.
  - Login and other public routes have no rate limiting beyond Supabase's defaults; Vercel WAF is deferred.
  - No reauthentication for exports (no exports exist yet).
  - The audit log stores ids only, never codes, secrets or tokens.

## Assets and operations
Paid files private, no permanent public links, tokens scoped and short-lived, hash tokens at rest, no listing privilege. Implemented: private `paid-workbooks` bucket with no storage policies; `/api/downloads` reads with the secret key only after `begin_download` authorizes the attempt, checks size and SHA-256, and streams bytes without exposing a storage URL.
Validate file type/size, upload role and version provenance. Redact access logs/query tokens; backup restoration exercise.
Rate limit receipt/API/login and abuse-prone sample endpoints; logs sufficient for debugging without unnecessary identity collection.
CSV exports neutralize spreadsheet-formula cells; names and emails do not become executable content.

## Operator notifications (Telegram, DEC-058)
- Sent to Telegram (a third-party provider) per customer notice: order number, product title snapshot, expected amount, the fixed heading and a link to `/studio/orders/<order id>`. Not sent: customer or depositor names, emails, bank details, download links, credentials. The order id in the link only opens the order after Google login, an operator grant and MFA.
- Secrets: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are server-only Vercel Production Sensitive variables. The code never logs the token, chat id, request URLs or raw responses; errors become fixed codes (`timeout`, `network`, `api_<status>`, `bad_response`); log lines carry only those codes. Plain text messages (no `parse_mode`), control characters removed, title length capped; redirects refused; 6 s timeout.
- Authority: Telegram only notifies. No webhook, bot commands or callback buttons; payment confirmation stays in Studio under full operator authorization.
- Environments: sending only with `VERCEL_ENV=production`; the loopback test API (`COCONENNE_TELEGRAM_TEST_API`) is refused on Vercel.

## Data minimization
Owner decision DEC-042: the application profile is **name and email only**, plus the stable Supabase user id and session id needed for authorization. Profile photos are not used. The full inventory is below. The Google account email is kept in Supabase Auth and not copied into app tables; the name is copied once into `profiles.display_name` at sign-up. Payer label only for actual reconciliation needs; phone only for configured Alimtalk purpose. No address/date of birth for a PDF without a concrete need.
Separate service communication from marketing consent. Optional analytics consent/refusal behavior and provider processing/transfer disclosures must be finalized before launch. No fingerprinting or retroactive anonymous-to-real-name surveillance.
Member lists restricted to operator use, aggregate dashboard default. Write retention table by data purpose after current legal/provider review; do not claim fixed statutory periods without checking.
Deletion requests must not destroy legally required ledger evidence; minimize/anonymize non-required profile links.

## Refund legal boundary
Owner policy intent lives in COMMERCE. Relevant primary references:
- https://www.law.go.kr/법령/전자상거래등에서의소비자보호에관한법률 (Article 17)
- https://www.law.go.kr/법령/전자상거래등에서의소비자보호에관한법률시행령 (Article 21-2)
Reviewed source text includes digital provision exception, disclosure/sample requirements and separate remedies for misdescription/non-performance.
No statement that clicking, checkbox alone or an ambiguous transfer legally eliminates withdrawal. Recheck effective law and final seller disclosure/terms immediately before commerce launch; documents are engineering requirements, not a legal opinion.

## Security acceptance
Cross-account access rejected; refunded/unpaid capability refused; forged receipt cannot change payment; non-admin actions denied; no PII in analytics; logout invalidates sensitive flows according to session policy.
Document vulnerability reporting privately through a configured owner contact before launch; do not put real vulnerabilities or personal records in public issues.

## Personal data inventory (PRIV-01, 2026-12-11)
Sources:
- **[code]** verified in this repository.
- **[provider source]** read in Supabase Auth's public source (`supabase/auth`: `internal/api/provider/google.go` at commit 5e372a96c0, 2026-09-02, and `internal/tokens/service.go`).
- **[provider, not verified]** provider behaviour as documented or expected, but not inspected on the live project. No live data was read for this inventory.

**Columns used below:** R = received by coconenne's servers; P = persisted (where); D = displayed or sent to the browser; M = managed by a provider outside the app's code.

### Google sign-in
- **Scopes:** the app passes no extra scopes (`signInWithOAuth({ provider: 'google' })` [code]). Supabase Auth always requests Google's `email` and `profile` scopes and can only *add* scopes, never remove these [provider source]. `profile` is also what provides the name. So Google returns at least the account id (`sub`), name, profile-photo URL, email and email-verified flag.
- **What Supabase stores:** from Google's userinfo it stores `iss`, `sub`, `provider_id`, `name`, `full_name`, `picture`, `avatar_url`, `email` and `email_verified` as the user's metadata (`auth.users.raw_user_meta_data`) and identity data (`auth.identities`) [provider source].
- **Google password:** never passes through coconenne or Supabase. The user authenticates on Google's own pages, and coconenne receives only a one-time code that Supabase exchanges (PKCE) [code].

### Supabase Auth (M, in the Supabase project)
- `auth.users`: id, email, created and last-sign-in times, providers, and the user metadata above, including the photo fields.
- `auth.identities`: the Google account id and the identity data above.
- `auth.sessions` and `auth.refresh_tokens`: active sessions. Supabase's schema also records user agent and IP for sessions [provider, not verified].
- `auth.flow_state`: PKCE state for sign-ins in progress.
- `auth.audit_log_entries`: auth events [provider, not verified].
- **Access tokens** (JWTs) embed `email`, `user_metadata` (photo fields included), `session_id`, `amr` and `app_metadata` [provider source].
- **Retention and deletion are provider-managed.** Stopping the app's use of the photo does **not** remove it from Supabase: the metadata is written from Google at sign-in.

### Cookies in the browser (all HttpOnly, SameSite=Lax, Secure on https)
- `sb-<ref>-auth-token` (possibly chunked, `.0`, `.1`, …): the Supabase session JSON. It holds the access token (with the metadata above, photo URL included), the refresh token and the user object. HttpOnly means page scripts cannot read it, but it is stored in the browser and sent with every request to coconenne.net [code + provider source].
- `sb-<ref>-auth-token-code-verifier` and the flow variants: the PKCE verifier while a sign-in is in progress.
- `cn_auth_next`: the return path (`/auth/callback` only, 10 minutes) [code].
- No advertising scripts, and no cookies, localStorage or sessionStorage written by the app [code]. **Visitor analytics (Umami, DEC-050) exists in code but is off by default**; see “Visitor analytics” below. When on, the tracker sets no cookie and only reads two localStorage flags that take a browser out (`umami.disabled`, and `cn-visit-count`, which only Studio writes, in the operator's browser).

### Received and used by the app (R, server side) [code]
- `getSession()` verifies the token and calls `getUser()`, so the server receives the full user record, photo fields included, on every signed-in request.
- `viewerFromUser()` keeps only **id, name and email**. Since DEC-042 no photo field is read.

### Displayed and sent to the browser (D) [code]
- **Header account menu:** name and email; the avatar is the first letter of the name, or of the email if there is no name. The photo URL, Google account id, user id and tokens are not in rendered HTML or RSC payloads; browser test AUTH-01/T18 checks this against Google-shaped synthetic metadata.
- **`/library`:** the name (or email) as the page label, plus the user's own orders, payment state and receipt counts.
- **Admin pages:** order and product data keyed by ids; payment confirmation takes an operator-entered reference.

### Application tables (P, Supabase Postgres) [code]
- `profiles`: user id and `display_name`, copied once from Google's `full_name` or `name` at sign-up by a trigger, and not updated afterwards. It is deleted with the auth user (cascade).
- `orders`: user id, product, asset version, title and price snapshot, status, refund reason (`change`/`remedy`), and created, paid, first-receipt and refund-request times. `on delete restrict` blocks deleting a user who has orders.
- `payment_confirmations`: order, amount, confirming operator id, time and `evidence_ref`. This is **free text up to 200 characters entered by the operator**: it could end up holding a payer name or bank memo, so an owner rule is needed.
- `order_payments` (migration 7, DEC-052): per order, the **depositor name the customer typed**, the amount, and a copy of the chosen bank, account number and account holder. Immutable; readable only by the order's owner and operators. `orders.transfer_reported_at` records when the customer pressed “입금했습니다”.
- `private.payment_accounts` (migration 7): the seller's receiving accounts (bank, number, holder). Not reachable through the API; operators read and change them only through MFA-checked functions. Audit rows keep the account id and changed field names, never the number or holder.
- `consent_records`: user, order, document, kind, body hash and session id at the time of acknowledgement.
- `download_attempts`: order, user, session id, asset, state, created, expires and received times, and byte length.
- `audit_events`: actor id, kind and JSON detail (ids, statuses, reasons).
- `notification_outbox`: order and kind only. There is no phone number or message content.
- `admin_grants`: user id, `granted_by` label and times.
- `asset_verifications`: the operator id.
- No address, phone number, date of birth or payment-card data is stored.

### Hosting and storage logs (M) [provider, not verified]
- **Vercel:** request logs (IP, user agent, path and query, such as `?next=` or `?error=`, status and time) and function logs. The app logs only a products-query error message, with no personal data [code]. Retention depends on the Vercel plan.
- **Supabase:** API, Auth and Storage logs (IP, user agent, path and time). Free-workbook downloads go straight from the public `free-workbooks` bucket, so Supabase (not coconenne) sees those requests without a login. Paid downloads use 60-second signed URLs after `begin_download`.
- **Google:** records that the user signed in to coconenne and lists it in the user's third-party connections.

### Visitor analytics (Umami; code ready, collection OFF until the owner enables it) [code + Umami docs]
- **Who:** Umami Cloud, Hobby plan (DEC-051; US or EU region, chosen once). Not active in production; no account exists yet.
- **Received by Umami (only on public catalog pages):** IP address and User-Agent of the request (used to derive the session hash and country; Umami says the IP is not stored as a field but may appear in operational/security logs), page URL as origin + path, screen size, browser language, external referrer origin on arrival, `free_pdf_click` with `top`/`bottom`.
- **Stored by Umami:** session (hash with a monthly-rotating salt), visit, pageview and event rows; derived country/region/city, browser, OS, device. Retention on Hobby: 6 months.
- **Never sent (enforced and tested):** query strings, hashes, page titles, names, emails, user/order ids, tokens, form values; anything from `/studio`, `/demo`, `/login`, `/auth`, `/library`, `/orders`, `/api`. No identify, no cross-device linking, no session replay, no performance/error capture, no cookies.
- **Read back:** on Hobby only by the owner in Umami's own dashboard (Umami login). Studio shows configuration status and a link, no figures, and makes no Umami requests. (A future API mode would read aggregates server-side with a secret key, only for the verified Studio operator.)
- **Accuracy:** visitors and countries are estimates (see ANALYTICS); VPNs and shared IPs mislead country; it is not a customer count.
- **Before enabling:** privacy-policy text (section 6 and the provider table), overseas-transfer review for the chosen region.

### Remaining photo-related items (not done; do not claim otherwise)
- Supabase still stores and refreshes the photo URL in `raw_user_meta_data` and the identity data, and it travels inside the HttpOnly session cookie.
- Removing it would need changes on the provider side: for example a Supabase Auth hook, or a database cleanup that runs after each sign-in, or an approach Supabase supports for trimming JWT claims. Each needs design and testing, and a one-off cleanup of existing users would be overwritten at the next sign-in.
- No live users were modified.

### Closure and retention (DEC-102, DEC-104; not in production)
- Closing an account deletes the profile name and removes email, name, Google id, factors and sessions in Supabase Auth (soft delete; the opaque id stays for order records). An address is kept apart only when a transaction exists.
- Tokens issued before the closure are refused by every customer function and by row-level security, so an access token that has not expired yet opens nothing. A signed file URL already handed out works for at most 60 seconds.
- A download still running when the account closes can finish, but its receipt can no longer be verified.
- Not verified: how long Supabase keeps Auth audit entries, logs and backups; processing countries of the notification and mailbox providers; Vercel plan terms.

### Providers: what was confirmed and what was not (public documents read 2026-12-27)
- **Supabase:** the primary database and its backups stay in the project's region, which cannot be changed later; system logs, telemetry and support records may be processed elsewhere. Staff access is limited to people with a business need. The region of this project and its Auth audit-log setting are visible only in the dashboard: **not verified**.
- **Vercel:** the Terms limit the Hobby plan to personal or non-commercial use; runtime logs are kept one hour (Hobby) or one day (Pro). The documented log fields do not list the visitor's IP address, and do not say that it is absent.
- **Telegram:** an order notice carries no customer name or contact (see Operator notifications).
- **Paddle:** the seller to buyers outside the United States and Canada is Paddle.com Market Limited (England and Wales); Korea is not named. Its data processing addendum calls the store the controller and Paddle the processor; Paddle's own privacy notice covers its use of buyer data. The store sends the order id and number, the product title and the price, never a name or an e-mail.
- The privacy policy must name the recipients, countries and retention once card payment is offered.

### Owner inputs still needed (see the draft privacy policy)
- Business identity, the privacy officer and a contact channel.
- Retention period for each record type, after checking the applicable law.
- Supabase project region and Vercel function region (for overseas-transfer disclosure), and the legal classification of each provider (processor, overseas transfer).
- Account closure: built (DEC-102), switched off, and not in production. In production today there is no self-service closure.
- A rule for `evidence_ref` and payer labels, and a retention period for depositor names in `order_payments`.
- Log retention settings, the effective date, and legal review.
- Visitor analytics: Umami Cloud Hobby is chosen; still needed: region (US/EU), privacy wording, and when to enable it.

