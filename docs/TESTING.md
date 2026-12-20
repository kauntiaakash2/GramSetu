# Verification plan
Backend pytest with real PostgreSQL integration tests; frontend Vitest for components and arithmetic display; Playwright for browser flows. CI: lint, typecheck, unit/integration, production build, E2E. Record actual commands/results in PROGRESS.md.
| Test | Expected |
|---|---|
| Golden pricing fixtures | ₹17/kg and ₹15/kg exactly |
| Allocation race | At most one conflicting update succeeds |
| Cross-tenant read/write | Denied for unrelated organizations |
| State transition bypass | Dispatch before confirmation/collection rejected |
| Rejection | Weight reconciliation and reason enforced |
| Partial payment | Outstanding ₹6,000 after ₹4,000 acknowledged |
| Duplicate payment/sync | No second ledger or collection entry |
| Payout cap | Excess or premature payout rejected |
| Offline reload | Draft survives; sync once on reconnect |
| Conflict | Visible resolution, no overwrite |
| Language | Core flow usable in both locales |
| Fresh setup | Migrate, seed, login and complete lifecycle |
## Release gate
All P0 tests pass; no unresolved critical/high security defect; no mock API in main workflow; demo mode isolated; actual limitations documented. Test partial acceptance and full acceptance as separate scenarios. Do not claim field impact from synthetic fixtures.

Keep both existing golden cases. At 20 paise/kg two farmers with 25 accepted grams each share exactly one paise, assigned to the lower UUID regardless of input order. Repeat settlement with estimates, a buyer cost and a duplicate actual cost reference; deduct each confirmed farmer cost once. Verify collection identity and grade on each shipment line, reject missing/stale/conflicted dispatch data and line imbalance. Assert restricted admins cannot acknowledge receipts or override states. At 500 kg dispatched, 50 kg accepted, 450 kg rejected and ₹20/kg, gross is ₹1,000. Confirmed transport ₹1,000 and other farmer costs ₹500 yield −₹500 and −₹1/dispatched kg. Permitted payout is zero. Require reconciliation and assert no debt or cross-order deduction.

## Phase 03 gate

Run backend/tests against a dedicated migrated and seeded local PostgreSQL database. Procurement tests create synthetic history. They verify half-paise boundaries, typed input and allowlists, role/tenant isolation, retry payload binding, scoped counts and filtering, immutable terms, decline, terminal states, audit metadata, rollback after the audit write, concurrent identical submissions and competing decisions. Races require one winning transition and a stale-version conflict.

frontend/src/features/orders/data.test.tsx checks input and preview arithmetic, large aggregate formatting, scoped invalidation and retry keys. Existing locale-parity and account cleanup tests remain active. frontend/checks/orders.mjs exercises the golden browser workflow, a real unauthorized confirmation and cross-tenant detail read, cancellation, five viewport widths, Hindi and axe checks. It captures the form, buyer list, incoming review, confirmed detail, mobile review and Hindi detail. Phase 02 checks can write regression screenshots to GRAMSETU_SCREENSHOT_DIR to preserve the historical baseline.

## Phase 04

Run backend/tests against a freshly migrated and seeded native PostgreSQL test database. The reservation tests require the five synthetic grade A lots to be initially unreserved. Two connections compete for the same stock, and two actors race cancellation against the first commitment. Tests exercise stale proposals, partial revisions, release, insufficient stock, replay, injected rollback, party-scoped reads and signed golden estimates. The optional allocation branch in frontend/checks/orders.mjs exercises the UI against the live API, including Hindi, five viewport widths, axe checks, persistence and buyer privacy. See DEMO.md for the invocation.
