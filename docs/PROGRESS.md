# Progress
Status: Phase 01 native foundation gate passed. Awaiting approval for Phase 02.

| Phase | Status | Evidence |
|---|---|---|
| 00 Specification | Approved 2026-12-19 | Amended contract review in DECISIONS.md |
| 01 Foundation | Passed on native PostgreSQL | Migration, isolation, auth, browser login and build results below |
| 02 UI shell | Pending | None |
| 03 Orders | Pending | None |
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
