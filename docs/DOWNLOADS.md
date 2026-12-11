# Download receipt, counting and evidence
## Critical limitation
A regular website cannot prove the user permanently saved a file to their local disk. A button click, signed-link issue, HTTP status or completed server write cannot alone prove client receipt.
Owner requires successful download, not attempts. Before release, validate a full-receipt protocol; do not silently redefine “success” as link issuance.

## MVP protocol (implemented in demo and production code; browser spike still required)
Production: `POST /api/downloads` with `issue_download` / `begin_download` / `finish_download` (ARCHITECTURE). The capability is the attempt id bound to the Supabase session. After `begin_download`, the server returns a 60-second signed Storage URL; the browser fetches the private object directly (Vercel Function responses are capped at 4.5 MB), hashes it and acknowledges. The transfer lease is 120 s + size at 128 KiB/s (max 30 min). Stored objects are verified server-side before publishing. An issued signed URL cannot be revoked and lives at most 60 s; a refund request still turns a later acknowledgement into ambiguous.
1. Authenticated POST creates a unique download attempt after server-side ownership/payment/entitlement/refund checks.
2. Persist product asset_version, expected byte length and SHA-256 digest; issue a short-lived scoped transfer capability. Paid object stays private.
3. Browser fetches the full resource with identity content encoding. On supported clients compute digest and expected length, then POST receipt acknowledgement bound to session, attempt and nonce.
4. Server verifies expected attempt, nonce, asset metadata and allowed state, records receipt evidence once.
5. Client offers the verified blob for save. Label history as full-file reception confirmed, not disk save proved.
6. Saving may still fail; surface recovery/support. A client acknowledgement is evidence, not a fraud-proof assertion.
7. If browser cannot reliably receive/hash within memory/performance limits, do not mark success automatically: alternative chunk verification/streaming must be independently validated, otherwise ship only a non-selling preview.

## Attempt states
issued → transferring → receipt_verified; terminal alternatives failed, interrupted, expired; ambiguous when server completion has no trustworthy full-receipt confirmation.
A distinct attempt counted at most once. Retry reconnects may reuse one attempt only if protocol is designed/tested for it. Separate deliberate repeat downloads have separate attempt IDs.
Successful count = number of receipt_verified attempts, never access-log row count or total HTTP ranges.

## Refund concurrency contract
Create/refund actions serialize on entitlement/order lock.
- Refund request wins first: deny new transfer capabilities.
- Transfer already active: mark refund pending review until attempt acknowledged or expires; define short bounded lease.
- Expired capability cannot authorize a fresh request. Late or replayed acknowledgement is flagged and reconciled, not used to silently deny refund.
- Stateless storage URLs remain usable until expiry. Prefer authenticated delivery gateway; specify and test ongoing-stream cancellation behavior.
- A stolen URL must not bypass identity binding. No third-party analytics on transfer pages.

## Customer history
Show product, successful count, latest successful receipt time in Asia/Seoul, all attempts with honest state labels. Failures visible but excluded from count.
Admin sees attempt ID, asset version, bytes/digest evidence and audit time; never expose raw token. Preserve timestamps append-only, do not overwrite first_success_at with a retry.

## Release-blocking experiments
D01: real representative largest PDFs on iPhone Safari, macOS Safari/Chrome and Android Chrome.
D02: offline at 10%, 99%, before acknowledgement, after acknowledgement, before save.
D03: duplicate clicks, retry, reload, expired URL, range requests and mismatched digest.
D04: simultaneous refund and download and late acknowledgement.
D05: two customers, a refunded customer and an anonymous caller try each other's transfer.
D06: verify memory, timeout, checksum/version and resumed transfer behavior.
Store browser versions and outcomes in test evidence. Proposed initial signed capability TTL 120s and attempt lease 10m are tuning assumptions, not guarantees.
