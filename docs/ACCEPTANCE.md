# Acceptance and release evidence
These are release scenarios. See [HANDOFF](HANDOFF.md) for the prototype checks that actually ran and the remaining coverage.

| Test | Requirement | Given / When / Then |
|---|---|---|
| T01 | FR-01 | At 360px and desktop, visitor can find product/sample and read content without horizontal overflow |
| T02 | FR-02 | Anonymous library request requires sign-in; verified customer sees only owned records |
| T03 | FR-03 | Client submits altered price or “paid” flag; server ignores price/flag and keeps awaiting payment |
| T04 | FR-03/04 | Operator confirms same order concurrently/retries; one confirmation, entitlement and ready outbox event |
| T05 | FR-04 | Message provider fails; paid library stays accessible, retry safe, UI does not claim delivered |
| T06 | FR-05 | Client receives exact full bytes/digest and valid receipt ack; one verified count, first success timestamp set once |
| T07 | FR-05/06 | Click only / URL only / mid-transfer disconnect; no success, no automatic forfeiture |
| T08 | FR-05 | Same receipt replayed and duplicate network ranges; no second count |
| T09 | FR-06 | Refund request wins lock before download start; capability denied, access suspended |
| T10 | FR-06 | Download active during refund; no simultaneous refund finalization/access grant contradiction |
| T11 | FR-06 | Completed actual refund; ledger updated, access revoked, old unexpired URL handling verified |
| T12 | FR-07 | Customer sends admin action or alters role; 403, no mutation |
| T13 | FR-08 | Fixture graph totals match ledger/table/CSV; duplicate events excluded |
| T14 | FR-08 | No events / blocked analytics / API failure; show no-data/partial/error distinctly, no fake numbers |
| T15 | FR-08 | Equal cohort funnel and Korea midnight boundaries; correct denominator and window |
| T16 | FR-09/FR-10 | Product file changed; new asset version/hash and explicit correction policy, old purchase not silently replaced |
| T17 | FR-01 | Keyboard focus, semantic forms, dialog focus return, readable contrast and table alternative to charts |
| T18 | FR-11 | Google OAuth: forged or replayed code and PKCE verifier mismatch rejected, arbitrary `next` redirect ignored, non-Google session refused, logout revokes the session and replayed cookies fail, rate limits configured |
| T19 | FR-12 | Staging notifications use fake recipient/provider; no accidental live send. Operator Telegram (DEC-058): sends only on Vercel Production; tests use a loopback stand-in (NOTIFY-01/02, NOTIFY-UNIT-01) |
| T22 | FR-04/FR-07 | Customer presses “입금했습니다” (repeatedly, concurrently, provider down or slow, settings missing): notice recorded once, at most one operator message per attempt, customer never told it was delivered, operator sees state and can retry; Telegram button opens the exact order only after login + MFA (NOTIFY-01/02, NOTIFY-01 SQL, `test:postgres` H) |
| T20 | FR-08 | No self-selected design-preview clicks reported as a randomized experiment (no E/F/G experiment planned, DEC-024) |
| T21 | FR-06 | Defective/misdescribed delivered product retains support/refund review path |
| T23 | FR-06/FR-12 | Seller and support details (DEC-059): edited only by a fully authorized operator; only saved values are public (footer, purchase, order page); unset stays unset; invalid, stale and failed saves change nothing; saving never publishes products, activates notices, changes prices/accounts or rewrites order and consent snapshots; audit holds field names only; the site works when the details are unavailable. Tests: SELLER-UNIT-01…05, database SELLER-01 and the migration 9 state checks, browser SELLER-01, `test:postgres` I |
| T26 | FR-06/FR-12 | Ready-made notices (DEC-062): templates load into the editor only (no save, no activation), never replace edited text without confirmation, suggest an unused id, and are never shown to customers unless saved and activated; customers and Studio's preview show identical markup; plain text only. Tests: TEMPLATE-01…05, NOTICE-UNIT-05, database NOTICE-02, browser NOTICE-02 |
| T30 | FR-01 | CSV import in bulk registration (DEC-068): RFC 4180 parsing (BOM, quotes, commas, multiline), manifest columns, blank price unset, months only from the CSV, `aqua_2027` only a colour; malformed, invalid, unknown-category and duplicate rows reported with line numbers and not imported; files linked only by exact name in either order and unconfirmed; re-import adds no rows and never replaces operator edits silently (differences offered); nothing reserved before saving; lost-response retry creates no duplicate; 360 px. Selection (session 43): picks accumulate across folders; repeats skipped (name, size, time and SHA-256); same-name different files flagged, confirmation reset, saving blocked; removals name affected rows and ask first; cancel changes nothing; edits and confirmations kept; a 55-file, 11-folder selection prepares all 55 rows. Tests: unit `tests/csv-import.test.ts` (incl. SELECT-01/02), browser PRODUCT-04 and PRODUCT-05 |
| T29 | FR-01/FR-06 | Diary catalog (DEC-067): the 55 real diary names give complete suggestions without warnings; `aqua_2027` never sets a year; ambiguous names stay blank; operator edits kept; `/diaries` filters by duration, format, year and colour; product pages never state page dimensions (series note only in the static introductions); homepage diary section with an honest preparation state and published diaries from the catalog; 360 px and desktop. Tests: unit `tests/diary.test.ts`, browser DIARY-03 |
| T28 | FR-07/FR-09 | Refund ordering on the original-file download flow (DEC-066): a refund committed before a download is authorised prevents any issue; a refund committed during an unverified transfer keeps the later receipt unverified and blocks new transfers and unstarted attempts; a verified receipt committed first refuses change of mind but accepts remedy requests; attempts carry the registered source asset's exact size and SHA-256. Tests: database REFUND-ORDER-01, PostgreSQL K4 |
| T25 | FR-04/FR-09 | Payment deadline and refunds (DEC-061): the deadline is `created_at + 24 h` in UTC, shown in Asia/Seoul; unpaid orders without a notice are cancelled at (not before) it by the scheduler with no visit, once, and inline by any function touching them; a notice before the deadline holds the order for the operator, at/after it is refused; confirmation and expiry race to one outcome; a deposit after cancellation is recorded, never discarded, and opens downloads only when the operator reopens the order; issued, interrupted, failed, ambiguous and in-flight attempts keep change-of-mind refunds, a verified receipt ends them, a refund that wins the lock leaves the in-flight attempt unverified. Tests: DEADLINE-UNIT-01…03, database EXPIRY-01…03, LATE-01, REFUND-01 and the migration 11 checks, browser EXPIRY-01, `test:postgres` K1–K5 |
| T24 | FR-06/FR-12 | Notices (DEC-060): only fully authorized operators draft and activate; drafts are never shown or acceptable; activation is separate and needs the reviewed text hash, the seen active version and an approval note; simultaneous activations leave exactly one active; active/retired texts and consent records never change; customers can re-read the accepted purchase notice on the order page. Tests: NOTICE-UNIT-01…05, database NOTICE-01/02 and the migration 10 state checks, browser NOTICE-01, `test:postgres` J |

## Download spike matrix
Use DOWNLOADS D01–D06 including iPhone Safari, macOS Safari/Chrome, Android Chrome, largest actual PDF and interrupted save stage. Report observed full receipt versus unknowable disk persistence.
No mobile browser pass assumed from desktop.

## Documentation checks
Relative links resolve; FR IDs covered; state terms consistent; proposed defaults not mislabeled owner decisions; source URLs and retrieval date present; no live secrets or real customer fixtures. Record results in HANDOFF.
For app milestones add check command, commit, environment, expected/actual result, artifacts and remaining limitations. Do not list unrun tests as pass.

## Commerce go-live
All P0 ownership, payment, refund/download concurrency and integrity scenarios must pass. Recovery drill and legal/seller/provider setup complete. A failing integrity spike allows storefront preview, not paid sales with claimed verified-download behavior.
