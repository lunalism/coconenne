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

## Telegram operator notifications (DEC-058)
- **Setup (owner-reported done 2026-12-12):** bot and private recipient confirmed with `scripts/telegram-setup.py`; `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Vercel Production as Sensitive. Still needed: migration 8 (SUPABASE_SETUP §1.6) and a deployment.
- **When a message arrives:** it is a request to check, not a payment. Open the button (Google login and MFA if needed), compare bank, depositor name and amount in the bank app, then confirm on the order page.
- **Daily:** Studio → 주문·입금 → 입금 대기 (전체): rows marked “텔레그램 미전송 / 알림 실패 / 결과 확인 필요” were not (or not certainly) announced. Open the order; retry only if useful. After a timeout or “결과 불명”, check Telegram first: the message may already be there and a retry would duplicate it.
- **Stop sending:** remove `TELEGRAM_BOT_TOKEN` in Vercel and redeploy (notices keep working; rows stay queued). **Token leak:** revoke in @BotFather, set the new value, redeploy.
- **Never:** set a webhook on this bot, add commands that change orders, or forward messages that contain order data outside the operator's chat.

## Payment deadline and automatic cancellation (DEC-061, migration 11)
- **Scheduler:** Supabase Cron job `coconenne-expire-unpaid-orders` runs `private.expire_unpaid_orders()` every minute (SUPABASE_SETUP §1.9). Studio → 주문·입금 shows whether it ran in the last five minutes; if not, check Dashboard → Cron → History (`cron.job_run_details`). Deadlines are also enforced whenever an order is touched, so a stopped scheduler delays the cancellation of untouched orders but never changes an outcome.
- **Held orders:** an order whose customer pressed “입금했습니다” before its deadline is never cancelled automatically. Studio lists “기한이 지난 입금 알림 주문”: check the bank; confirm the deposit, or record “입금 없음 · 주문 취소” with a reference.
- **Deposit for a cancelled order:** open the order in Studio → 취소 후 입금. Reopen it (only after cancellation for non-payment, exact amount, and if the customer has not ordered the product again) or record it as owed back; after the bank transfer, record “환불 완료”. Studio lists deposits still owed. Nothing here moves money.
- **Customer message:** the order page tells customers of cancelled orders to contact support with the order number if they already paid; there is no automatic customer notification.

## Refund handling
Classify pre-receipt/simple-change-of-mind versus required-remedy case. Suspend new delivery under lock. Resolve active/ambiguous attempts without assumptions. Execute bank refund in authorized banking workflow, then confirm actual settlement reference and revoke entitlement. An application status update is not a money transfer.

**Deadline (DEC-103):** Studio lists refunds by the day the transfer is due: 기한 초과, 오늘 마감, 1영업일 남음. A change of mind requested before a verified receipt cannot be refused. Each June, compare Studio → 설정 → 영업일 with the published almanac for the next year and mark the year; add temporary holidays when they are announced.

**Refund account (bank transfer).** The site never asks for an account number.
1. Prefer returning the money to the account it came from, as shown in the bank app.
2. If that is impossible, write to the customer's sign-in address (for a closed account: the address in the refund view) from the support mailbox. Give the order number and ask for bank, account number and holder in a reply. Never ask for an ID card, a password or a verification code.
3. The holder must match the depositor name. If not, ask why before sending.
4. Send the money in the bank app, then record amount, time and a reference without the account number in Studio.
5. Delete the message that holds the account number when the transfer has arrived; the refund record stays.
A refund for another payment method goes through that provider and has its own procedure.

**Closed account asks for a refund:** check the order number and the depositor name, and that the message comes from the address kept with the order. Then Studio → the order → 탈퇴한 회원의 환불 요청 등록, with the time the message arrived.

## Account closure (DEC-102)
Studio → 설정 → 개인정보·탈퇴 lists closures. “이어서 처리” finishes one whose sign-in details could not be removed; access is already over. An operator account cannot be closed: revoke its grant first, after another operator works.

## Retention (DEC-104)
- **Daily check:** press “지금 점검하기 (삭제 없음)”. It counts and deletes nothing. Put a dispute or an authority's request on hold with 보존 보류.
- **Real destruction (each step needs the owner's approval):** settle the two proposed periods → take a backup → run the check and compare the count with the list → in the SQL editor set the `retention_destruction` switch on → `select private.retention_run('destroy', 'DESTROY', 200);` → read the counts → switch off. The log keeps counts and error codes only. A schedule may be considered after several clean manual runs.
- **Backups:** a backup still holds destroyed records until it expires. After a restore, before opening the site: (1) keep the site closed; (2) re-apply closures made after the backup, from the closure list exported beforehand (user id and time only); (3) run the retention check again. “Due” is computed from the records' own dates, so records destroyed earlier are found again.

## Incident runbook
Wrong entitlement: suspend affected access, preserve audit, assess delivered bytes and notify through approved support workflow.
Duplicate confirmation: database idempotency should prevent; reconcile ledger, never delete financial history.
Leaked paid URL: revoke capability where possible, rotate affected credentials if compromised, stop generation, inspect privacy-safe logs.
Provider outage: library remains available, queue retries, avoid message storms.
Analytics outage: show stale/partial labels; do not repair by fabricating client events.
Restore test: restore DB and asset metadata into isolated environment; verify grants, ledger totals, private file versions and outbox replay without sending messages.

## Reporting
Use actual confirmed receipt/refund ledger; CSV defaults aggregate. Audit identifiable exports. Show Korea time in operator screens and UTC in raw infrastructure evidence with explicit label.

## Card payments (DEC-106; not in production)
- **Studio → 결제 → 지급 확인 필요** should be empty. 금액·상품 불일치: compare with the provider's dashboard and refund there. 닫힌 주문에 결제됨: refund in full.
- **처리하지 못한 알림:** press 다시 처리. If the site was unreachable, 결제사에서 상태 다시 확인 on the order asks the provider directly.
- **Stop card payment:** set `PADDLE_CHECKOUT_ENABLED` to empty and redeploy, or turn the database switch off (immediate). Open refunds still complete, because messages need the keys: keep them until none is pending.
- **Keys expire.** Replace the key before its date; a new webhook secret needs the old destination removed.
## Policies in Studio (DEC-105)
Publishing cannot be undone, only followed by a new version. After changing the business name, address or registration, publish new versions; the list says when that is needed.
