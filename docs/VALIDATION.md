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

## 2026-12-12 operator Telegram notifications (session 29)
Mocked Telegram only: unit tests with a fake `fetch` (NOTIFY-UNIT-01…05), PGlite SQL (NOTIFY-01, migration 8 state check, STUDIO-06 privileges, `verify.sql`), and browser tests against a loopback Telegram stand-in (NOTIFY-01 on 3277 with synthetic settings, NOTIFY-02 on 3278 without settings). Results in HANDOFF session 29. `tests/postgres/studio-throttle.mjs` gained section H (25 simultaneous notices → 1 outbox row; 25 claims → 1; 25 outcomes → 1; 25 operator retries → 1 requeue; 25 claims → attempt 2; plus 0 claims during an active lease or after a failure, repeat notices after the claim → still 1 row, stale outcome refused); **passed 2026-12-12** on PostgreSQL 17.12, socket only (HANDOFF session 29). No real Telegram message, live SQL or deployment.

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

## Telegram setup helper (mocked, session 29)
`python3 -I tests/python/telegram_setup_test.py` (Python 3.9+, stdlib only, the HTTP opener is replaced; no network): `--test-send` sends exactly one plain-text message only after `SEND`; cancels on anything else; timeout, dropped connection, 5xx, unreadable answer and Ctrl-C during the send are reported as uncertain with no retry; 400/403/429, `ok: false` and DNS failure as not sent; bad token/chat inputs and failed getMe/getChat make no send; no token, secret part, full chat ID, API URL, API description or raw response in the output; redirects refused; the default mode still never sends. Result 2026-12-12: 12/12.

## Seller and support settings (session 30, DEC-059)
- Unit `tests/seller.test.ts` SELLER-UNIT-01…05: canonical formatting (business number, phone groupings), validation identical to SQL (lengths in characters, Korean formats, email, control/invisible characters), form parsing (unset stays unset), public filter (known valid fields only), mailto/tel builders refuse injection, settings path and safe return.
- Database (PGlite) SELLER-01: empty public row; table unreachable for every API role; anon/customer/aal1-operator refused; save → display fields public, audit field names only; identical save no-op; stale refused; optional set/clear; 26 invalid values and 7 wrong shapes refused with nothing saved; table checks hold for direct writes; Korean formats accepted; products, notices, consent records, orders, payment snapshots, accounts and the outbox byte-for-byte unchanged. State checks before/after migration 9; `verify.sql` 59 values; STUDIO-06 privileges.
- Browser SELLER-01 on the 3277 mock (synthetic values only); real PostgreSQL section I (25 simultaneous saves → 1). Results 2026-12-12: unit/database 96/96, browser 26/26, `test:postgres` A–I pass.
