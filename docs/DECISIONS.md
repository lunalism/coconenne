# Decision register
2026-12-06. “Owner” records explicit user direction. “Proposed” is autonomous draft work and may change without pretending prior approval.

| ID | Status | Decision / consequence |
|---|---|---|
| DEC-001 | Owner | Business/public brand coconenne; GitHub lunalism/coconenne; do not expose LUNALISM as store brand by default |
| DEC-002 | Owner | Korean market first; Japanese handwriting PDFs first, FUMIUNE later |
| DEC-003 | Owner | Initial payment bank transfer; manually confirmed, no card PG yet |
| DEC-004 | Owner direction | Ready notification via Alimtalk considered; provider and live configuration not chosen |
| DEC-005 | Owner | Customer library supports repeat download, count and timestamp history |
| DEC-006 | Owner | Only successful download counts; click/attempt insufficient |
| DEC-007 | Owner + legal constraint | Before success allow refund; after success simple-change-of-mind restriction, statutory exceptions retained |
| DEC-008 | Owner | Private administrator workspace for sales/click/member/download management |
| DEC-009 | Owner | Dashboard must include analytical graphs, filters and drilldown |
| DEC-010 | Owner | Produce initial docs without repeated permission questions; research actual available documentation |
| DEC-011 | Proposed | Email verification login; no password default |
| DEC-012 | Proposed | F balanced C/D hybrid as prototype default; E and G remain options; final design unresolved |
| DEC-013 | Proposed | Modular server-backed TypeScript app + relational DB + private object storage + outbox |
| DEC-014 | Open | Hosting, auth, storage, production database, domain, prices, bank, seller and support details. Framework resolved in DEC-019. |
| DEC-015 | Technical limitation | Browser full receipt can be evidenced, local permanent save cannot be guaranteed; implementation spike mandatory |
| DEC-016 | Observed | Repository Public, not changed; local clone readable but session cannot write it |
| DEC-017 | Proposed | Verified receipt protocol/digest and transaction coordination; no automatic refund denial on ambiguity |
| DEC-018 | Deferred | Card PG, overseas sales, font sale, automation of bank settlement |

| DEC-019 | Owner + implementation | Next.js App Router 16.5.0, React/React DOM 19.3.1, Mantine Core/Hooks 9.9.0, CSS Modules and TypeScript 5.9.3. Node.js 24.22.3 and pnpm 11.25.0 verified locally. Use Mantine for controls and the theme, with CSS Modules for page layout. No shadcn. |
| DEC-020 | Prototype | Concept F is the provisional storefront. Cover art and PDF contents are labeled synthetic placeholders. The design decision and production catalog are open. |
| DEC-021 | Prototype | Local SQLite via Node, opaque cookie sessions, file-backed local operator key, synthetic PDF generation and a mock outbox. No production provider selected. |
| DEC-022 | Prototype | Receipt lease is 120 seconds. Require the authenticated session, hashed full body and exact byte length. A refund request suspends access immediately; a later acknowledgement of an in-flight transfer is ambiguous. Refund settlement is outside this demo. |

| DEC-023 | Owner + implementation | Use the supplied LUNALISM_CD_Hybrids.html F variant as the prototype homepage visual reference. Apply coconenne branding, use the existing synthetic catalog and app routes, and omit the reference file’s design comparison toolbar. |

## Changes
Append new decisions with rationale, evidence and affected docs. Do not erase historical owner intent. If a technical constraint prevents intent, record the tradeoff and a concrete reviewable solution.
No production credentials, domains or legal commitments were authorized by the documentation task.


### Compatibility and follow-up

Next.js declares Node.js >=20.9 and supports React 19. Mantine 9.9.0 declares React and React DOM ^19.2.0 and matching Hooks 9.9.0. Node 24 supplies SQLite and native TypeScript stripping for the store tests. The standalone Node distribution was needed on this Mac for Next.js native SWC. The app-bundled Node rejected the native module due to different signing teams. Build and type checks exercise the pinned combination. [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) · [Mantine App Router setup](https://mantine.dev/guides/next/) · [Mantine package metadata](https://registry.npmjs.org/@mantine%2fcore/9.9.0)

Provider evaluation remains open. Compare a Node container with managed Next hosting for runtime and delivery limits, then compare managed Postgres, private object storage with an authenticated gateway, and email-verification auth options. Evaluate cost, residency, backups, session revocation, transfer timeouts and larger-file behavior before selecting providers.
