# KhataSense v2 — project invariants

Triangulated MSME cash-flow forensics, GST–bank reconciliation and co-lending underwriting.
Backend: FastAPI + SQLAlchemy 2 async + Postgres (aiosqlite fallback for tests). Frontend: Next.js App Router + TS.

## Hard rules
- No client-side ML. All models train and run in `backend/app/ml`; the frontend only renders API output.
- No mocked API responses in the app or the E2E suite. E2E runs against the live FastAPI stack.
- No skipped tests (`pytest.mark.skip`, `xfail`, `test.skip`) and no TypeScript `any`.
- UI numbers always come from the API. Never hardcode a metric in a component.
- Every schema (ReBIT AA Deposit v2.0.0, GSTR-1/3B/2B, co-lending CAM) must match `RESEARCH_BRIEF.md`.
  Where the brief marks a field as unverified, keep it, and keep the marking in code comments.
- Data is synthetic and labelled as such. Never present synthetic results as real-world performance.
- Regulatory facts come only from `RESEARCH_BRIEF.md` with its sources. Do not invent limits.

## ML gates (see `.claude/skills/ml-benchmark-gate`)
- Entity-level split: no MSME appears in more than one of train/val/test.
- `backend/artifacts/model_benchmarks.json` must show Macro-F1 >= 0.88 and
  CIRCULAR_SELF_TRANSFER recall >= 0.85 on the held-out test entities.
- SHAP additivity: |base + sum(shap) - raw score| < 1e-2.

## State
- Keep `EXECUTION_STATE.md` current: checkboxes, exact command outputs, benchmark numbers.
  Update it after every phase so progress survives context compaction.

## Navigation (grep avoidance)
- For "where is X / what calls Y / how does A reach B", query the code graph first:
  `graphify query "<question>"`, `graphify explain "<symbol>"`, `graphify path "A" "B"`.
  Rebuild after code changes with `graphify update .` (AST only, ~5 s, no API key). Grep only for exact strings.
- Browser checks: Playwright MCP (`.mcp.json`) or the `webapp-testing` skill.

## Skills (see docs/SKILLS.md for why each is here)
- Build UI: `frontend-design` + `fintech-ui-craft` (app) / `survey-instrument-ui` (marketing site); review with `ui-design`.
- Site copy and structure: `product-marketing` → `copywriting` → `cro`, `site-architecture`; positioning from `ideal-customer-profile`, `beachhead-segment`, `value-proposition`, `positioning-ideas`, `pricing-strategy`.
- Changing code: `ponytail` (smallest change), `systematic-debugging`, `verification-before-completion` before claiming done.
- Before release: `ship-check`, `threat-model`, `pre-mortem`; hand over with `handoff` / `walkthrough-buddy`.

## Commands
- Backend venv: `. .venv/bin/activate`
- Data + models: `python backend/scripts/generate_msme_corpus.py && python backend/scripts/train_all_models.py`
- Tests: `pytest backend/tests -v`
- Everything: `./scripts/verify_all.sh`

## Product docs (read before changing direction)
docs/PRODUCT.md (who and why), docs/SCOPE.md (P0/P1/backlog: stay inside it), docs/DESIGN.md, docs/SECURITY.md,
docs/QA.md, docs/DEPLOYMENT.md, docs/STARTUP.md, docs/PROGRESS.md. Auth: every case/audit query is scoped by `org_id`;
demo workspace via `python -m backend.scripts.seed_demo`. Never add invented customers, metrics or compliance claims.

## Layout notes (2026-11-29)
- Frontend has two root layouts: `app/(site)` (marketing, loads the Norrvik stylesheet from `public/site/site.css`,
  never imported through PostCSS) and `app/(app)` (the underwriting app, Tailwind tokens mirror the same palette).
- Demo: `/auth/demo` creates a private sandbox org per visitor (`services/demo.py`); the template org has
  `kind = demo_template` and is never signed into. Sandboxes cannot create cases or invite people.
- Decisions lock the case row with `FOR NO KEY UPDATE` (plain `FOR UPDATE` deadlocks with the audit insert's FK check).
- Work on a branch, push after each verified milestone, open a PR into `main`; never force-push or merge without the founder.
