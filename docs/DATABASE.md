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
