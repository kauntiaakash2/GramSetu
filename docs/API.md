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

## Phase 03 procurement

All routes below use /api/v1 and verified bearer identity. X-Organization-ID selects one of the actor's current database memberships. Without this header a single membership is inferred; multiple memberships require selection (422). Supplier eligibility comes from buyer_suppliers. Buyer and coordinator order reads are scoped at the database query. Administrators receive 403, an unrelated participant receives 404 on an individual order, and an unauthenticated request receives 401.

| Method and path | Caller and contract |
|---|---|
| GET /products | Participant. Active catalogue, localized names, grades and pricing unit. |
| GET /suppliers | Buyer. IDs and names of allowlisted FPOs for the verified buyer organization. |
| POST /orders | Buyer. Submit product_id, fpo_id, grade, requested_g, price_paise_per_kg, currency (INR), delivery_due, destination, payment_terms (BY_DUE_DATE) and payment_due. Returns the stored REQUESTED order with HTTP 201. |
| GET /orders | Participant. Optional status, offset and limit. Returns items and scoped filtered total, sorted by creation time and UUID descending. |
| GET /orders/summary | Participant. Per-status count, requested_g and gross_paise. Aggregate integer magnitudes are decimal strings to preserve precision across many orders. Missing status buckets represent zero. |
| GET /orders/{id} | Participant. Terms, authoritative gross, parties, versions, actors, timestamps and terminal reason. |
| GET /orders/{id}/history | Participant. Ordered events with actor, organization, timestamp, reason, request correlation and versioned state change. |
| POST /orders/{id}/confirm | Designated coordinator. expected_version and terms_version. |
| POST /orders/{id}/decline | Designated coordinator. expected_version and reason. |
| POST /orders/{id}/cancel | Participating buyer or coordinator. expected_version and reason. |

Catalogue, suppliers, history and order list accept offset >= 0 and limit 1–100. Every order mutation requires a UUID Idempotency-Key. Actor, verified organization, route, target and normalized body bind the replay result. Retry the same intent with the same key to receive the original acknowledgement. A reused key with changed intent, stale version or invalid transition returns 409. Refresh before making a new decision. Unknown request fields are rejected. A browser reload starts a new form; private order drafts and retry keys are held only in memory.

Procurement mutations are limited to 120 attempts per verified actor per minute per API worker. A 429 response means to wait and retry the same intent with its existing key.

## Phase 04 implemented allocation routes

All paths use the existing versioned prefix. A coordinator must belong to the order's designated FPO. The restricted administrator has no allocation capability.

| Method and path | Contract |
|---|---|
| POST /farmers | Coordinator registers a display_name in their verified FPO. Returns the generated ID and name. |
| GET /orders/{id}/allocation/progress | Participating buyer or coordinator. Returns only committed_g, requested_g, status and version. |
| GET /orders/{id}/allocation | Coordinator reads eligible capacity, existing reservations, proposed grams, shortage, order version and opaque snapshot. |
| PUT /orders/{id}/availability | expected_version, snapshot and lines of farmer_id and available_g. Changes the listed stock records. |
| PUT /orders/{id}/commitments | expected_version, snapshot, lines of farmer_id and committed_g, optional finalize. Omitted growers are released. An empty array releases all. |
| POST /orders/{id}/estimate/preview | Coordinator sends expected_version and scenario. Returns the projection without recording a revision. |
| POST /orders/{id}/estimate | Same input. Persists a complete immutable estimate revision including its estimated cost lines and optional dated quote. Returns a mutation receipt and calculated result. |
| GET /orders/{id}/estimate | Latest saved inputs, current version and projection using current commitments and quote validity. Before the first save, scenario and result are null. |

Persistent writes require Idempotency-Key. Stock and estimate editors accept CONFIRMED or ALLOCATED orders. A stale version or snapshot returns 409 and requires a fresh read. The scenario schema includes rejected_g, salvage_paise, salvage_note, costs and optional quote. Each cost uses category, borne_by and amount_paise. Exact rates use numerator and denominator strings. Missing or incomparable quotations return comparison=null. Buyer history excludes private cost and stock events and exposes only the public state change for commitment events. Separate actual cost posting under /costs belongs to a later phase.
