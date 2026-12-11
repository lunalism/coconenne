# Delivery roadmap
## Phase 0 — foundation (done)
Requirements, design options, commerce/download state model, admin graphs, data/security model, acceptance, research, handoff. Outcome: implementable baseline, no app claimed.
## Phase 1 — runnable storefront prototype (done 2026-12-06)
App, typecheck/test/build scripts and deterministic synthetic fixtures. F homepage (confirmed by DEC-024; no E/G comparison routes), product detail, sample and FUMIUNE page; admin/library demo explicitly marked and now isolated under /demo.
Exit: responsive/browser checks with source evidence, no live money or messages.
## Phase 2 — identity and protected library (code implemented 2026-12-11, live setup pending)
Supabase Google login, admin grants, RLS, private storage gateway and download spike. Code and local tests exist; live Supabase/Google/Vercel configuration and the browser matrix remain. Exit: cross-account and full-receipt/failure matrix passes. If integrity protocol fails, resolve before commerce.
## Phase 3 — transaction workflow
Orders, price snapshots, manual receipt confirmation, entitlements, refunds, outbox and audit. Exit: idempotency/race cases pass, staging end-to-end synthetic purchase.
## Phase 4 — administration and analysis
Order/member/product/download views, launch graphs CH-01–07/09, filters, table/CSV, reconciliation. Tracking starts before analysis; no retrospective invented history.
## Phase 5 — operational launch
Seller/domain/provider/account inputs, final copy/assets, current policy review, backups/recovery, notification template, observability. Enable real sale only after acceptance evidence.
## Later
Mature sample cohorts, a design experiment only if newly approved, heatmap/repeat cohorts, card checkout and international planning; FUMIUNE release on its own actual readiness.
