# COCONENNE agent instructions
Read README.md, docs/HANDOFF.md, docs/DECISIONS.md and the relevant feature spec before edits. This is the shared source of instructions for coding agents; CLAUDE.md only points here.

## Scope and autonomy
- Owner authorized initial project documentation and routine implementation choices without repetitive approvals. Complete reversible, authorized work and report concrete results.
- Do not invent approvals. Owner-confirmed (2026-12-11, DEC-024/025): homepage follows variant F of LUNALISM_CD_Hybrids.html (preserve the reviewed layout) until the creator portfolio of DEC-090 is released, which replaces it; Next.js + TypeScript + Mantine + CSS Modules, no shadcn; Vercel hosting; Supabase database/auth/private storage; Google-only customer login. Production URL https://coconenne.net (DEC-036). Catalog (DEC-037/038): 12 paid monthly issues shown as “365일 일본어 바른 글씨 습관 — N월호” (printed cover title 365日の美文字習慣) and the free workbook shown as “하루 한 장, 일본어 손글씨 교정” (printed 大人の美文字練習帳); covers are page 1 and previews are whole interior pages of the verified PDFs; never put a PDF in Git or public assets. Prices, bank, seller and notification details remain explicitly unresolved; never invent a price.
- Do not interpret a launch checklist as a new conversational approval gate. Verify prerequisites; report actual missing inputs.
- No site deployment, pushes, purchases, customer messaging or DNS changes without an explicit owner request.
- The SQLite commerce demo is isolated under /demo (COCONENNE_DEMO=1, loopback only, never on Vercel). Never substitute demo identities or SQLite for Supabase in production paths.
- Follow higher-priority platform permissions. Never circumvent sandbox restrictions.

## Product invariants
- Brand: coconenne / COCONENNE. LUNALISM is the GitHub owner, not the public storefront brand. FUMIUNE is a future multilingual typeface.
- Korean customers first. All visible dates Asia/Seoul; store instants in UTC. Money integer KRW.
- Manual bank-transfer confirmation is authoritative; a buyer's “paid” button is not proof.
- Customer library must authorize every download on the server.
- A click, issued URL, HTTP 200 or server write completion is not proof of saved-file success.
- Count distinct verified full-receipt attempts only. Failed, interrupted and ambiguous attempts do not automatically remove refund eligibility.
- Mandatory consumer remedies remain available after download. Never describe all refunds as impossible.
- Metrics are defined in docs/ANALYTICS.md. Do not fabricate traffic, reviews, sales or conversion claims.

## Engineering
- Prefer a small modular application with transactional database and private object storage over microservices.
- Keep payment, entitlement, refund and download state transitions atomic, idempotent and auditable.
- Never authorize administrators from client input, email text alone or a hidden URL.
- Use server-side secrets. No real customer data, credentials, bank-account details or paid PDFs in Git, public assets, fixtures or logs.
- Use synthetic fixtures clearly labeled; validate authorization and race conditions with meaningful tests.
- Check actual package manifests before quoting runnable commands.
- Preserve source assets; do not replace real covers or font specimens with generated guesses.
- Typography (DEC-039): Pretendard is the interim UI font (official unmodified OFL files plus LICENSE in assets/fonts/pretendard). Change font stacks only through the tokens in app/base.css; keep the Georgia wordmark.
- Record material assumptions and evidence. Update HANDOFF after meaningful work; update DECISIONS when a decision changes.
- No AI Co-Authored-By trailers. Use the owner's configured GitHub noreply author identity; do not invent an email.

## Definition of done
Trace requirement IDs to acceptance checks, report checks actually run, note unverified browser behavior, update TASKS/HANDOFF and identify real operational blockers. Do not claim legal review, production readiness or download integrity without evidence.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
