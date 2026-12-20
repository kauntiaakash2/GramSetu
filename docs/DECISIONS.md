# Architecture decision records
| ID | Decision | Rationale / tradeoff |
|---|---|---|
| ADR-01 | Modular monolith | Simpler deployment and atomic transactions; scale later |
| ADR-02 | PostgreSQL authoritative | Strong relational constraints; offline writes require reconciliation |
| ADR-03 | Offline drafts only | Prevent conflicting final commitments and financial writes |
| ADR-04 | External payment records | No custody or payment gateway dependency; manual acknowledgement |
| ADR-05 | Deterministic pricing | Explainable and testable; no ML training data |
| ADR-06 | One shipment/order | Limits complexity; multi-shipment deferred |
| ADR-07 | Local demo adapter | Reproducible without credentials; must never run in production |
| ADR-08 | Bihar/tomato provisional | Research-backed scope; field access may change |
Append dated decisions with alternatives, consequences and approval status.

## 2026-12-18 · Phase 00 contract review

The requested baseline is ADR-01 through ADR-08 and the version-one contracts in API.md, DATABASE.md, BUSINESS_LOGIC.md, SECURITY.md and OFFLINE_SYNC.md. The user authorized specification work only. The review identified rounding, cost, traceability, permissions and dispatch gaps.

The build uses React/TypeScript/Vite, Tailwind and shadcn/ui, TanStack Query, React Hook Form/Zod, i18next, Dexie and Workbox. FastAPI owns business writes through SQLAlchemy and Alembic on PostgreSQL. Hosted auth and private storage use Supabase when configured. The local Compose demo uses isolated auth and private storage, two unrelated buyer/FPO pairs and five contributing farmers. The larger PRD pilot population is a field hypothesis. No field data or external funds enter the prototype.

Confirmed terms precede allocation. Quality verification uses graded, measured and eligible collection quantities before one online dispatch. Buyer acceptance accounts for each shipped line. Offline records are drafts until acknowledged by the server. Payments and payouts record external events. Closure requires acknowledged buyer dues, reconciled entitlements and resolved disputes. UUIDs, integer grams and paise, UTC timestamps, server-side membership checks, version checks, row locks and atomic audit entries apply throughout.

## 2026-12-19 · Approved specification amendments

Accepted A1–A7. BUSINESS_LOGIC and TESTING define the rounding boundaries and three economics scenarios. DATABASE and API specify immutable shipment lines and audited actual costs. SECURITY limits administrators to scoped audit and dispute actions. OFFLINE_SYNC requires authoritative online dispatch validation. Phase 01 migrations cover identity, organization ownership, farmer registry and audit records; transaction aggregates arrive with their phases.

## 2026-12-19 · Foundation implementation

Used the approved native PostgreSQL option with a private Unix socket and OS peer authentication. The default system cluster lacks a role for this WSL user. The isolated cluster permits clean migration and repeatable integration checks without privileged installation or changes to the system service. Compose remains an alternative for machines with Docker. Foundation creates the ownership and audit schema; monetary amounts, signed outcomes and shipment quantities enter through migrations in the transaction phases. Local account passwords derive separately per synthetic account from a randomly generated machine-local secret. Hosted mode exposes only the verified-bearer path.

## 2026-12-19 · Phase 02 presentation and session restoration

The /me contract remains the authority for workspace access. A coordinator registry request is mounted only for a verified coordinator membership and keyed by user, organization and page. Session changes clear the query client. The UI uses organization IDs because /me does not return organization names. The browser stores only the language preference as application data.

To support reload in isolated local mode, demo login also sets a path-scoped HttpOnly, SameSite=Strict cookie with the existing token lifetime. Demo-only restoration and logout check the configured UI origin. Business endpoints continue to require verified bearer credentials. Hosted mode uses the Supabase SDK. No database migration or role change was needed.

## Phase 03 · Demand and confirmation

Phase 02 baseline 2330418 was approved before opening Phase 03. The kit specified organizations, memberships, audit events, order fields and statuses; no catalogue, order, operation or supplier relationship table existed. Under the Phase 03 allowlist instruction, deterministic buyer-a/village-a and buyer-b/village-b relationships authorize supplier selection. Existing synthetic org labels and IDs are preserved. The Tomato fixture uses synthetic A/B grades and pricing per kg. The initial payment term is BY_DUE_DATE with an explicit deadline. Delivery and payment are Kolkata calendar dates; events use timezone-aware timestamps.

The original state machine starts at REQUESTED. POST /orders submits the form directly. A coordinator decline uses CANCELLED with a distinct audit action. The pre-dispatch cancellation rule applies to both participating roles in the two active Phase 03 states. No terms edit endpoint exists. Aggregates derive from scoped order queries. Request gross and confirmed gross remain distinct from settlement results.

## Phase 04 — capacity and provisional economics

- Track stock per FPO farmer, commodity and grade across orders. Synthetic grade A capacities model a single available lot per farmer. Release or revise before the next reservation. Availability has no harvest date or replenishment schedule in this phase.
- Separate read-only proposals, explicit commitment replacement and full-coverage finalization. Lock the order before shared stock and include stock versions in the proposal snapshot so returning to an earlier quantity still invalidates an old proposal.
- Record estimated costs and quotes as complete immutable scenario revisions. Project full-demand dispatch even while allocations are partial. Show private farmer estimates after full commitment. Recalculate saved inputs against current commitments and the current Kolkata date.
- Compare nominal proceeds independently of payment timing. Compute parity in integer grams using the same rounded proceeds calculation as the estimate. Retain signed provisional outcomes for review.
