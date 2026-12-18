#!/usr/bin/env bash
# Run from repository root. Dedicated local PostgreSQL, using peer auth.
set -euo pipefail
pg_bin="${PG_BIN:-/usr/lib/postgresql/14/bin}"
db_root="$PWD/.local/native"
install -d -m 700 "$db_root" "$db_root/socket"
if [[ ! -f "$db_root/data/PG_VERSION" ]]; then
  "$pg_bin/initdb" -D "$db_root/data" --auth-local=peer --auth-host=reject --no-locale -E UTF8
fi
exec "$pg_bin/postgres" -D "$db_root/data" -k "$db_root/socket" -p 55433 -c listen_addresses=''
