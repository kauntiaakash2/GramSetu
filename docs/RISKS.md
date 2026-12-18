# Risk register
| Risk | Severity | Owner role | Mitigation / trigger |
|---|---|---|---|
| No repeat buyer demand | Critical | Product | Validate before field rollout |
| Worse net economics | Critical | Product | Compare trader and payment timing; stop unviable orders |
| Payment default | High | Coordinator | Acknowledge receipts, overdue visibility; no guarantees |
| Quality disputes | High | Domain engineer | Per-line evidence and reconciliation |
| Cross-tenant exposure | Critical | Backend | Authorization tests before release |
| Offline duplicate/conflict | High | Systems | Idempotency and version checks |
| Scope exceeds deadline | High | Lead | Prioritize vertical slice; proposal first |
| Hosted credentials unavailable | Medium | Lead | Isolated local adapter |
| Regulatory uncertainty | High | Product | No real funds or personal data; review before pilot |
| Existing competitors | High | Product | Validate workflow differentiation and partnerships |
| Shared-device loss | High | Frontend | Minimize cache, clear on logout, disclose eviction |
Team capacity, field access, organizer rules and legal compliance remain unverified.
