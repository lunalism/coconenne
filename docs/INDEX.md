# Documentation map
Updated 2026-12-11, Asia/Seoul. The repository contains the storefront, the Supabase/Google foundation (not yet connected to live services) and an isolated local demo.

| Document | Canonical responsibility |
|---|---|
| [PRD](PRD.md) | Requirements and product scope |
| [DESIGN](DESIGN.md) | Routes, screen behavior and C/D hybrid concepts |
| [COMMERCE](COMMERCE.md) | Order, payment, refunds and notifications |
| [PAYMENTS](PAYMENTS.md) | Card and wallet payments: flow, switches, test keys, limits |
| [DOWNLOADS](DOWNLOADS.md) | Receipt evidence, counting and concurrency |
| [ADMIN](ADMIN.md) | Operator screens, permissions and reports |
| [ANALYTICS](ANALYTICS.md) | Graph catalog, metric definitions and event contracts |
| [ARCHITECTURE](ARCHITECTURE.md) | Stack, routes, trust boundaries and database contracts |
| [SEO](SEO.md) | Search indexing switch, robots.txt, sitemaps, canonical/hreflang policy, sharing metadata, domains |
| [BRAND_ICONS](BRAND_ICONS.md) | Official “c.” icon files and social cards, and how to regenerate them |
| [SUPABASE_SETUP](SUPABASE_SETUP.md) | External Supabase, Google OAuth and Vercel setup steps |
| [HOSTING](HOSTING.md) | One code on Vercel and Netlify: which deployment is the real site, settings, moving |
| [IMAGES](IMAGES.md) | Product pictures: sizes, direct storage delivery, upload tool, way back |
| [RELEASE_36_38](RELEASE_36_38.md) | Migrations 36 to 38: purpose, order, effect, way back |
| [DATA_MODEL](DATA_MODEL.md) | Entities and constraints |
| [SECURITY_PRIVACY](SECURITY_PRIVACY.md) | Identity, privacy and asset protection; personal data inventory |
| [PRIVACY_POLICY_DRAFT](PRIVACY_POLICY_DRAFT.md) | Earlier Korean privacy-policy draft, replaced by `lib/policies/privacy.ts` (DEC-100) |
| [PURCHASE_NOTICE_DRAFT](PURCHASE_NOTICE_DRAFT.md) | Korean purchase and download notice drafts with owner inputs marked (not for publication, not legal review) |
| [ACCEPTANCE](ACCEPTANCE.md) | Executable-scenario targets and release evidence |
| [ROADMAP](ROADMAP.md) | Delivery phases |
| [TASKS](TASKS.md) | Work queue and dependencies |
| [DECISIONS](DECISIONS.md) | Owner decisions versus proposed defaults |
| [OPERATIONS](OPERATIONS.md) | Store runbooks and launch prerequisites |
| [RESEARCH](RESEARCH.md) | Actual inspected upstream documents and adaptation rationale |
| [HANDOFF](HANDOFF.md) | Current implementation state and next action |
| [feature template](templates/FEATURE.md) | Small feature plans with evidence and checks |

Start: README → HANDOFF → DECISIONS → the feature's canonical spec. Cross-links reference canonical behavior instead of copying it.
