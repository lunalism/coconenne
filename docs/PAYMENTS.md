# Card and wallet payments (Paddle)
State: built for the provider's **test environment only** (DEC-106). Not in production; migration 23 is not applied there. Live keys, a live environment name and production deployments are refused by `lib/payments/config.ts`. Bank transfer stays as it is.

## What happens
1. The customer chooses 카드·간편결제, reads price, delivery, refund and seller terms, agrees to the purchase notice and orders. `place_card_order` checks the shown price, the switch and the product link in the database.
2. The server creates one transaction per order with the price from the database (`lib/payments/provider.ts`). The browser receives only its id and the public client token, and opens the provider's window (overlay).
3. The browser's “completed” is never believed. The server asks the provider, and the provider sends a signed message. Either one delivers the order, once.
4. `private.card_settle` delivers only when the transaction is `completed` and its order, amount, currency, product and quantity match. Anything else is held for the operator (`mismatch`, `order_closed`).
5. Refunds go to the provider as adjustments. The order becomes 환불 완료 when the provider approves, not when the button is pressed. A partial refund keeps the file. A dispute stops new downloads, and its reversal returns them.

| Part | File |
|---|---|
| Settings and refusals | `lib/payments/config.ts` |
| Provider calls | `lib/payments/provider.ts`, `normalize.ts` (no names, e-mail or card data are kept) |
| Signed messages | `app/api/webhooks/paddle/route.ts`: stored first, then 200; processed at once and repeatable from Studio |
| Rules and records | `supabase/migrations/20270102000000_card_payments.sql` |
| Customer screens | `components/payment-choice.tsx`, `components/card-payment.tsx` |
| Studio | 결제, 매출, 설정 → 카드·간편결제 |

## Two switches, both needed
- Deployment: `PADDLE_CHECKOUT_ENABLED=true` with `PADDLE_ENVIRONMENT=sandbox` and the three keys.
- Database: `update private.feature_switches set enabled = true, changed_at = now() where name = 'card_sandbox';`

Turning either off removes the choice at the next request; bank transfer is unaffected. `card_sandbox` must stay off in the production database.
A Vercel Preview also needs `COCONENNE_ISOLATED_DATABASE=confirmed`. Without it a Preview only reads (`proxy.ts`).

## Connecting the test environment (owner)
Never paste a key into a chat, an issue or a commit.
1. In the Paddle **sandbox** dashboard: Developer tools → Authentication → new API key. Permissions: transactions, adjustments and products, read and write. Nothing else.
2. Same page: a client-side token (`test_…`).
3. Checkout settings: a default payment link. Transactions are refused without one.
4. Notifications: a destination `https://<test site>/api/webhooks/paddle` with `transaction.*` and `adjustment.*`. Copy its secret (`pdl_ntfset_…`).
5. Put the values from `.env.example` in `.env.local` on your own computer. Add lines; do not replace the file. It is ignored by git.
6. `node scripts/paddle-sandbox.mjs` shows what it would create, `--create` creates the two test products and `--check` reads the connection. It refuses a live key.
7. Apply the migrations to a **separate** test database, turn `card_sandbox` on there and link each category in Studio → 설정 → 카드·간편결제.

Keys expire (90 days by default). Test cards are on the provider's page for them.

## Refund rule for card orders
The provider's refund policy gives consumers in Korea seven days after the transaction, delivered or not. `private.card_settings.refund_days` is therefore never below 7, and the restriction after a download starts only after that. Bank-transfer orders keep the store's own rule. The published refund policy must say both before card payment is offered.

## Before live payments
Seller verification and domain approval by the provider; published terms, privacy, refund and seller pages with a reachable contact; a hosting plan that allows commercial use; a release that accepts a live environment (this one refuses it); an actual test in the sandbox.
