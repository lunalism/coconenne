# Vendored test fixture: Umami tracker

`umami-script.js` is the unmodified Umami Cloud tracker, downloaded on 2026-12-11 from
`https://cloud.umami.is/script.js` (9,490 bytes, SHA-256
`417a0b92f86899cb94acadcfabc431f1dbff2cb8d2b131f029580e3fd26713dd`). Licence: MIT,
Umami Software, Inc. (`UMAMI-LICENSE.txt`, from the umami-software/umami repository).

It is used only by the browser tests, served by `tests/support/mock-supabase.mjs` at
`/umami/script.js`, so the site's before-send filter and page allowlist are exercised against the
real tracker's payloads. The app never serves this file; production loads the tracker from the URL
in `UMAMI_SCRIPT_URL`. Re-download and update the hash when the tracker changes.
