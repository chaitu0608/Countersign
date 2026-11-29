# Deployment

Nothing has been deployed publicly from this project. Deploying, or buying hosting, needs the founder's approval.

## Shape
One public origin. The browser only talks to the Next.js app; Next.js proxies `/api/v1/*` to the API
(`KS_API_ORIGIN`, fixed at build time). The API and worker are private. Postgres 16 and Redis are managed services.

## Local (tested)
Linux: `scripts/run_stack.sh start`, then `python -m backend.scripts.seed_demo` for the demo workspace. http://localhost:3000.
`KS_SKIP_RETRAIN=1 scripts/verify_all.sh` runs every gate (lint, 26 tests, build, E2E).

## Docker Compose (written, not run: no Docker daemon in the build environment)
`docker compose up --build`. Train models first (`backend/artifacts` is mounted; images do not train).
Then `docker compose exec api python -m backend.scripts.seed_demo`. Only the web port is published.

## A hosted setup
| Piece | Where | Settings |
|---|---|---|
| Web | Any Node host or container (Vercel works too) | build args `KS_API_ORIGIN`, `NEXT_PUBLIC_SITE_URL`, optional `NEXT_PUBLIC_PILOT_EMAIL` |
| API + worker | Container host (Render, Railway, Fly.io, a VM) | `DATABASE_URL`, `REDIS_URL`, `KS_SECURE_COOKIES=1`, `KS_SIGNING_KEY_PATH` (secret file), `KS_DEMO_ENABLED` |
| Data | Managed Postgres 16 + Redis | backups on |

On each deploy: `alembic upgrade head`. Model artifacts must be built (`backend/scripts/train_*`) and shipped with the API image or a volume.
Run one API replica until rate limits move to Redis (SECURITY.md gap 1).
