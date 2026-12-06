# Security, privacy and consumer policy
## Current boundary
Documentation-only repository. Remote inspection on 2026-12-06 showed Public visibility, even though Private had been recommended earlier. Visibility was not changed. Treat all Git content as public. No secrets, account details, paid PDFs, production screenshots or customer lists may be committed.

## Identity and authorization
Proposed verified-email login; token TTL, single use, rate limits and redirect allowlist. Generic success response prevents enumeration.
Secure HttpOnly cookies, SameSite/CSRF defense appropriate to chosen framework; no auth bearer token in analytics/URLs.
Server-side ownership check for every order/library/history/download path. Operator role is explicit grant, not email-domain heuristic. Prefer managed MFA for owner.
Reauthentication for financial/account/export actions. Audit staff access and changes without logging secrets.

## Assets and operations
Paid files private, no permanent public links, tokens scoped and short-lived, hash tokens at rest, no listing privilege.
Validate file type/size, upload role and version provenance. Redact access logs/query tokens; backup restoration exercise.
Rate limit receipt/API/login and abuse-prone sample endpoints; logs sufficient for debugging without unnecessary identity collection.
CSV exports neutralize spreadsheet-formula cells; names and emails do not become executable content.

## Data minimization
Collect email for access; name/payer label for actual reconciliation needs; phone only for configured Alimtalk purpose. No address/date of birth for a PDF without a concrete need.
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
