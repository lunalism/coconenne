# Operations and release runbooks
## Environment facts
Owner reported clone /Volumes/Data/dev/coconenne. Initial session verified repository/main clean with README and .gitignore but local writes were denied. Use GitHub connector for this docs delivery; local clone is not automatically updated.
When back at the Mac: git -C /Volumes/Data/dev/coconenne pull --ff-only
If later local edits exist, inspect status and reconcile normally; never reset/overwrite to force synchronization.
Documentation creation is not web deployment. No runtime commands exist yet.

## Before real sale (missing inputs, not repeated approval requests)
- Actual seller identity/contact/disclosures and support hours; protected configuration for bank instructions.
- Selected production domain and verified DNS control. Existing lunalism.com is not automatically selected for COCONENNE.
- Actual reviewed catalog, prices, sale-ready PDFs and sample rights; mock covers excluded.
- Email delivery, optional Alimtalk business channel/template/credentials, phone-data policy.
- Selected hosting/database/storage/auth plans and backup/restore, privacy/retention and refund terms.
- Download evidence protocol passes supported-browser matrix; no unsupported “saved successfully” claim.
- Owner administrator MFA/role bootstrap outside public repo.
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
