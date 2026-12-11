# Documentation validation
2026-12-06. Initial package only.
## Actual checks
- 22 nonempty Markdown files.
- Relative Markdown links resolved against complete package: PASS, no missing target.
- FR-01 through FR-12 present in acceptance matrix: PASS.
- Proposed architecture/login/design not represented as owner-approved.
- No production credentials, customer records, bank numbers or paid PDFs included.
Remote path inventory and key-file readback checked after sequential writes.
## Not verified
Application build/tests/browser layout/transaction races/provider delivery/real analytics/production deployment: NOT RUN / NOT IMPLEMENTED.
Local clone synchronization: blocked by session filesystem write permissions.
Legal compliance not certified; final terms/current requirements to be verified at launch.

## 2026-12-11 application update
Application checks for the Supabase/Google foundation are recorded in [HANDOFF](HANDOFF.md). Live Supabase, Google OAuth, Vercel deployment, provider delivery and real analytics remain NOT RUN. The 2026-12-06 "local clone synchronization blocked" note is historical; later sessions had local write access.

## Studio throttle on real PostgreSQL (opt-in, session 15)
`pnpm test:postgres` runs `tests/postgres/studio-throttle.mjs`. PGlite has a single connection, so this script is the check that simultaneous MFA attempts from separate connections can't get past the 5-per-15-minutes limit. It also checks that the API roles can't record or reset attempts.
- **Disposable cluster only.** Connection settings come from the standard libpq variables. `PGHOST` must be a Unix-socket directory or a loopback address. The script refuses any cluster that already has `anon`, `authenticated` or `service_role`, and it never connects to Supabase. It creates its own database and roles, and drops both at the end.
- **Example with a local PostgreSQL 17 install** (paths are yours):
  ```sh
  initdb -D <scratch>/data -U postgres -A trust
  mkdir -m 700 <scratch>/sock
  pg_ctl -D <scratch>/data -l <scratch>/server.log -w -o "-c listen_addresses='' -k <scratch>/sock" start
  PGHOST=<scratch>/sock PGUSER=postgres pnpm test:postgres
  pg_ctl -D <scratch>/data -m fast -w stop
  ```
- **Result on 2026-12-11** (PostgreSQL 17.12, read committed, 25 connections), with the secret-key-only attempt function:
  - 10 rounds with no throttle row yet, and 10 from an expired window. Every round allowed exactly 5 attempts (numbers 1–5) and counted all 25.
  - A second attempt waited on the first attempt's row lock, then counted as attempt 2.
  - A committed attempt survived a later failed registration.
  - An attempt inside a transaction its caller rolls back isn't kept (the documented boundary).
  - The run was repeated to confirm cleanup. The script refused a non-local host and a cluster that already had an `anon` role.
