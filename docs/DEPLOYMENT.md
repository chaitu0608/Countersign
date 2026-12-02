# Deployment

The public demo runs on free plans (below). Paid hosting or a pilot deployment needs the founder's approval.

## Live deployment
- **Site:** https://countersign-credit.vercel.app (Vercel project `countersign`; `/api/v1` is rewritten to the API via `KS_API_ORIGIN`, set at build time)
- **API:** https://countersign-api-yy0v.onrender.com (Render free plan, `deploy/render/Dockerfile`, auto-deploys `main`; the demo loads from `backend/demo_fixture/`)
- **Redeploy:** push to `main` for the API; for the site, `cd frontend && npx vercel@65.16.0 deploy --prod`
- The free API sleeps when idle; the landing page falls back to a bundled snapshot until it wakes (about a minute).

## Shape
```
browser ──TLS──▶ Caddy (edge, optional)
                   ├── /api/*  ──▶ api (FastAPI, uvicorn)  ──▶ Postgres 16 (named volume)
                   └── /*      ──▶ web (Next.js)                Redis 7 ──▶ worker (ARQ)
```
One public origin. Without Caddy, Next.js proxies `/api/v1/*` to the API (`KS_API_ORIGIN`, fixed at build time).
With Caddy, `/api/*` goes straight to the API (preferred: see the Next.js advisory in SECURITY.md).

## Verified on 2026-11-29 (fresh `git clone` of `review/pilot-readiness`, Docker 29.9.3, Compose v2)
| Check | Result |
|---|---|
| `docker build` backend and frontend images | passed (after the three fixes below) |
| Empty database: API runs `alembic upgrade head` on start | passed, head `5a7e0c1d2b3f` |
| Health through the web origin `/api/v1/health` | `{"status":"ok","models_trained":true}` |
| `python -m backend.scripts.seed_demo` in the API container | 4 template cases analyzed |
| `/showcase`, demo sign-in (private sandbox, 4 cases) | passed |
| Sign-up, case queued to the ARQ worker, analysis COMPLETE, passport verifies | passed |
| Demo visitor requesting a lender's case | 404 |
| API port not published | connection refused on :8000 |
| `docker compose restart`, then `down` + `up` | data and session kept (named volume) |
| Caddy edge over TLS (`--profile edge`, local certificate) | health, landing, demo, headers passed |

Defects found and fixed by this run: the backend image used Python 3.11 but `networkx==3.7` needs ≥ 3.12 (now 3.13, the
tested version); `greenlet` was missing from requirements (SQLAlchemy asyncio failed at start); LightGBM needs `libgomp1`
(added to the image). `seed_demo` now redoes failed template cases instead of keeping them.

Sandbox-only deviations (not in the repo): the build used this environment's HTTPS proxy and CA, and because this
network blocks Debian mirrors, the host's `libgomp.so.1` was copied into the test image instead of `apt-get install
libgomp1`. **The repo Dockerfile's `apt-get` line is therefore unverified here**; verify it on the Mac (below).

## Run it (Mac or any Docker host)
```bash
git clone https://github.com/chaitu0608/countersign && cd countersign && git checkout review/pilot-readiness
# model artifacts are not in git: train once (about 7 minutes) in the local Python env from the README,
# or copy backend/artifacts/*.joblib, model_version.json and emb_cache/ from a machine that has them
python backend/scripts/generate_msme_corpus.py && python backend/scripts/train_all_models.py
docker compose up -d --build
docker compose exec api python -m backend.scripts.seed_demo
open http://localhost:3000
# optional TLS edge on a real domain:
SITE_ADDRESS=demo.example.com KS_SECURE_COOKIES=1 docker compose --profile edge up -d
```

## Recommended hosting (simplest reliable, not provisioned)
The backend loads PyTorch, MiniLM and LightGBM in memory (roughly 2–4 GB RAM) and runs long analyses, so it does not fit
serverless functions; Vercel suits only the web app. Simplest: **one VM in an Indian region** running this Compose file
with the `edge` profile, managed Postgres if available, daily database backups. Splitting the web app onto Vercel is
possible later but brings cross-origin cookies; keep one origin for the pilot. Data residency, DPDP obligations and the
partner's IT policy decide the provider: a founder decision.

## Rollback
- **App:** images are built per commit. `git checkout <previous-commit> && docker compose up -d --build`.
- **Database:** back up first (`docker compose exec postgres pg_dump -U ks countersign > backup.sql`).
  `cd backend && alembic downgrade -1` reverses the last migration; `5a7e0c1d2b3f` (org kind) rolls back and re-applies
  cleanly on Postgres 16 (tested; CI repeats it).
- **Demo data:** `seed_demo` is idempotent; sandboxes expire after 24 h.

## Environment
See `.env.example` and `frontend/.env.example`. Secrets: the signing key file (`KS_SIGNING_KEY_PATH`) and the database
password. Keep them in the host's secret store, never in git.
