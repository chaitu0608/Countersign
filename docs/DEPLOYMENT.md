# Deployment

## Local (tested)
Linux with Postgres 16 and Redis: `scripts/run_stack.sh start`, then open http://localhost:3000.
macOS: see the README "Run it" steps (Homebrew Postgres/Redis; `run_stack.sh` is Linux-only).

## Docker Compose (written, not yet run)
`docker compose up --build` starts Postgres, Redis, the API, the worker and the web app. Train models first
(`backend/artifacts` is mounted), because images do not train on build.

## Hosted (suggested)
- Frontend: Vercel or any Node host; set `NEXT_PUBLIC_API_URL` at build time.
- Backend API + worker: Render, Railway, Fly.io or a VM; set `DATABASE_URL`, `REDIS_URL`, `KS_CORS_ORIGINS`.
- Postgres and Redis: managed services.
- Run `alembic upgrade head` on each deploy. Store the signing key in the host's secret store and point
  `KS_SIGNING_KEY_PATH` at it.

None of these hosted options has been set up or tested from this project.
