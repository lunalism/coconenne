# Local Supabase stack tests

Runs the account closure (DEC-102, migration 19) through the real app against a real Supabase Auth server, PostgREST and
PostgreSQL 17 on this computer. No Docker, no Supabase project, no Google. Synthetic accounts only.

## Run

    pnpm install --frozen-lockfile && pnpm build
    node --test --test-concurrency=1 tests/stack/account-closure.stack.mjs

Takes about 30 seconds after the build. Use a clean checkout: the scripts refuse to start next to a `.env*` file
(other than `.env.example`), because `next start` would load real keys from it.

| Variable | Meaning |
| --- | --- |
| `STACK_PG_BIN` | Folder with PostgreSQL 17's `initdb` and `pg_ctl` |
| `STACK_AUTH_BIN` | The `auth` binary of a supabase/auth release (tested: v2.200.0, darwin-arm64) |
| `STACK_AUTH_MIGRATIONS` | The `migrations` folder of the same release |
| `STACK_POSTGREST_BIN` | The `postgrest` binary (tested: v18.0, macOS arm64) |
| `STACK_POSTGREST_LIBS` | Optional, `:`-separated folders for libraries PostgREST needs (`libpq`, `libbotan-3.14`); on macOS end it with `/usr/lib` |
| `STACK_WORK` | Optional folder for the data directory and logs (default: the system's temporary folder) |
| `STACK_JWT` | `es256` (default, signing keys) or `hs256` (legacy shared secret) |
| `STACK_AUTH_AUDIT=off` | Auth does not write its audit log to the database (the hosted dashboard has the same setting) |
| `STACK_REPO` | Optional: the checkout to test, if this folder is not at `tests/stack` in it |
| `STACK_PG_PORT`, `STACK_AUTH_PORT`, `STACK_REST_PORT`, `STACK_GATEWAY_PORT`, `STACK_GOOGLE_PORT`, `STACK_APP_PORT` | Default 5611, 9611, 3611, 9612, 9613, 3612. The Google port must have four digits |

Every run makes a new data directory (`cn-stack-…`) and a socket folder (`/tmp/cnstk-…`), stops its own processes at the
end and deletes nothing. The path is printed; remove it by hand when the logs are no longer needed.

## Goods registered in Studio

- `STACK_BROWSER=webkit` runs the goods and safety suites as Safari.
- `studio-register.stack.mjs`: one book and many through the registration screen, folders, lost answers, two windows, exact publication, the one list, the dashboard, alignment on four widths.
- `studio-safety.stack.mjs`: publication of exactly what was agreed to, import results as stored, and removal of public pictures, with cut connections.
- `goods.stack.mjs`: scenarios A–H with synthetic PDFs. `COCONENNE_SHOTS=<folder>` also takes the pictures of the owner's manual.
- `originals.stack.mjs`: the same with real PDFs, read only. Skipped unless `COCONENNE_ORIGINALS` (folder) and `COCONENNE_ORIGINALS_LIST` (JSON) are set; `COCONENNE_ORIGINALS_ONLY=ko|en|ja` picks one series.
- Give every run its own copy of the build: pages stored by one run would be seen by the next.

## What is real and what is not

- **Real:** Auth with its own 78 migrations, its Google provider, users, identities, sessions, refresh tokens, TOTP and
  the admin soft delete; PostgREST; the app's production build with its own pages, actions and routes in Chromium. The
  app's migrations run as a `postgres` role that is not a superuser, as on the hosted platform.
- **Google is a local issuer.** Auth has Google's address built in and ignores `GOTRUE_EXTERNAL_GOOGLE_URL`, so
  `stack.mjs` replaces that one constant in a *copy* of the binary with a loopback address of the same length. The code
  that recognises Google's own id_token compares against a second, compiled-in copy, so Auth reads the token with its
  generic OpenID code. The stored profile fields therefore differ a little (`given_name`, `aud` and `exp` instead of
  `full_name` and `avatar_url`).
- **Stubs:** the gateway (API key check and routing), Storage (tables, and a signed URL that serves no file).
- **From Supabase's public scripts, not from a live project:** the roles and grants in `hosted-bootstrap.sql`.

## Payments and policies

    node --test --test-concurrency=1 tests/stack/payments-policies.stack.mjs

Same setup, plus `STACK_PADDLE_PORT` (default 9614). `fake-paddle.mjs` stands in for the payment provider: its API, signed
messages and a window with buttons in place of the provider's script. It proves this site's side only; the provider's own
sandbox is a separate check. The site talks to it through `COCONENNE_PADDLE_TEST_API`, which is ignored on Vercel and
accepts nothing but `http://127.0.0.1`.

## Creative studio

    node --test --test-concurrency=1 tests/stack/creative-studio.stack.mjs

The site as it runs by default (`COCONENNE_SALES_MODE=external`): only the operator signs in, Auth is restarted with
sign-ups off (`GOTRUE_DISABLE_SIGNUP`, the dashboard's "Allow new users to sign up"), and a refused account leaves no row.

`STACK_APP_ENV` (JSON) adds the marks of a host to the app, so that a suite runs as on Vercel or Netlify; see docs/HOSTING.md.
