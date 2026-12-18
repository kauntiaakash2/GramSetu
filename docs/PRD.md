# Product requirements
## Goal
Enable an FPO coordinator and institutional buyer to execute a confirmed vegetable order and compare farmer net earnings with a local trader, including payment timing. Pilot hypothesis: one FPO, tomato, Bihar (or Odisha if field access is better), 15 farmers, three buyers. All prototype data synthetic.
## Personas and permissions
Buyer creates demand, confirms acceptance and reports external payment for own orders. Coordinator manages own FPO members, confirms terms, allocates, collects, dispatches, acknowledges receipts and records payouts. Admin reviews audit/disputes; no implicit permission to rewrite financial records. Farmers receive assisted statements, no compulsory account. Transporter is a recorded contact, not an authenticated role.
## Functional requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R01 | Buyer submits quantity, grade, price, delivery and payment deadlines to a selected FPO | Persisted request visible to both parties only |
| R02 | Coordinator confirms immutable terms version | Changes require renewed buyer agreement |
| R03 | Register farmers and allocate quantities | No over-allocation or duplicate farmer/order commitment |
| R04 | Compare net realization with dated trader quote | Server-calculated costs, rejection and payment terms visible |
| R05 | Capture collection weights, grade and evidence offline | Reload preserves pending records |
| R06 | Authorize pooled dispatch online | Confirmed terms, sufficient collected eligible stock, no unresolved sync conflicts |
| R07 | Buyer records acceptance/rejection | Quantities reconcile; rejection reason required |
| R08 | Record external payments and acknowledgements | Partial payments and outstanding balance accurate |
| R09 | Record farmer payouts and export statements | No payout beyond entitlement; closure only after reconciliation |
| R10 | Operational analytics | Actual versus estimated clearly separated |
| R11 | Hindi/English interface | Core flows translated, no untranslated keys |
| R12 | Audit and disputes | Actor, timestamp, reason and resolution retained |
## Non-goals
No custody of money, lending, automated grading, live GPS, marketplace discovery, forecasting or government integrations. Manual buyer acquisition, transport arrangement and physical inspection remain explicit.
## Success
Complete one persisted transaction across two accounts; show negative economics and offline replay; enforce authorization. Field targets are hypotheses, not prototype achievements. See RESEARCH.md.

Settlement allocates integer paise exactly across farmers. Estimates support dispatch decisions. Confirmed actual farmer costs determine settlement. Track grade and weight from collection through shipment-line acceptance. Negative proceeds require reconciliation with payouts held at zero. Administrators review audits and resolve disputes only within granted organizations.
