# Progress
Status: Phase 03 demand and confirmation gate passed on native PostgreSQL. Phase 04 awaits approval.

| Phase | Status | Evidence |
|---|---|---|
| 00 Specification | Approved 2026-12-19 | Amended contract review in DECISIONS.md |
| 01 Foundation | Passed on native PostgreSQL | Migration, isolation, auth, browser login and build results below |
| 02 UI shell | Gate passed | Bilingual live workspaces, permission checks, responsive and accessibility results below |
| 03 Orders | Gate passed | Migration 0003, golden two-account browser workflow, isolation, rollback and race tests |
| 04 Allocation and pricing | Pending | None |
| 05 Fulfilment | Pending | None |
| 06 Offline | Pending | None |
| 07 Ledger | Pending | None |
| 08 Analytics | Pending | None |
| 09 Release | Pending | None |

## Handoff log
Record date, changed files, commands and exit codes, failed checks, decisions, blockers and next action after each phase.

### 2026-12-18 · Phase 00

Reviewed AGENTS.md, MASTER_PROMPT.md, README.md, all 16 docs and phase prompts 00 and 01. No preceding gate. The initial main branch had no commits and 29 untracked specification files. No application, dependency manifests, lockfiles, migrations, Compose configuration or test suites were present. Changes are limited to docs/DECISIONS.md and docs/PROGRESS.md.

| Command or probe | Actual result |
|---|---|
| pwd, ls -la, git status --short --branch, rg --files, git ls-files --others --exclude-standard, cat of specifications | Inspection succeeded (exit 0). |
| CLI version inventory and python3 importlib.metadata probe | Inventory completed (exit 0). Node 24.13.0, npm 11.6.2, Python 3.13.11. The pip CLI targets Python 3.10. Pytest CLI 9.2.0 is available but pytest, FastAPI, SQLAlchemy, Alembic and psycopg distributions are absent from python3. Use an interpreter-specific locked environment in Foundation. |
| docker compose version | Exit 1. Docker CLI and standalone Compose probes report unavailable WSL integration. Neither psql nor postgres is on PATH. A working Compose environment is required to verify fresh setup. |
| python3 inline integer and Fraction assertions | Exit 0. Both golden net amounts, rates and percentage comparisons, five full-acceptance payouts and the remaining balance after the first acknowledgement match BUSINESS_LOGIC.md. This checks specification arithmetic only. |

No pytest, Vitest, Playwright, authorization, build or database integration suite exists to execute. Hosted credentials are optional for local development. The research PDFs referenced by RESEARCH.md are absent from the kit. Field evidence and organizer rules remain unverified.

Gate pending approval of the baseline and proposed resolutions in DECISIONS.md. Next is Phase 01 Foundation after approval. Its acceptance checks require a fresh Compose setup, real PostgreSQL, migration and repeatable seed, invalid-token rejection and two-tenant isolation.

### 2026-12-19 · Approved amendments and Phase 01 gate

Specification-only baseline commit `6b35470` contains all 29 original kit files, including amended PRD, ARCHITECTURE, DATABASE, API, BUSINESS_LOGIC, SECURITY, OFFLINE_SYNC, TESTING, DEMO, DECISIONS and PROGRESS. The initial sandbox Git write returned 128; the authorized retry staged only the specification kit and committed successfully. Foundation changes are in the working tree.

**Inventory.** Ubuntu 22.04.5 LTS on WSL2 kernel 6.6.87.2, Python 3.13.11 in Conda, another Conda environment named ml, Node 24.13.0 and npm 11.6.2. No pre-existing project venv, .env, PG connection variables, password file or service configuration was detected in the inventoried locations. The new dependency environments are project-local. PostgreSQL 14.25 client, server and initdb are installed. The separate Conda pg_config reports 17.6. The system cluster is online but its default peer connection returned exit 2 (no matching role). Used a new private socket and cluster. No privileged package installation or system service changes. Docker and Compose commands return exit 1 in this WSL distribution.

**Changed files.** Foundation modifies README.md, docs/DEPLOYMENT.md, docs/DECISIONS.md and this log. New root files are .env.example, .gitattributes, .gitignore, ruff.toml and compose.yaml. New backend files include the Dockerfile and .dockerignore, requirements.in/.lock, alembic.ini, migrations/env.py and script.py.mako, revisions 0001 and 0002, app/{__init__,config,db,main,security,seed}.py and tests/test_foundation.py. Frontend adds its Dockerfile and .dockerignore, package.json and lockfile, index.html, tsconfig.json, vite.config.ts, components.json, eslint.config.js, src/{api.ts,api.test.ts,main.tsx,style.css} and checks/session.mjs. Scripts include native-db.sh and local-env.py.

| Actual command or check (run from repository root unless noted) | Exit and result |
|---|---|
| python3 -m venv .venv, .venv/bin/pip install -r backend/requirements.in, pip freeze, .venv/bin/pip install -r backend/requirements.lock, .venv/bin/pip check | 0. Resolved dependencies in an isolated environment, pinned versions and verified the installed lock. |
| npm install --prefix frontend and npm ci --prefer-offline --no-audit --no-fund (frontend) | Final runs 0. An intermediate resolver attempt returned 1 (unavailable transitive lint version). Pinned typescript-eslint. Initial overlapping installs produced an incomplete type declaration; clean locked installation fixed it. |
| scripts/native-db.sh, createdb, scripts/local-env.py | Private PostgreSQL process started; database creation and private config generation exited 0. Initial detached pg_ctl process ended with its sandbox command, so createdb first failed (1). Documented foreground process works across terminals. |
| .venv/bin/alembic -c backend/alembic.ini upgrade head and check | Both 0, including on a second empty database. Applied 0001 and 0002; no detected schema drift. |
| PYTHONPATH=backend .venv/bin/python -m app.seed (twice) | 0 both times. Four orgs, five memberships and six growers across two tenant pairs. Conflicting rows cause an error; concurrent seed calls serialize. |
| PYTHONPATH=backend .venv/bin/pytest -q backend/tests | 0, 15 passed. Real PostgreSQL tenant and role checks, concurrent seed, collision preservation, login, token expiry/signature/claims, production guard, liveness and failed DB readiness. Asymmetric signature test supplies a synthetic verification key. Starlette emitted a test-client dependency deprecation warning. |
| Uvicorn factory startup and curl -fsS on /api/v1/health/live and /health/ready | Process started; HTTP 200 and curl exit 0 on the migrated database. Unavailable database yields HTTP 503 and liveness remains 200 in the regression test. |
| npm run dev --prefix frontend; curl localhost web entrypoint | Vite started; HTTP 200. |
| CHROMIUM_PATH=<installed headless Chromium> node frontend/checks/session.mjs | 0. Protected route redirected to login, real coordinator credentials loaded a scoped PostgreSQL membership and sign-out returned to login. |
| npm test --prefix frontend, npm run lint --prefix frontend, npm run typecheck --prefix frontend, npm run build --prefix frontend | 0 each. Two Vitest contract checks passed. Vite production bundle built; Rollup removed two dependency annotations. npm warned about ESLint 9 support. |
| .venv/bin/ruff check backend scripts and ruff format --check backend scripts | Passed after import/style fixes and FastAPI dependency annotation changes. |
| git check-ignore, git diff --check and an exact-value scan of repository inputs and frontend/dist | 0. Generated demo secret and database password absent, local state ignored, no private key marker or Supabase secret key prefix in bundle. Scan limited to named patterns and generated secrets. |

**Limits and next action.** Native acceptance passed. Compose startup remains unverified. Live Supabase token issuance, key discovery and private object storage have no external integration evidence. The local setup assumes a trusted OS user. The single-process demo login throttle is for isolated local use. UI shell, locale resources, evidence handling and financial lifecycle implementations belong to later phases. No transaction behavior or field impact is claimed at this gate. Phase 02 requires explicit approval.
Foundation baseline verified and committed locally as `bd9a917` before Phase 02 application changes.

### 2026-12-19 · Phase 02 gate

Verified specification commit `6b35470`, reviewed foundation inputs and ignored local state, added dump exclusions, then committed the approved foundation locally as `bd9a917`. Before that commit, 15 PostgreSQL backend tests, two frontend tests, type checking, lint and the build passed. Phase 02 changes are ready for review in the working tree.

**Behavior and files.** Implemented sign-in, three protected workspaces, account settings, membership context and a searchable paginated coordinator registry. Shared controls, route permissions, translation resources, local fonts and responsive layouts are documented in UI_INVENTORY.md. New frontend source groups are src/auth, components, features, layout and locales; changed src/main.tsx, src/api.ts and src/style.css. Updated package.json and package-lock.json, checks/session.mjs, and added checks/workspaces.mjs. Added public/art/fields.webp and nine desktop/mobile captures under docs/artifacts/phase02. Backend changes are limited to app/main.py (local session cookie, restore/logout and origin checks) and tests/test_foundation.py. Updated README, API, DESIGN_SYSTEM, DECISIONS and this report. No schema or business-role changes.

| Command or check | Result |
|---|---|
| PYTHONPATH=backend .venv/bin/pytest -q backend/tests | Exit 0, 16 passed with real PostgreSQL; existing Starlette test-client deprecation warning |
| .venv/bin/ruff check backend scripts | Exit 0 |
| npm test --prefix frontend | Exit 0, 10 tests, including language parity, validation, states, role filtering and cache cleanup |
| npm run typecheck --prefix frontend; npm run lint --prefix frontend; npm run build --prefix frontend | Each exited 0; Vite bundled local fonts and stripped two Zod annotation comments |
| node frontend/checks/session.mjs | Exit 0 with local Chromium, API and PostgreSQL. Existing coordinator sign-in, membership and sign-out regression exercised through the new account menu |
| node frontend/checks/workspaces.mjs | Exit 0 with the same services. Verified all roles, zero registry fetches for buyer/admin, role-denied routes, search, Hindi persistence across reload, retry after an interrupted registry request, invalid-session recovery and tenant switch to the second coordinator |
| Responsive and accessibility checks in workspaces.mjs | All five specified sizes passed overflow checks on login, three workspaces, settings and registry. Mobile navigation targets met 48 px and final content could scroll above the fixed bar. English screens and Hindi registry reported zero violations for selected axe WCAG A/AA tags. Escape restored focus to the mobile More trigger |
| Keyboard and visual review | Inspected nine final Chromium captures. At 390 px, Tab reached language, account, password and submit in order with visible solid focus outlines. Enter on an empty form produced two required-field announcements |
| Credential exposure and git diff --check | Exit 0. Scanned tracked/untracked source inputs and the production bundle for generated fixture passwords, demo secret and DB password; verified absence of local restore/logout paths and Supabase secret-key prefix in bundled JS |

**Resolved during verification.** At 360 px and 200% CSS zoom, the account button overflowed the header. Allowing the header actions to wrap fixed the original failing check. Recaptured screenshots after the dev server finished updating the page.

**Limits.** The role and session tests use the isolated demo adapter. Live hosted Supabase auth and Compose startup remain unverified. Accessibility evidence covers Chromium, keyboard interactions, visual review and automated rules; physical-device and screen-reader testing remain outstanding. No operational transaction features were added. Proposed Phase 02 commit: `Build bilingual role-scoped workspaces and farmer registry`. Next gate is Phase 03 Orders, subject to explicit approval.
Phase 02 approved and committed as `2330418` after the baseline regression suites passed.

### 2026-12-19 · Phase 03 gate

Verified bd9a917, reviewed Phase 02 work, checked Git exclusions and scanned for generated secrets. Baseline regression results were 16 backend tests, 10 frontend tests and successful session and workspace browser suites. Committed Phase 02 locally as 2330418. Phase 03 changes remain in the working tree. Proposed commit: `feat: persist buyer demand and coordinator order decisions`.

**Delivered.** Revision 0003 adds the product catalogue, buyer/FPO allowlist, orders, idempotency records, scoped indexes, reference sequence and immutable-terms trigger. Existing organizations, farmers, memberships and audit records were preserved. The seed adds Tomato and two deterministic supplier relationships. API.md lists the routes. BUSINESS_LOGIC.md records permitted transitions, required reasons and actor roles. Browser forms, history, status filters and workspace aggregates use authenticated API calls in both languages.

**Changed files.** Backend changes cover app/db.py, app/main.py, app/seed.py, the new app/procurement.py, migrations/versions/0003_procurement.py and tests/test_procurement.py. Frontend changes cover src/api.ts, src/features/orders/{Orders.tsx,data.ts,data.test.tsx}, src/layout/Workspace.tsx, src/locales/index.ts, src/style.css and checks/{orders,workspaces}.mjs. Added scripts/check-demo-exposure.py and six PNGs in docs/artifacts/phase03. Updated README.md and docs/{API,BUSINESS_LOGIC,DATABASE,DECISIONS,DEMO,PROGRESS,SECURITY,TESTING,UI_INVENTORY}.md.

| Actual command or check | Result |
|---|---|
| .venv/bin/alembic -c backend/alembic.ini upgrade head and check | Exit 0 upgrading the existing native schema and migrating a new empty native database. No new upgrade operations detected. Seed completed on both. |
| PYTHONPATH=backend .venv/bin/pytest -q backend/tests | Exit 0, 45 tests passed on PostgreSQL. Concurrent duplicate submission produced one order and event. Confirm/confirm and confirm/cancel races each produced one winner and one 409. Injected transaction failure rolled back order, audit and operation writes. |
| .venv/bin/ruff check backend scripts and ruff format --check backend scripts | Exit 0 for both. |
| npm test --prefix frontend | Exit 0, 13 passed. Coverage includes exact unit conversion, preview, validation, status conflict handling, scoped invalidation and session cleanup. |
| npm run typecheck, lint and build (frontend) | Exit 0 for each. Vite reported a 520.75 kB minified entry chunk (163.47 kB gzip) and two removed Zod annotations. |
| node frontend/checks/session.mjs and node frontend/checks/workspaces.mjs | Exit 0 with the installed Chromium executable. Historical Phase 02 screenshots were preserved by redirecting regression captures. |
| node frontend/checks/orders.mjs | Exit 0 against the API and native database, including a separate fresh synthetic demonstration database. Two accounts observed persisted confirmation; buyer confirmation returned 403 and unrelated coordinator detail returned 404. A second request was cancelled. Five viewport widths, English/Hindi detail, axe checks and six captures passed. |
| PYTHONPATH=backend .venv/bin/python scripts/check-demo-exposure.py | Exit 0. No matching local fixture credentials in repository inputs or built assets; production JS marker checks passed. |

The 500 kg order at ₹20/kg stored 500,000 g and 2,000 paise/kg. PostgreSQL returned 1,000,000 paise (₹10,000) on submission and retained that gross on confirmation. The initial browser denial check matched Vite's HTML route and saw HTTP 200. Narrowing it to the versioned API path verified the actual 404. Reviewed the final form, list, review, confirmed, mobile and Hindi captures. The existing Starlette test-client deprecation warning remains. Compose startup, live hosted Supabase auth, physical devices and screen readers remain unverified. Phase 04 allocation requires explicit approval.
Phase 03 approved and committed locally as `aa25256` after the Phase 04 baseline checks.

## Phase 04 — verification complete, awaiting approval (2026-12-20)

Verified Phase 02 commit 2330418. The Phase 03 baseline passed 45 backend tests, 13 frontend tests and three browser checks before local commit aa252566cf22d8d517021fba342c6c85d1d34371. Phase 04 remains in the working tree.

**Implementation.** Coordinators can register growers, record commodity/grade capacity, apply a read-only proposal, save partial commitments, revise or release reservations and finalize exact demand coverage. Estimated costs, dated quotes, rejection and salvage inputs produce provisional farmer entitlements. Buyers see aggregate allocation progress.

| Verification command | Result |
|---|---|
| .venv/bin/alembic -c backend/alembic.ini upgrade head and check | Exit 0 for the existing schema and fresh native PostgreSQL database. Revision 0004, no detected drift. |
| PYTHONPATH=backend .venv/bin/python -m app.seed and PYTHONPATH=backend .venv/bin/pytest -q backend/tests | Exit 0. Final independent run on gs_phase04_dec20_verify passed 57 tests. Cross-order competition and cancellation versus commitment each produced one successful write and one conflict. Replay, injected rollback, foreign farmer IDs, buyer privacy, restricted admin and stale versions passed. An earlier rollback test expected an uncaught exception. The corrected test asserts the API's redacted 500 and verifies unchanged stock, version and audit history. |
| .venv/bin/ruff check backend scripts and .venv/bin/ruff format --check backend scripts | Both exit 0. |
| npm test --prefix frontend | Exit 0, 14 tests passed. |
| npm run typecheck, lint and build --prefix frontend | Each exited 0. Vite warned about the 538.81 kB entry chunk and two removed Zod annotations. |
| node frontend/checks/session.mjs and node frontend/checks/workspaces.mjs | Both exited 0 on Chromium. Session, tenant, keyboard, network failure, layout and axe checks passed. |
| GRAMSETU_ALLOCATION_CHECK=1 node frontend/checks/orders.mjs | Exit 0 against the live API and PostgreSQL with regression artifacts redirected. Buyer submission, confirmation, reservation, sensitivity, saved estimate, finalization, account switching and release passed. English/Hindi screens passed overflow checks at 360, 390, 768, 1024 and 1440 px and automated axe checks on the captured desktop layouts. |
| PYTHONPATH=backend .venv/bin/python scripts/check-demo-exposure.py | Exit 0. Local credential patterns and production bundle checks passed. |

**Synthetic fixture results.** At 500 kg and ₹20/kg, gross was ₹10,000. With ₹1,500 farmer-borne costs, estimated net was ₹8,500, ₹8,000, ₹7,500 and −₹500 at 0%, 5%, 10% and 90% rejection respectively. Trader alternative was ₹8,000. Parity was 25 kg rejected. Full-acceptance grower shares were ₹2,550, ₹2,040, ₹1,700, ₹1,360 and ₹850. Negative proceeds required review. Three equal weights shared 100 paise as 34/33/33. With 400 kg available, the server returned a 100 kg shortage and rejected finalization.

**Changed files.** Backend app/{allocation,economics,db,main,procurement,seed}.py, migration 0004_allocation_estimates.py, tests/{conftest,test_allocation,test_procurement}.py. Frontend src/api.ts, features/Farmers.tsx, features/orders/{Orders.tsx,data.ts}, features/allocation/{Allocation.tsx,Economics.tsx,data.ts,data.test.ts}, locales/index.ts, style.css and checks/{allocation,orders}.mjs. Updated README and docs/{API,BUSINESS_LOGIC,DATABASE,DECISIONS,DEMO,PROGRESS,SECURITY,TESTING,UI_INVENTORY}.md. Three synthetic screenshots are under docs/artifacts/phase04/.

**Limits and next action.** Capacity is per farmer, commodity and grade, with no harvest calendar. Estimates assume full-demand dispatch. Physical-device and screen-reader checks, Compose startup and live hosted Supabase authentication remain unverified. The Starlette test-client deprecation warning remains. Proposed commit: feat: reserve farmer capacity and compare provisional order economics. Phase 05 requires explicit approval.
