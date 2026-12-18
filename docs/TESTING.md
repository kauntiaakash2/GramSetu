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
