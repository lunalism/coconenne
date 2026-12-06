# Work queue
Status after initial documentation bootstrap; no implementation tasks are marked complete.

| ID | Priority | Task / dependency | Completion evidence |
|---|---|---|---|
| DOC-01 | P0 | Foundation docs and source analysis | docs in repository, validation record |
| SETUP-01 | P0 | Choose framework/runtime/DB/storage/auth candidates; inspect actual available tools | short ADR with costs/limits, current primary docs; follows DOC-01 |
| SETUP-02 | P0 | Scaffold app and reproducible scripts, local/staging config with fake adapters | install/build/typecheck and minimal route checks; SETUP-01 |
| UI-01 | P1 | F home plus E/G comparative routes, catalog/detail/sample/fonts | desktop/mobile screenshot evidence and links; SETUP-02 |
| AUTH-01 | P0 | Verified identity, owner role, session/ownership checks | T02/T12/T18 |
| DL-01 | P0 | Full receipt evidence feasibility across browsers and actual file sizes | DOWNLOADS D01–D06; AUTH-01 |
| DATA-01 | P0 | Schema/migrations/constraints/outbox | rollback + uniqueness/transaction evidence |
| SHOP-01 | P0 | Orders and immutable price snapshots | T03 |
| SHOP-02 | P0 | Manual confirmation and one entitlement/outbox | T04/T05 |
| SHOP-03 | P0 | Refund state and download coordination | T09–T11/T21; DL-01 |
| LIB-01 | P1 | Library/history/count and repeat retrieval | T06–T08; DL-01 |
| ADMIN-01 | P1 | Operator product/member/order/download screens | role/PII and state checks |
| METRIC-01 | P1 | Validated client tracking and server business events | consent/minimization/dedup fixtures |
| GRAPH-01 | P1 | CH-01–07/09, dates/comparison/product/source filters, tables/CSV | T13–T15/T20 |
| NOTIFY-01 | P1 | Fake email/Alimtalk adapters, outbox callbacks/retries | T05/T19 |
| OPS-01 | P0 launch | Providers, seller data, catalog prices, domain, bank, template | protected setup record; no secrets in Git |
| QA-01 | P0 launch | Full launch matrix and recovery | ACCEPTANCE and OPERATIONS complete |
| EXP-01 | Later | Mature sample cohort + randomized E/F/G experiment | documented exposure/denominator, not preview self-selection |

## Autonomous defaults
Implement mocks while provider inputs are missing; missing real credentials block live integration only. Final layout recommendation is not owner selection. Do not add arbitrary approval gates for routine local work.
