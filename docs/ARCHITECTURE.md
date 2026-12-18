# Architecture
Modular monolith. React/Vite SPA served over HTTPS, FastAPI REST API, PostgreSQL authoritative state. Supabase Auth JWT and private object storage in hosted mode; isolated local auth/storage adapters for demos. SQLAlchemy and Alembic own schema; no browser writes to business tables.
```mermaid
flowchart TD
 B[Buyer PWA] --> A[FastAPI REST]
 C[Coordinator PWA] --> Q[Dexie drafts and outbox]
 Q --> A
 D[Admin UI] --> A
 A --> M[Orders / Allocation / Pricing / Fulfilment / Ledger]
 M --> P[(PostgreSQL)]
 M --> S[Private evidence storage]
 A --> T[Token verification]
```
## Boundaries
API routers call domain services; services enforce permissions and invariants inside database transactions; repositories handle persistence. Pydantic request/response schemas separate from ORM. Frontend features use typed API client and TanStack Query; offline outbox separate from server cache. Use integer paise and integer grams; ISO UTC timestamps, display Asia/Kolkata. UUID identifiers. Server clock authoritative. One order has one shipment in MVP. Use row locks on order and affected ledger rows for concurrent mutations; optimistic version checks on mutable records. Audit entries written in same transaction. No distributed services.
## Repository
frontend/src/{features,components,offline,locales,services}; backend/app/{api,domain,models,schemas,security}; backend/tests; migrations; scripts; docs. Docker Compose local; hosted frontend/API/database optional. Health endpoint exposes no secrets. API errors use stable codes and request IDs. Architecture decisions tracked in DECISIONS.md.

Freeze shipment lines and validate synchronized collection versions inside the dispatch transaction. Allocate rounded order totals using exact largest-remainder arithmetic. Separate estimates from confirmed costs and retain immutable adjustment history.
