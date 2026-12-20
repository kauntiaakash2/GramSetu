# GramSetu

Sold before it leaves the village. The bilingual Phase 02 workspaces include a coordinator farmer registry, buyer and restricted administrator overviews, and account settings. The foundation provides local or Supabase authentication, membership lookup, a coordinator-scoped farmer registry and separate liveness and database readiness checks.

## Native WSL setup

Run from the repository root. Tested with Ubuntu 22.04 on WSL2, Python 3.13, Node 24/npm 11 and PostgreSQL 14. On an Ubuntu machine missing the server or client, the owner may install both with `sudo apt-get update && sudo apt-get install postgresql-14 postgresql-client-14`. The local setup runs its own user-owned cluster through a private Unix socket. It leaves system clusters alone.

In one terminal, start the private database and leave it running. Use Ctrl+C to stop it. Set PG_BIN for another PostgreSQL binary directory.

```sh
scripts/native-db.sh
```

In a second terminal, run the following once for a fresh checkout. The environment generator creates an owner-readable .env and refuses to overwrite it. The database and local credentials persist across restarts.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.lock
createdb -h "$PWD/.local/native/socket" -p 55433 gramsetu
.venv/bin/python scripts/local-env.py "postgresql+psycopg:///gramsetu?host=$PWD/.local/native/socket&port=55433"
npm ci --prefix frontend
```

Apply migrations, seed fixtures and start the API. Seed is repeatable and rejects collisions. Readiness requires the expected database revision.

```sh
.venv/bin/alembic -c backend/alembic.ini upgrade head
PYTHONPATH=backend .venv/bin/python -m app.seed
.venv/bin/uvicorn app.main:create_app --app-dir backend --factory --host 127.0.0.1 --no-access-log
```

Start the web client in another terminal. Open http://127.0.0.1:5173. Use a synthetic account name from coordinator, buyer, admin, coordinator-b or buyer-b. Retrieve the corresponding local password privately, for example with `PYTHONPATH=backend .venv/bin/python -m app.seed --password-for coordinator`. The local adapter keeps the active bearer in memory and restores it after reload via a 30-minute HttpOnly cookie. Use the same loopback hostname for both servers. The production frontend requires hosted authentication configuration.

```sh
npm run dev --prefix frontend
```

## Verification

Use the dedicated seeded local database. The backend tests exercise concurrent seed operations on it.

```sh
.venv/bin/alembic -c backend/alembic.ini check
PYTHONPATH=backend .venv/bin/pytest -q backend/tests
.venv/bin/ruff check backend scripts
npm run lint --prefix frontend
npm test --prefix frontend
npm run typecheck --prefix frontend
npm run build --prefix frontend
curl -fsS http://127.0.0.1:8000/api/v1/health/live
curl -fsS http://127.0.0.1:8000/api/v1/health/ready
```

## Docker Compose

With an operational Docker engine and Compose v2, generate the private .env as above (or run `.venv/bin/python scripts/local-env.py` for Compose only), then run `docker compose up --build`. Compose uses its own database URL, persistent database and evidence volumes, applies migrations, seeds local fixtures and publishes loopback ports 5173 and 8000. Run `docker compose down` to stop the stack while preserving its data. Compose execution remains unverified in this WSL installation.

## Configured Supabase environment

Use a separate database and set APP_ENV=production, AUTH_MODE=supabase, DATABASE_URL, SUPABASE_ISSUER (project URL ending in /auth/v1), SUPABASE_AUDIENCE and CORS_ORIGIN. Supply VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and VITE_API_BASE to the frontend at build time. Only the publishable key belongs there. Use asymmetric project signing keys, HTTPS and explicitly provisioned database memberships matching verified subjects. Keep the application database outside browser-accessible schemas or restrict grants. The API reads identity and organization permissions on the server. No hosted project was provisioned or tested. Evidence upload and storage operations belong to Phase 05.

For the browser smoke test, start both servers, install the matching browser with `(cd frontend && npx playwright install chromium)`, then run `node frontend/checks/session.mjs`. Alternatively set CHROMIUM_PATH to a compatible installed Chromium executable. The check signs in and out through the live UI using the generated fixture password.

Run `node frontend/checks/workspaces.mjs` with the same servers and Chromium configuration for the Phase 02 role, accessibility and responsive checks. This refreshes screenshots in `docs/artifacts/phase02/`. See [the UI inventory](docs/UI_INVENTORY.md) for routes, permissions, translation coverage and verification limits.

## Phase 03 procurement

With the native database running, apply revision 0003 and rerun the local seed from the repository root. Restart the API before opening the buyer or coordinator workspace.

```sh
.venv/bin/alembic -c backend/alembic.ini upgrade head
.venv/bin/alembic -c backend/alembic.ini check
PYTHONPATH=backend .venv/bin/python -m app.seed
```

Run `node frontend/checks/orders.mjs` with the same Chromium setup as the session check. The script creates two synthetic orders through the live UI and writes screenshots under docs/artifacts/phase03. For isolation, point DATABASE_URL at a separate migrated, seeded database when starting the API. GRAMSETU_UI_URL selects the test UI origin, VITE_API_BASE selects the API and CORS_ORIGIN must match the UI origin. The manual scenario is in [DEMO.md](docs/DEMO.md).

## Phase 04 farmer allocation and estimates

Apply migrations through 0004 using the upgrade and seed commands above. Use a confirmed order to manage availability, reserve stock and compare a provisional net price with a dated trader quote. Run the live allocation check on a disposable seeded PostgreSQL database with all five grade A lots available. It covers the buyer request, coordinator confirmation, scenario calculation, allocation finalization and buyer-visible progress. Instructions and expected amounts are in [the demonstration guide](docs/DEMO.md).
