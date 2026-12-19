# REST API v1
Prefix /api/v1. Bearer auth; JSON; UUIDs; grams and paise integers. Mutations accept Idempotency-Key and expected_version where applicable. Success 200/201; errors {code,message,request_id,details}; 401 unauthenticated, 403 forbidden, 404 inaccessible resource, 409 version/state conflict, 422 invalid input. List endpoints paginated. OpenAPI generated from schemas and checked against frontend types.
| Method/path | Actor | Body / result |
|---|---|---|
| GET /me | all | memberships and locale |
| GET/POST /orders | participants / buyer | list / FPO, commodity, grade, requested_g, price_paise_per_kg, deadlines |
| GET /orders/{id} | participants | aggregate and version |
| POST /orders/{id}/confirm | coordinator | terms_version, expected_version |
| GET/POST /farmers | coordinator | own registry / display_name |
| PUT /orders/{id}/commitments | coordinator | farmer_id and committed_g array, version |
| POST /orders/{id}/estimate | coordinator | estimated costs, rejection_g, trader quote; calculated result |
| POST /orders/{id}/costs | coordinator | category, responsible party, amount_paise, estimate/actual, status, source reference, expected_version; audit actor/time server assigned |
| POST /orders/{id}/collections | coordinator | farmer_id, measured_g, eligible_g, grade, evidence_id |
| POST /orders/{id}/dispatch | coordinator | collection IDs, transporter_label, version |
| POST /orders/{id}/acceptance | buyer | per-shipment-line accepted_g, rejected_g, reason |
| POST /orders/{id}/payments | buyer | amount_paise, external_ref |
| POST /payments/{id}/acknowledge | coordinator | acknowledgement, version |
| POST /orders/{id}/payouts | coordinator | farmer_id, amount_paise, reference |
| POST /orders/{id}/close | coordinator | version |
| POST /orders/{id}/disputes | participants | reason |
| POST /disputes/{id}/resolve | admin | resolution, reason; no direct ledger rewrite |
| POST /evidence | coordinator | multipart image; authorized order ID |
| POST /sync | coordinator | ordered operations with IDs, type, payload, expected_version |
| GET /farmers/{id}/statement | coordinator | due, paid, deductions, order lines |
| GET /analytics/summary | scoped users | metric values, denominators, period |
## Sync response
Per operation: operation_id, status applied/duplicate/conflict/invalid, server_version, error. Same ID and payload returns prior result; changed payload with same ID conflicts. Stop dependent operations on conflict. Never expose another tenant's data in errors.

Dispatch checks expected version, synchronized collections, eligible grams and blocking conflicts in one online transaction and returns immutable shipment lines. Settlement uses confirmed actual farmer costs exactly once. Finalized costs require linked audited adjustments. Foundation exposes GET /health/live, GET /health/ready, POST /auth/demo, GET /me and GET /organizations/{org_id}/farmers (coordinator, paginated) under /api/v1.

In local demo mode POST /auth/demo sets a 30-minute HttpOnly cookie scoped to /api/v1/auth/demo. POST /auth/demo/session returns the verified bearer token for that cookie. POST /auth/demo/logout expires it. Both require the configured UI Origin. These two routes are absent in hosted mode. Protected business endpoints continue to accept bearer authentication.
