# Database contract
All IDs UUID; timestamps timestamptz; monetary fields bigint paise, quantities bigint grams. Positive quantities, nonnegative costs. Every mutable aggregate has version integer. Foreign keys restrict deletion of transaction records.
| Table | Required fields / constraints |
|---|---|
| organizations | id, name, type FPO/BUYER |
| memberships | user_id, org_id, role; unique pair |
| farmers | id, fpo_id, display_name, active |
| orders | id, buyer_org_id, fpo_id, commodity, grade, requested_g, price_paise_per_kg, delivery_due, payment_due, status, version, terms_version |
| commitments | order_id, farmer_id, committed_g; unique pair |
| collections | id, order_id, farmer_id, measured_g, eligible_g, grade, evidence_id, operation_id unique |
| shipments | id, order_id unique, dispatched_g, transporter_label, dispatched_at |
| shipment_lines | id, shipment_id, collection_id unique, farmer_id, dispatched_g, grade; immutable collection snapshot |
| acceptance_lines | shipment_line_id unique, accepted_g, rejected_g, reason; sum equals line dispatched_g |
| costs | id, order_id, category, amount_paise, borne_by, estimated_or_actual, status, recorded_by, created_at, unique source reference per order; linked immutable adjustments carry signed delta, actor and reason |
| trader_quotes | order_id, price_paise_per_kg, grade, quoted_at, payment_terms |
| payments | id, order_id, amount_paise, external_ref, reported_by, acknowledged_by, status; unique order/ref |
| payouts | id, order_id, farmer_id, amount_paise, reference, recorded_by; unique order/ref |
| disputes | id, order_id, reason, status, resolution |
| evidence | id, order_id, storage_key, mime, size, uploader |
| audit_events | id, actor, org_id, entity_id, action, reason, safe_diff, created_at |
| operations | actor_id, operation_id, payload_hash, response; unique actor/operation |
## Cross-row rules
Order and farmer must belong to same FPO. Commitment sum <= requested weight; eligible <= measured; shipment weight equals selected eligible collection weights; acceptance per line sums to dispatched line weight. Use transactional locks and checks, not frontend validation. Payments acknowledged <= amount due; payouts <= entitlement and available acknowledged funds after costs. No destructive deletes for finalized records. Terms and financial adjustments require immutable history. Migration and seed scripts must be repeatable; test against real PostgreSQL.

Net and allocated entitlement may be signed. Posted costs and payments use nonnegative magnitudes. Settlement must count each confirmed actual cost and authorized adjustment exactly once. Foundation owns organizations, memberships, farmer identities and audit events. Transaction tables are added with their owning phases.

## Phase 03 migration 0003

products stores stable UUID, English and Hindi names, supported grades, active flag and kg unit. buyer_suppliers has a composite primary key on buyer_org_id and fpo_id. orders references that pair and the product, stores a commodity snapshot, grade, INR, requested grams, paise/kg, destination, delivery and payment calendar dates, payment term, creator, confirmer, timestamps, version and terms_version. A sequence generates unique GS references. Sequence gaps are expected after a rolled-back transaction. Organization/creation indexes support scoped lists. Audit history has an entity index.

Quantity is limited to 1–1,000,000,000 g and price to 1–100,000,000 paise/kg. The positive bigint product stays inside PostgreSQL bigint range. The generated bigint gross_paise column computes (requested_g × price_paise_per_kg + 500) / 1000 with integer division. This rounds once, half up. It is the gross value of requested commercial terms. Actual settlement remains a later phase. A trigger rejects changes to submitted commercial terms and protects existing confirmation evidence. Status constraints currently admit REQUESTED, CONFIRMED and CANCELLED.

operations stores a unique actor/operation UUID pair, normalized intent hash and successful response. An actor/key advisory transaction lock serializes replay. Order transitions also lock the scoped order row and verify its version. Order, audit and replay entries commit atomically. New tables have row-level security enabled and hosted browser roles receive no direct grants. Migration 0003 is forward-only to preserve commercial history.

## Phase 04 migration 0004

farmer_availability stores versioned capacity per (farmer_id, product_id, grade). commitments has a primary key on (order_id, farmer_id), positive committed_g and a farmer index. FPO and grade come from the order. A scoped order row lock serializes transitions and cancellation. A transaction advisory lock keyed by FPO/product/grade serializes changes to shared stock across orders. Re-read capacity after locking. Multi-query reads use repeatable-read snapshots. The audit event and replay receipt share the mutation transaction.

estimates records one immutable input revision per save, with order version, rejection, salvage, author and creation time. costs records estimated categories and responsible parties per revision. trader_quotes stores the optional price, grade, quantity, commodity, dates and payment terms for that revision. New tables enable RLS and revoke direct access by hosted browser roles. The order status constraint now admits ALLOCATED. Downgrade is forward-only to protect reservations and commercial history.
