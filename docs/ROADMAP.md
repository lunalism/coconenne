# Delivery roadmap
## Phase 0 — foundation (current)
Requirements, design options, commerce/download state model, admin graphs, data/security model, acceptance, research, handoff. Outcome: implementable baseline, no app claimed.
## Phase 1 — runnable storefront prototype
Select current maintained framework/provider candidates in a short ADR; create app, lint/typecheck/test/build scripts and deterministic synthetic fixtures. Implement F default plus E/G comparison, real catalog schema, product detail, sample and FUMIUNE page; admin/library mock explicitly marked.
Exit: responsive/browser checks with source evidence, no live money or messages.
## Phase 2 — identity and protected library
Verified login, owner role, private storage and download spike. Exit: cross-account and full-receipt/failure matrix passes. If integrity protocol fails, resolve before commerce.
## Phase 3 — transaction workflow
Orders, price snapshots, manual receipt confirmation, entitlements, refunds, outbox and audit. Exit: idempotency/race cases pass, staging end-to-end synthetic purchase.
## Phase 4 — administration and analysis
Order/member/product/download views, launch graphs CH-01–07/09, filters, table/CSV, reconciliation. Tracking starts before analysis; no retrospective invented history.
## Phase 5 — operational launch
Seller/domain/provider/account inputs, final copy/assets, current policy review, backups/recovery, notification template, observability. Enable real sale only after acceptance evidence.
## Later
Mature sample cohorts and E/F/G experiment, heatmap/repeat cohorts, card checkout and international planning; FUMIUNE release on its own actual readiness.
