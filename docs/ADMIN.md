# Operator workspace

> 검색엔진과 AI 수집기가 읽는 범위, FAQ 페이지, 검색엔진 확인 코드: 설정 → 검색·AI 노출 ([SEO.md](SEO.md)). 처음에는 닫혀 있고, 저장하면 다시 배포하지 않아도 적용됩니다. 시험 사이트에서는 켜도 열리지 않습니다. 검색엔진 등록 기록은 운영자가 적는 메모입니다.

> AI 상담원이 통화 중에 조회하는 정보와 연결 키: 설정 → AI 고객상담 ([MCP.md](MCP.md)). 새 키에는 쓸 수 있는 기간을 고르며, 만료되거나 폐기한 키는 바로 거절됩니다. AI 상담 전화번호와 안내 문구: 설정 → 판매자·고객지원.
**Session 18 (local, uncommitted; DEC-047):** `/studio` is an operational dashboard. Sidebar (요약 · 주문·입금 · 상품 · 다운로드 · 감사 기록 · 설정); a disclosure menu on narrow screens. Every page except settings has 7-day/30-day/custom Seoul date ranges; orders and downloads also filter by product, orders by status. Numbers come from `public.studio_metrics` (migration 5, definitions in ANALYTICS “Studio metrics v1”), lists from row-level-secured queries with exact totals (showing the latest 100–200 rows). Empty data shows empty states; a failed aggregate shows an error panel with its code while order handling keeps working. Not yet: members, refund settlement, notifications, exports, visit analytics.

**Local review without a grant:** with `COCONENNE_DEMO=1` on a loopback host, `/demo/studio/populated`, `/demo/studio/empty` and `/demo/studio/error` show every Studio screen with synthetic fixtures (buttons disabled). It is absent everywhere else and never reads the database.

Implemented 2026-12-11 (not live): the operator console at `/studio` (moved from `/admin` in session 15, DEC-043) for `admin_grants` holders who also pass a TOTP second factor, with a summary table, payment confirmation with an evidence reference, product status changes, download attempts and a read-only audit log. Members, analytics graphs on real data, notifications and exports remain. The `/demo/admin` screen is a separate synthetic demo. This document specifies the owner-authorized target.

## Navigation
Overview / orders & bank confirmation / products / members / downloads / analytics / notifications / audit.
Owner session required on every server endpoint. Support role, if introduced, cannot grant admin, alter prices or export members by default.

## Overview
Date range (today / 7d / 30d / custom), comparison period and refresh timestamp.
KPI cards: confirmed receipts, refunded money, net receipts, paid units, new verified members, sessions, workbook CTA rate, order→paid conversion.
Each card links to filtered underlying records; definitions and attribution shown in tooltip.
Graphs are required, not optional decorative cards; see ANALYTICS for exact contracts.

## Order operations
Search order number/email/payer label and filter status/product/date.
Detail: immutable item/price snapshot, bank matching notes, payment confirmation evidence reference, current entitlement, download receipt evidence, policy consent, notification and audit trail.
Confirm payment requires actual statement check and expected order version. Double-click/retry safe. Record operator and reason; correct mistakes with ledger adjustments.
Refund view: eligibility basis, success/uncertain states, required-remedy route, actual refund reference. No fully automatic bank transfer in MVP.
**Studio → 환불 (DEC-097, session 53; migration 16 not applied):** list of requests (default 처리 중 = 접수·검토 중·승인 대기, oldest first; tabs per state and 전체), search by order number, customer name or email, request-date range (KST, both dates, ≤366 days). Each card: order number, product title with colour, customer name and email, amount (full payment-confirmation amount), reason, customer note, request time, verified receipts and first receipt time, attempts (shown as “시도 ≠ 수신”), earlier requests. 주문 상세 → 환불: the same facts plus attempt outcomes, an open transfer if any, purchase/download consent records, every request with its decisions, settlement and internal notes, and the next allowed action: 검토 시작, 환불 승인 (checkbox), 요청 거절 (customer-facing reason required; internal note separate), 송금 완료 기록 (exact amount, KST transfer time, reference, confirmation checkbox), 메모 남기기. Every action is a server action with `requireAdmin()` and an SQL function that re-checks the grant and aal2. 요약 shows 검토 대기, 승인 · 송금 대기 (current) and 환불 완료 / 환불 완료액 (selected period, by transfer time); 입금 확인액 keeps its gross meaning.

**Refund metric definitions (DEC-098):** 요약 → 지금 처리할 일 → 환불 처리 = orders whose status is `refund_requested` (current; product filter only). 환불 → 검토 대기 = requests in `requested` or `reviewing`; 승인 · 송금 대기 = requests in `approved` (both current, independent of the period). 환불 목록 처리 중 = requested + reviewing + approved. An order is `refund_requested` exactly when it has one active request (same transaction), so 환불 처리 = 검토 대기 + 승인 · 송금 대기 = 처리 중. 환불 완료 / 환불 완료액 = completed requests whose recorded transfer time `completed_at` falls in [from 00:00, to+1 00:00) KST, amounts from the settlement. Requested or approved refunds are never counted as completed; 입금 확인액 stays gross (refunds are not subtracted). Late-deposit returns (`payment_reviews`, 입금 처리 기록) are a separate path and appear in none of these.
**Metric group layout (DEC-098):** every StatGroup sits in a size container; columns depend on the group's width (all in one row from ~800 px when every figure fits, two per row from ~440 px, otherwise one; one on phones ≤480 px). Figures never wrap or shrink.
Payment deadline (DEC-061, session 32; migration 11 applied in production 2026-12-12, owner-reported): the list shows each unpaid order's deadline (“입금 기한 …”, “기한 지남 · 자동 취소 대기”, “기한 지남 · 입금 알림 있음 → 통장 확인 필요”) and how cancelled orders were cancelled; a panel above it shows whether the scheduled cancellation ran in the last five minutes, held orders past their deadline and deposits for cancelled orders still owed back. The exact-order view adds 입금 기한/취소 facts, “입금 없음 처리” (unpaid orders), “취소 후 입금” (cancelled orders: reopen or refund, then refund transfer) and the order's payment-decision history (`payment_reviews`, operators only). A confirmation after the deadline of an order without a notice records the expiry instead (`CN_ORDER_EXPIRED`).

## Products
**Session 23 (DEC-052), implemented locally:** Studio → 상품 lists every product with readiness (price, description, cover, verified file, notices, active account). 관리 per product: price, title/description/display order, cover and PDF upload (direct to Storage, server-chosen path, then size/SHA-256 verification), verification and status. **상품 등록** and **여러 상품 등록** create drafts only; bulk mapping is explicit and retry never duplicates. **Header link (DEC-055):** a signed-in user with an active grant sees 스튜디오 after 내 서재 (before and after MFA); it is display only and disappears if the grant lookup fails or the grant is revoked. **Session 25 (DEC-054):** PDF file names suggest category, diary dates/duration/colour and issue month (never a year from outside the name, never the URL); every suggested mapping and the whole batch are confirmed by hand, manual values are never overwritten, and the server and database validate the final values. 상품 filters by category, date format, year and colour. Payment accounts: Studio → 설정 → 입금 계좌. **Session 28 (DEC-056):** 관리 opens a right-side drawer over the list (기본 정보 / 이미지·미리보기 / PDF·검증 / 공개 설정); the list keeps its filters and scroll; unsaved edits ask before closing and a running save or upload cannot be dismissed; the list shows a readiness count, the drawer the full checklist with links to the tab that fixes each item. Step-by-step: SUPABASE_SETUP §7.

**Session 24 (DEC-053), implemented locally:** product addresses are assigned by the database as `/products/<category code>-<NNNNNN>` on the first save; registration has a category per row and no address field, and the saved address has a copy button. 상품 filters by category; 관리 changes the category (address unchanged) and diary details. Categories: Studio → 설정 → 상품 분류 (add; edit name, and code/kind until used; archive; delete only an unused, non-starting category). Font products cannot be published yet. All category writes require full Studio MFA and are re-checked in SQL; audit records ids and codes only.
Draft → ready for review → published → archived. Validate preview rights, private PDF version/hash, price, format, page count and description. Archive stops new orders; already paid buyers retain purchased access subject to published terms.
Asset replacement creates immutable version; no silent overwrite. Decide correction-access policy explicitly.

## Members
Verified signup count and searchable registered email/display name, verification/signup dates, orders and library grants.
No claim to identify anonymous visitor names. Registration is not purchase. Aggregate analytics separate from member support records.
Sensitive profile access audited. Mask phone by default, do not display all personal fields on graph tooltips.

## Downloads and notifications
Filter attempts by product/date/status; inspect failure patterns. Verified counts reconcile with DOWNLOADS rules.
Notifications: queued, attempted, provider_accepted, delivered (only with trustworthy provider callback), failed; retries and template IDs. Provider acceptance is not delivery.

### Order detail and Telegram notifications (DEC-058, session 29; deployed in `ca6b020`)
- **Route:** `/studio/orders/<order id>` (lower-case UUID). Destination of the Telegram button. `requireAdmin('/studio/orders/<id>')` runs before anything is read: signed out → `/login?next=/studio/orders/<id>` (kept through Google OAuth in the `cn_auth_next` cookie); granted without a registered aal2 session → `/studio/mfa?next=/studio/orders/<id>` (`safeStudioPath` accepts exactly this shape); no grant → 403. Reads run as the operator under RLS.
- **Page:** order number, product, amount, status, order time, the bank and depositor name of the payment snapshot, the customer's notice “(확인 아님)”, the same payment-confirmation form as the list (returns to this page), and “운영자 알림 (텔레그램)”: state (알림 대기 / 보내는 중 / 텔레그램 전송됨 / 알림 실패 / 결과 불명 / 보내지 않음), attempt count, last attempt, the reason as a fixed label, the configuration state (never values), and a retry button when allowed. Works at 360 px (stacked facts) and on desktop.
- **List:** order numbers link to the page; open orders with a queued, failed or unknown notification show “텔레그램 미전송 / 알림 실패 / 결과 확인 필요”. The list reads only the outbox `state` (present since migration 1), so it keeps working before migration 8.
- **Retry:** `retryTransferNotice` → `studio_notification_requeue` (full Studio authorization in SQL; refused once accepted, while an attempt is in flight, or when the order no longer awaits payment) → one awaited delivery pass. Audit: `operator_notification_requeued`, `operator_notification_failed`, `operator_notification_accepted` with attempt numbers and codes only.

## Seller and customer support (DEC-059, session 30; migration 9 applied in production 2026-12-12, owner-observed)
- **Route:** Studio → 설정 → 판매자·고객지원 (`/studio/settings/seller`), the fourth settings tab. `requireAdmin` before anything is read; `public.studio_seller_settings()` re-checks in SQL. Survives the second-factor step (`safeStudioPath`). Local review copy: `/demo/studio/<populated|empty|error>/settings/seller` (synthetic values, saving disabled).
- **Fields (all public once saved, each marked “공개”):** 사업자 정보 — 상호, 대표자, 사업자등록번호 (10 digits, formatted 000-00-00000), 통신판매업 신고번호 (as printed on the certificate), 신고 기관, 사업장 주소; 고객 지원 — 고객 문의 전화 (domestic, formatted with hyphens), 고객 문의 이메일, 문의 응대 시간 (optional), 입금 확인 시점 안내 (optional; a description, not a guarantee). Nothing is pre-filled or invented; the page lists required fields still missing.
- **Saving:** one button, **공개 정보 저장**, saves all fields together and publishes them immediately (footer, the card beside the order form, the order page's 문의 card and confirmation note). Until then the side preview shows the draft “as customers would see it” and the page counts unsaved changes; nothing typed is public. States: pending (“저장 중…”), saved (lists changed fields), unchanged, validation errors per field (nothing saved), stale (someone saved elsewhere: reload; nothing saved), failure (nothing saved). Clearing a field and saving removes it everywhere.
- **What it never changes:** product status, prices, payment accounts, consent documents and their activation, accepted consent records, orders and their payment snapshots. The audit tab shows “판매자·고객지원 정보 변경” with the changed field names and revision only.
- **Runbook:** after migration 9 (SUPABASE_SETUP §1.7), enter the real details here; to change the support email later (for example to a coconenne.net address) edit and save again — no deployment.

## Twelve policies at once (DEC-129, migration 29; not applied in production)
- **Route:** Studio → 설정 → 정책 관리 → 정책 12종 함께 공개 (`/studio/settings/policies/release`). Operator with MFA; every function checks again in SQL.
- **Order:** read the twelve texts → approve (the exact characters are fixed by hash) → choose one effective day → publish. Publication is one database transaction: all twelve or none. A text changed after approval stops all twelve.
- **Automatic checks:** missing text, words for something unsettled, leftover placeholders, internal links that go nowhere, clauses that differ between languages. They do not judge a translation or whether a text is legally sufficient.
- **Seller details:** business name, representative, business number, address, support email, privacy officer and privacy email must be saved. An empty phone, mail-order number or English detail has to be ticked one by one; the tick is recorded and does not remove a legal duty.
- **Going back:** 이 공개본으로 되돌리기 publishes the earlier words as a new version. Nothing published is deleted or changed.
- **Afterwards:** open the twelve addresses without signing in. The database and the stored pages are two different things; both have to be right.

## Apps (DEC-146, migration 35; not applied in production)
Studio → 앱. Signing in with Google and the second factor are checked on every page, action and database function.
1. **Bring in or add.** “Mellow 초안 가져오기” makes nine drafts and records the earlier privacy policy. “새 앱 추가” starts a hidden app without any code.
2. **Facts.** Name, version, minimum system, email, store link. They change all nine pages at once, and the version line of Mellow's product page. “App Store 정보와 대조” compares them with Apple's public record and changes nothing.
3. **Write, compare, publish.** Each text has drafts, a preview, a comparison with the Korean text, a planned time, and earlier versions that can be used again. “세 언어 함께 공개” publishes one, two or three documents in all languages, or nothing.
4. **Show.** Possible only while all nine are in force. Do not hide an app whose store page or released version links here.
A published version is never edited or deleted; write a new one.

## A spare authenticator (DEC-128, migration 28; not applied in production)
- **Route:** Studio → 설정 → 보안 → 예비 인증 앱 추가. Needs a fresh six-digit code from the authenticator in use. Then this one session may enrol one more for ten minutes.
- **Limits:** two authenticators at most, one open window at a time, not together with a replacement. The first authenticator is never touched. Cancelling, or the ten minutes passing, leaves everything as it was.
- **Afterwards:** sign in once with each authenticator before relying on the spare. Keep them on two different devices.

## Purchase and download notices (DEC-060, session 31; migration 10 applied in production 2026-12-12, owner-reported)
- **Route:** Studio → 설정 → 구매·다운로드 안내 (`/studio/settings/notices`), the fifth settings tab; `requireAdmin` before anything is read, every function re-checks in SQL. Local review copy: `/demo/studio/<populated|empty|error>/settings/notices` (synthetic versions, actions disabled).

**Session 56 (DEC-086), implemented locally, migration 17 not applied:** Studio → 설정 → 언어 관리 (`/studio/settings/languages`).
- **Rows:** one per storefront language, with native name, 공개 상태, 마지막 변경 (KST), 변경한 운영자, a preview link (new tab) and the 공개 설정 switch.
- **Changing a language:** the switch only opens a confirmation that states the effect. 공개로 전환 / 비공개로 전환 sends the change with the revision seen, and a change made elsewhere meanwhile is refused.
- **Korean:** 기본 언어 · 항상 공개, switch disabled.
- **Access:** `requireAdmin` before anything is read; both functions re-check `require_admin()` in SQL. A previewed unpublished language is visible only to an MFA operator session and never cached.
- **Audit:** 언어 공개 / 언어 비공개 전환.
- **Missing migration:** before migration 17 the page explains it, and the site serves Korean only.
- **Local review copy:** `/demo/studio/<populated|empty|error>/settings/languages` (synthetic rows, switches disabled).
- **Runbook:** SUPABASE_SETUP §1.14.
- **Per notice (구매 안내 / 다운로드 안내):** where it is shown, the active version (activation time, consent-record count) or “활성 버전 없음” with its effect (no order form / no downloads), and every version with status (활성 / 초안 / 보관), time, count and text fingerprint.
- **Drafts:** 새 초안 (version id, title, body) or 이 문구로 새 초안 만들기 from any version; 초안 저장 replaces only a draft and only if its text did not change elsewhere; 초안 삭제 for drafts. Drafts are never shown to customers or acceptable. The side preview renders the exact customer components (order form notice, download notice) with the agreement line.
- **Ready-made text (DEC-062, session 34):** an empty notice shows **기본 안내문 불러오기** (primary) and **직접 작성**; with versions, 새 초안 / 기본 안내문으로 새 초안; in the editor, 기본 안내문 불러오기 replaces title and body (confirmation if text was edited; empty id → suggested `<kind>-<Seoul date>[-n]`). Nothing is saved or activated by loading. Source: `lib/commerce/notice-templates.ts`.
- **Activation (separate):** shown for a saved draft without unsaved edits: the version, its SHA-256, the current active version (→ 보관됨, its records unchanged) and what opens (published products / paid orders count). Requires an approval note (internal; 1–500 characters; immutable afterwards) and the review checkbox; refused if the text or the active version changed meanwhile. Nothing is published, priced or changed elsewhere. Audit: “안내 초안 저장 / 안내 초안 삭제 / 안내 버전 활성화” with ids and hashes only.

## Graph interactions
Period comparison, product/channel filters, source-data drilldown, accurate empty/error/loading states, accessible table alternative and aggregate CSV.
No made-up fallback numbers. “0” means observed zero, “집계 전” means no tracking, “일부 누락” means incomplete coverage.
Exports of identifiable records are separate privileged actions; aggregate CSV is default.

## Practical runbooks
Daily: pending bank matches → refund requests → notification failures → receipt anomalies.
Weekly: reconcile ledger/graphs, inspect funnel and accessibility/error reports.
Audit actions must include actor, target, reason, timestamp, idempotency key and before/after status.

## Studio access and MFA (DEC-043, session 15; migration applied to the live project by the owner on 2026-12-11 (owner-observed: state check `true, 3, 3, 3, true, 0`; `verify.sql` permission values matched, per the owner's screenshots; not observed by the agent))

### Routes
- `/studio`, `/studio/orders`, `/studio/products`, `/studio/downloads`, `/studio/audit`, and the second-factor step `/studio/mfa`. Paths live in `lib/admin/paths.ts`.
- `/admin` and everything below it are plain 404s: no route, no redirect, and no mention of the new location.
- The location is **not** a security boundary. The repository is public, so `/studio` is public knowledge. Next.js server actions also answer a POST with their action id on any route. Every studio page and action therefore runs `requireAdmin()`, and the database checks again.

### Who gets in
Operator access is decided in SQL by `public.is_admin()`, which every operator policy and function uses. It needs all of:
1. an unrevoked `admin_grants` row for the user id;
2. an access token with `aal = aal2` whose `auth.sessions` row is aal2 and still live;
3. that session upgraded with a TOTP factor this app approved (`private.studio_factors`);
4. that session registered by the app's own verification step (`private.studio_sessions`), within the last 12 hours.

How the app routes each case:
- **Signed out:** sent to `/login?next=/studio…`.
- **Signed in without a grant:** 403 on every studio route, including `/studio/mfa`.
- **Granted but not yet verified** (any of 2–4 missing): sent to `/studio/mfa?next=…`.

### Second-factor step (`/studio/mfa`)
Same centred frame as `/login` (DEC-045). Each authenticator has an operator-chosen name, entered at enrolment and renamable in Studio Settings → Security (`/studio/settings/security`, the 설정 tab) after full authentication. Factors are always identified by id; the name is display text only.

**Enrolment**
- Offered only while `admin_grants.enroll_until` is in the future, and only while fewer than 2 factors are approved.
- The owner sets that window in SQL, at most 24 hours ahead.
- The page shows the QR code and the setup key once. They are kept only in that page's memory: never stored, never logged, never sent to the database.

**Verification**
1. The server calls `public.studio_mfa_attempt(user, session)` with the secret key, for the session it has just verified. The call counts the attempt and commits on its own. The function checks that the session is live and belongs to that user. API roles (anon, authenticated) can't call it, and they can't call the only reset, `studio_mfa_register`, either.
2. Supabase verifies the code (`challengeAndVerify`).
3. The server calls `public.studio_mfa_register()` with the secret key. That function:
   - checks the session is aal2 and was upgraded with this factor;
   - approves a new factor only inside the window, and only up to 2 factors;
   - registers the session;
   - resets the attempt count.

**Throttle**
- 5 attempts per 15-minute window per operator. After that, even a correct code is refused until the window passes.
- The single-row upsert serializes simultaneous attempts.
- Counts survive later errors, because each RPC commits on its own before the code is checked. An attempt is durable once its own call commits; a caller that wrapped it in a transaction and rolled back would undo it, but Supabase's API commits each RPC separately.
- Checked on local PostgreSQL 17.12 with 25 separate connections: exactly 5 allowed per window, every attempt counted, later callers waiting on the row lock (HANDOFF session 15).

### What each limit protects (and what it does not)
| Limit | Enforced by | Covers direct Auth API calls? |
|---|---|---|
| Grant + aal2 + approved factor + app registration (`is_admin`) | Database, every Data API path | **Yes.** A session raised to aal2 directly is refused (`studio_unregistered_aal2` is logged once per session) |
| Enrolment window and 2-factor limit | Database (`studio_mfa_register`) | **Partly.** Supabase still lets a holder of the user's aal1 session enrol and verify a factor directly while the user has no verified factor, and an aal2 session can always add factors. Such factors are never approved, so they never grant access. The studio warns when unapproved factors exist |
| 5 attempts / 15 min | App server via a secret-key-only function (`studio_mfa_attempt`) | **No.** Guesses sent straight to `/auth/v1/factors/{id}/verify` are not counted. They are bounded only by Supabase's 15 requests/minute/IP MFA limit. A code found that way gives an aal2 session the database refuses |
| 12-hour re-verification | Database | Yes |
| New factors need aal2 once one is verified; a successful verify ends the user's aal1 sessions and deletes unverified TOTP factors | Supabase Auth (provider) | Provider behaviour, read in Supabase Auth's source. Not configured or changed here |

Known residual risks:
- Anyone holding a granted user's aal1 session cookies can submit wrong codes through `/studio/mfa` and lock that operator out for 15 minutes. The Data API can't be used for this, since the counter is secret-key only. It is a denial of service, not access, and the audit log shows it.
- Supabase's MFA Verification Attempt hook, which could apply limits at the provider, needs a Teams or Enterprise plan. It is not used.
- To shrink the provider-side surface between enrolment windows, the owner can switch TOTP enrolment off in the dashboard (Authentication → Multi-Factor), if the plan offers a verify-only setting. That is a provider setting and was not changed.

### Audit
- `public.audit_events` is append-only. Updates, deletes and `TRUNCATE` are refused for every role, including the table owner.
- New event kinds:
  - `admin_grant_insert`, `admin_grant_update`, `admin_grant_delete` (trigger; revoking or deleting a grant also ends registered studio sessions)
  - `studio_mfa_attempt`, `studio_mfa_locked`, `studio_mfa_verified`, `studio_mfa_factor_approved`
  - `studio_unregistered_aal2`
- Details carry ids only. No emails, codes, secrets or tokens.
- `/studio/audit` is read-only, 25 rows a page, filtered by kind of work, kind, result, goods and dates, with user ids shortened and personal details masked (DEC-193). What is not recorded is listed on the page.

### Runbooks (SQL Editor; replace the placeholders; nothing here has been run on the live project)
**First operator: the owner's existing Google account** (DEC-044; nobody else gets a grant, and access is never automatic):
```sql
-- 1. After that account signs in once at /login, find its id:
select id, created_at from auth.users order by created_at desc limit 5;
-- 2. Grant with a short enrolment window (at most 24 hours):
insert into public.admin_grants (user_id, granted_by, enroll_until)
values ('<admin-user-uuid>', 'owner bootstrap <yyyy-mm-dd>', now() + interval '1 hour');
```
3. The operator opens `/studio`, enrols an authenticator app, then uses "예비 인증 앱 추가" in 설정 → 보안 (`/studio/settings/security`), shown only while the enrolment window is open and fewer than two authenticators are approved, to enrol a second device (the recovery path).
4. Close the window:
```sql
update public.admin_grants set enroll_until = null where user_id = '<admin-user-uuid>';
```

**Unapproved factor warning:** the operator didn't add it. Remove it at the provider, as in "Lost authenticator" step 2, and revoke the grant if a session theft is suspected.

**Replacing an authenticator** (migration 6, DEC-048; in the app, no SQL): with two approved authenticators, open 설정 → 보안, choose **이 인증 앱 교체** on the one to replace, and enter the current code of the one you **keep**. The app counts the attempt (same 5 per 15 minutes), Supabase verifies the kept app, and the database binds a 15-minute, single-use replacement to this login session. Then, in order: this app's approval of the old factor is revoked (its studio sessions end at once; the kept app keeps working), Supabase removes the old factor (`mfa.unenroll`, which needs aal2 and downgrades only sessions upgraded with that factor), and the database confirms it is gone. **새 인증 앱 등록하기** then allows exactly one new authenticator, only in this session and before the deadline; no enrolment window is opened.
- If removal at Supabase fails, the panel shows **제거 다시 시도**. The old factor is already unapproved and cannot open the studio. This step never expires, so the leftover cannot be forgotten silently. Retries and two tabs at once are safe (each step is idempotent; one removal is recorded).
- **교체 취소** closes the replacement; a revoked factor is never approved again. If it is still registered at Supabase it appears under “승인 해제됐지만 인증 서버에 남은 인증 앱” with **인증 서버에서 제거**.
- The last approved authenticator is never offered for replacement or removal. Every step is audited by ids only (인증 앱 교체 시작 / 승인 해제 / 인증 서버에서 인증 앱 제거 / 교체 완료 · 취소 · 만료).
- **Deleting the entry in the phone app does not remove it from Supabase.** The server registration stays until it is replaced here (or removed with the Admin API below).

**Lost authenticator, a second approved device remains:** sign in with the remaining device and use **Replacing an authenticator** above (after migration 6). Before migration 6: follow "Lost authenticator" steps 1–2 for the lost factor, and enrol a replacement during a new window.

**Lost authenticator (all devices):**
```sql
-- 1. Stop approving the lost factors (ends their studio sessions at once):
select factor_id, approved_at from private.studio_factors where user_id = '<admin-user-uuid>' and revoked_at is null;
update private.studio_factors set revoked_at = now() where factor_id = '<lost-factor-uuid>';
```
2. Remove the factor at Supabase, so a new one can be enrolled from an aal1 session. Use the Auth Admin API with the secret key, from a trusted shell. Don't paste the key into chat, tickets or shell history you share:
```sh
curl -X DELETE "https://<project-ref>.supabase.co/auth/v1/admin/users/<admin-user-uuid>/factors/<lost-factor-uuid>" \
  -H "apikey: $SUPABASE_SECRET_KEY" -H "Authorization: Bearer $SUPABASE_SECRET_KEY"
```
3. Open a short window (`update public.admin_grants set enroll_until = now() + interval '1 hour' where user_id = '<admin-user-uuid>';`), enrol new devices at `/studio/mfa`, then close the window.

**Revoke an operator:** `update public.admin_grants set revoked_at = now() where user_id = '<admin-user-uuid>';`. This is audited and ends studio sessions immediately.

**Locked out by the throttle:** wait for the 15-minute window. Repeated lockouts in `/studio/audit` mean someone holds a session: revoke the grant and sign out everywhere.

## Pausing and resuming sales (after migration 31)
Studio → 판매 링크 → 전체 판매 설정. Six switches: 전체, 한국어, 영어, 일본어, 무료 교재 받기 (이 사이트), 외부 무료 상품 연결. Change a switch, read what will change, confirm, save. Visitors' pages change without a deploy. 변경 기록 puts an earlier setting back. One product: change its state (판매 중, 판매 준비 중, 일시 판매 중단, 판매 종료) in the product page or the product's own link.
- It hides the links of this site. Gumroad keeps selling to anyone who has the address; unpublish there too when a sale must really stop.
- A maintenance notice for every page is the site notice under 텍스트.
- Own orders and membership cannot be opened here while the site sells outside.

## Studio → 상품 등록 (P4.12, DEC-158, DEC-159; migration 37 applied 2026-12-31, code not released)
Products sold on Gumroad alone: a series, its volumes, a further PDF language of a product or a diary, many PDFs with a CSV, the public pages, prices and links, preview, publication, taking back and earlier versions. The owner's manual with pictures is `manual.html` in the P4.12 review folder.
A series can offer up to three sets (volume from, number of volumes, price, address). After publication the page copies the pictures to the public storage by itself and shows how many are left; keep it open until it says that none are (migration 38, IMAGES).

## What the figures of Studio count (DEC-195)

| Figure | One is | Where |
|---|---|---|
| 상품 | a product, whatever the number of its languages; archived ones are left out of 판매 링크 | 판매 링크, 대시보드 (only those on sale) |
| Lines of 전체 상품 | an edition of a registered product, else a product; the number of products is given beside it when it differs | 전체 상품 |
| 판매 연결 | a product in one edition at one store page | 판매 링크 |
| 판매처 페이지 | an address at the store, without its version | 판매 링크, 판매처 상품 페이지, AI 고객상담 (which also names the pages of free products) |
| 판매처 옵션 | a store page and a name on it. Sets, paused and ended versions count; free products and pages without versions do not | the same three |
| 묶음 | a version that holds several volumes; part of 판매처 옵션 | the same three |
| 검색 후보 | an address, in one language | 검색·AI 노출, 판매 준비 |

Versions of a page on record that no product leads to, and versions reached only by an address of their own, are named beside the figure.

### States of a link

| Stored | 판매 상태 | 판매처 검증 | 고객 화면 |
|---|---|---|---|
| public, on sale, address opened | 판매 중 | what is known | 살 수 있음 |
| public, on sale, address not opened or failed | 확인 필요 | 미검증 or 링크 오류 | 살 수 없음 |
| public, paused, or all sales stopped | 일시 판매 중단 | what is known | 살 수 없음 |
| public or not, ended | 판매 종료 | 검증 해당 없음 | 살 수 없음 |
| draft or hidden, marked as on sale | 판매 준비 중 | what is known | 살 수 없음 |
| preparing, or no address | 판매 준비 중 | 미검증 | 살 수 없음 |

Checks, worst first: 링크 오류, 옵션 불일치, 가격 불일치, 재검증 필요, 미검증, 정상, 검증 해당 없음.

