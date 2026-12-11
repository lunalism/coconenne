# Operations and release runbooks
## Environment facts
Owner clone: /Volumes/Data/dev/coconenne (local writes work in current sessions). Inspect status and reconcile normally; never reset/overwrite to force synchronization.
Runtime commands are in README and package.json (`pnpm dev`, `pnpm build`, `pnpm test`, `pnpm test:browser`). Hosting is Vercel and data/auth/storage is Supabase (DEC-025); external setup steps are in [SUPABASE_SETUP](SUPABASE_SETUP.md). Building or testing is not deployment; deploy only on owner request.
The local demo (`COCONENNE_DEMO=1`, `/demo`) is for synthetic walkthroughs only and must never be enabled on a hosted environment.

## Before real sale (missing inputs, not repeated approval requests)
- Actual seller identity/contact/disclosures and support hours; protected configuration for bank instructions.
- Production domain: https://coconenne.net (DEC-036). Vercel showed valid DNS configuration for coconenne.net and www.coconenne.net (owner report, 2026-12-11). Existing lunalism.com is unchanged.
- Actual reviewed catalog, prices, sale-ready PDFs and sample rights; mock covers excluded.
- Email delivery, optional Alimtalk business channel/template/credentials, phone-data policy.
- Supabase and Vercel plans/regions, Google OAuth consent screen, backup/restore, privacy/retention and refund terms (providers chosen in DEC-025; accounts not yet configured).
- Download evidence protocol passes supported-browser matrix; no unsupported “saved successfully” claim.
- Owner administrator role bootstrap via SQL (`admin_grants`, see SUPABASE_SETUP) and Google 2-Step Verification on the operator account.
No paid service signup, DNS update, account creation, live refund or customer message is performed by docs bootstrap.

## Daily bank reconciliation
Compare bank statement with pending orders; investigate mismatches. Confirm exact order once. Check outbox failures and verify customer library status. Record private bank evidence reference, never full statement in public Git.

## Refund handling
Classify pre-receipt/simple-change-of-mind versus required-remedy case. Suspend new delivery under lock. Resolve active/ambiguous attempts without assumptions. Execute bank refund in authorized banking workflow, then confirm actual settlement reference and revoke entitlement. An application status update is not a money transfer.

## Incident runbook
Wrong entitlement: suspend affected access, preserve audit, assess delivered bytes and notify through approved support workflow.
Duplicate confirmation: database idempotency should prevent; reconcile ledger, never delete financial history.
Leaked paid URL: revoke capability where possible, rotate affected credentials if compromised, stop generation, inspect privacy-safe logs.
Provider outage: library remains available, queue retries, avoid message storms.
Analytics outage: show stale/partial labels; do not repair by fabricating client events.
Restore test: restore DB and asset metadata into isolated environment; verify grants, ledger totals, private file versions and outbox replay without sending messages.

## Reporting
Use actual confirmed receipt/refund ledger; CSV defaults aggregate. Audit identifiable exports. Show Korea time in operator screens and UTC in raw infrastructure evidence with explicit label.
