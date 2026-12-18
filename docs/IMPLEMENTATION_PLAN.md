# Implementation phases

Execute sequentially; stop for approval at each gate. Prioritize proposal submission independently of code readiness.

## 00 — Specification
Inspect repository; reconcile docs, freeze contracts and identify missing dependencies.

Gate: Document conflicts and approved scope; no app code required.

## 01 — Foundation
Create frontend/backend, Compose, migrations, auth adapters, seed two tenants, authorization middleware and health endpoints.

Gate: Fresh setup works; invalid tokens and cross-tenant tests pass.

## 02 — UI shell
Implement routes, responsive layouts, role navigation, locale files, API client and error states.

Gate: Build/typecheck passes; role navigation and language switch tested.

## 03 — Orders
Implement request, confirmation, state transitions and audit events; buyer and coordinator screens.

Gate: Two accounts complete confirmation; invalid transitions rejected.

## 04 — Allocation and pricing
Implement farmer registry, allocation, costs, trader quote and deterministic estimate.

Gate: Golden fixtures and concurrent allocation tests pass.

## 05 — Fulfilment
Implement collections, private evidence, dispatch guard, acceptance lines and disputes.

Gate: Full and partial acceptance reconcile; unauthorized dispatch fails.

## 06 — Offline
Implement Dexie outbox, shell cache, evidence retry, conflict UI and account isolation.

Gate: Offline reload and duplicate retry pass; final actions blocked offline.

## 07 — Ledger
Implement external payment report/acknowledgement, partial balances, payouts, statements and closure.

Gate: Golden payout totals, duplicate/overpayment and closure tests pass.

## 08 — Analytics
Implement scoped KPI queries, actual/estimate distinction, exports and shareable summaries.

Gate: Metrics reconcile with seeded orders; no fabricated field impact.

## 09 — Release
Run security checks, full E2E, fresh install, build, demo rehearsal and update README.

Gate: All P0 gates pass or explicitly report release blocked; no public deployment without approval.
