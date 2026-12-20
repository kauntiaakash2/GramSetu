# Security plan
Assets: identity, farmer contacts, commercial prices, evidence, payment references and ledger integrity. Trust boundaries: browser/local cache, API, database, auth provider, storage. Treat client input and offline operations as untrusted.
| Threat | Control | Verification |
|---|---|---|
| Cross-tenant IDOR | Scope every query by membership and order participation; deny by default | Two unrelated FPOs and buyers test |
| Forged identity | Verify JWT signature, issuer, audience, expiry; derive roles from server membership | Invalid/expired token tests |
| Privilege escalation | Explicit action-role matrix; ignore client role/org claims | Buyer cannot dispatch or acknowledge own payment |
| Replay/race | Unique operation IDs, payload hash, row locks, version checks | Concurrent allocation and duplicate sync tests |
| Financial tampering | Server recomputation, immutable entries and compensating adjustments | Negative/overpayment and mutation tests |
| Evidence exposure | Private storage, authorized short-lived URLs, size/type checks, strip EXIF | Unauthorized read and invalid upload tests |
| Injection/XSS | Parameterized ORM, schema validation, escaped text, CSP | Malicious payload tests |
| Secret leakage | Env vars, gitignore, redacted logs, no service key in browser | Secret scan and bundle inspection |
| Shared device exposure | Minimize cached PII, clear cache on logout/account switch, warn before discarding pending drafts | Account-switch test |
## Additional controls
HTTPS hosted; explicit CORS origins; bearer tokens not stored in outbox; use auth SDK session handling and avoid custom token persistence. Rate-limit auth and mutations, cap request and upload size (5 MB target), restrict evidence to JPEG/PNG and verify decoded content. No Aadhaar, bank credentials or actual payment transfer. Payment references are evidence, not verification. Demo mode must fail startup in production and bind local services appropriately. Do not log tokens or raw financial evidence. Use synthetic data, retention policy before field deployment, least-privilege DB credentials, dependency scanning and backup/restore rehearsal. Document residual risk: browser storage is not a secure vault, physical evidence can be false, payment acknowledgement is manual. Incident response: disable affected accounts, revoke sessions, preserve audit evidence, rotate secrets and assess exposure. No compliance certification claimed.

Administrators are organization memberships. Allowed sensitive operations are scoped audit review and dispute resolution, each audited with actor, organization and reason. No platform-wide grant in this prototype. Admin membership grants no operational transition, financial write or receipt acknowledgement.

Phase 03 validates the active organization header against locked membership and organization rows. Order detail, transitions, history, counts and listing share the participant scope. Restricted administrators have no procurement grant. Supplied buyer identity, client-calculated totals and unknown body fields are rejected. The local single-worker mutation limiter returns 429 above 120 requests per actor per minute. Multi-worker deployment would require coordinated rate limiting.

Phase 04 stock, quotation, cost and entitlement reads and writes require the designated FPO coordinator. Farmer IDs are checked against the scoped inventory. Tenant scope is derived from verified membership. Buyers can retrieve only aggregate progress on their own orders. Private financial and availability events are excluded from buyer history. The query cache is scoped to verified user and organization, and the API continues to send Cache-Control: no-store.
