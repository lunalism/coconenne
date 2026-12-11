# Security, privacy and consumer policy
## Current boundary
Application code plus documentation; not deployed. Remote inspection on 2026-12-06 showed Public visibility, even though Private had been recommended earlier. Visibility was not changed. Treat all Git content as public. No secrets, account details, paid PDFs, production screenshots or customer lists may be committed. `.env*` files are ignored except `.env.example`, which holds names only.

## Identity and authorization
Owner decision DEC-025: Google is the only customer login, through Supabase Auth (OAuth with PKCE). Implementation (DEC-026):
- Auth cookies are HttpOnly, SameSite=Lax, Secure on https origins; no tokens in URLs or analytics. The OAuth `redirectTo` uses the configured `COCONENNE_SITE_URL`, never request headers. Post-login `next` is limited to an allowlist of relative paths.
- Every protected page, server action and route handler verifies the session server-side: signed JWT, Google OAuth claims, and an Auth-server `getUser()` check so signed-out or revoked sessions fail immediately. The database repeats the Google check in `private.require_user()` because the Data API is reachable with the publishable key.
- Ownership is enforced by RLS and by the SQL functions. Download attempts are bound to the issuing Supabase session.
- Operator role is an explicit `admin_grants` row by user UUID, written only from the SQL editor or with the service role, never from email text, client input or an unlisted URL. Admin functions re-check it in SQL.
- Logout is a same-origin POST that revokes the current session and clears cookies. Server actions use Next.js origin checks; route handlers that change state check `Origin`.
- Known gaps (DEC-030): the Data API accepts an unexpired access token after logout until it expires; admin AAL2/MFA is not enforced (use Google 2-Step Verification); no rate limiting beyond Supabase's defaults; no reauthentication for exports (no exports exist yet). Audit staff access and changes without logging secrets.

## Assets and operations
Paid files private, no permanent public links, tokens scoped and short-lived, hash tokens at rest, no listing privilege. Implemented: private `paid-workbooks` bucket with no storage policies; `/api/downloads` reads with the secret key only after `begin_download` authorizes the attempt, checks size and SHA-256, and streams bytes without exposing a storage URL.
Validate file type/size, upload role and version provenance. Redact access logs/query tokens; backup restoration exercise.
Rate limit receipt/API/login and abuse-prone sample endpoints; logs sufficient for debugging without unnecessary identity collection.
CSV exports neutralize spreadsheet-formula cells; names and emails do not become executable content.

## Data minimization
Collect the Google account email for access (kept in Supabase Auth, not copied into app tables); name/payer label for actual reconciliation needs; phone only for configured Alimtalk purpose. No address/date of birth for a PDF without a concrete need.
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
