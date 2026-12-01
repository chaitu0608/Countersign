#!/usr/bin/env bash
# Boot the live stack locally: Postgres 16, Redis, Alembic migrations, FastAPI (:8000), ARQ worker, Next.js (:3000).
# Usage: scripts/run_stack.sh start|stop
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$ROOT/.run"; mkdir -p "$LOG"
PG=${PG_BIN:-/usr/lib/postgresql/16/bin}
PGDATA="$ROOT/.pg/data"
export HF_HUB_DISABLE_XET=1 HF_HOME="$ROOT/.hf" NEXT_TELEMETRY_DISABLED=1
# shellcheck disable=SC1091
[ -f "$ROOT/.env" ] && { set -a; . "$ROOT/.env"; set +a; }

wait_http() { for _ in $(seq 1 120); do curl -sf "$1" >/dev/null && return 0; sleep 1; done; echo "timeout waiting for $1" >&2; return 1; }

stop() {
  for f in api worker web; do [ -f "$LOG/$f.pid" ] && kill "$(cat "$LOG/$f.pid")" 2>/dev/null || true; rm -f "$LOG/$f.pid"; done
  # Anything still holding the ports (e.g. a server started outside this script)
  for port in 3000 8000; do fuser -k "$port/tcp" >/dev/null 2>&1 || true; done
  sleep 1
}

start() {
  stop
  if ! pg_isready -h localhost -p 5432 -q 2>/dev/null; then
    if [ ! -d "$PGDATA" ]; then
      mkdir -p "$ROOT/.pg"; chown -R postgres:postgres "$ROOT/.pg"
      su postgres -c "$PG/initdb -D $PGDATA -A trust -U postgres" >/dev/null
    fi
    su postgres -c "$PG/pg_ctl -D $PGDATA -l $ROOT/.pg/log -o '-p 5432 -k /tmp' start" >/dev/null
    for _ in $(seq 1 30); do pg_isready -h localhost -p 5432 -q && break; sleep 1; done
  fi
  # role and database are ensured on every start (also when Postgres was already running)
  psql -h localhost -U postgres -tc "SELECT 1 FROM pg_roles WHERE rolname='ks'" | grep -q 1 || psql -h localhost -U postgres -c "CREATE ROLE ks LOGIN PASSWORD 'ks'" >/dev/null
  psql -h localhost -U postgres -tc "SELECT 1 FROM pg_database WHERE datname='countersign'" | grep -q 1 || psql -h localhost -U postgres -c "CREATE DATABASE countersign OWNER ks" >/dev/null
  redis-cli ping >/dev/null 2>&1 || redis-server --daemonize yes --port 6379 >/dev/null
  # shellcheck disable=SC1091
  . "$ROOT/.venv/bin/activate"
  (cd "$ROOT/backend" && alembic upgrade head >/dev/null 2>&1)
  cd "$ROOT"
  nohup uvicorn backend.app.api.main:app --host 0.0.0.0 --port 8000 > "$LOG/api.log" 2>&1 < /dev/null & echo $! > "$LOG/api.pid"
  nohup arq backend.app.worker.WorkerSettings > "$LOG/worker.log" 2>&1 < /dev/null & echo $! > "$LOG/worker.pid"
  cd "$ROOT/frontend"
  nohup npx next start -p 3000 > "$LOG/web.log" 2>&1 < /dev/null & echo $! > "$LOG/web.pid"
  cd "$ROOT"
  wait_http http://localhost:8000/api/v1/health
  wait_http http://localhost:3000/
  echo "stack up: api :8000, web :3000, worker pid $(cat "$LOG/worker.pid")"
}

case "${1:-start}" in start) start ;; stop) stop ;; *) echo "usage: $0 start|stop"; exit 2 ;; esac
