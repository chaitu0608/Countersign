# Execution state

## Phase 0 — harness
- [x] CLAUDE.md (invariants), 5 skills in .claude/skills, hooks in .claude/settings.json
  (PostToolUse lint; Stop runs scripts/verify_all.sh, capped at 5 consecutive blocks to avoid an endless loop)

## Phase 1 — research
- [x] RESEARCH_BRIEF.md with VERIFIED / SECONDARY / UNVERIFIED status per fact, ARCHITECTURE.md (diagram, ERD, API, DAG)
- Corrections vs the directive: no official GSTN JSON schema exists; blended-rate formula, KFS/APR and CAM format not found (UNVERIFIED)

## Phase 2 — backend + data factory
- [x] SQLAlchemy 2 async models (7 tables), Alembic migration applied to Postgres 16
- [x] Corpus: 60 bundles (32 train / 8 val / 20 test, disjoint) + 4 flagships + 200 score-only entities
- [x] Leakage found and removed: invoice-number notes; circular partners always two-way; buyers never paid;
      added back-to-back trades, job-work overlap, installment payments

## Phase 3 — ML engines
- [x] PDF forensics, categorizer (MiniLM + behavioral + GST features -> calibrated LightGBM), reconciler,
      graph + PyOD ensemble, quantile forecaster + conformal, Monte Carlo, LightGBM score + exact SHAP

## Phase 4 — passport
- [x] Merkle + Ed25519, proof and verify endpoints, CAM/KFS
- Fixed: JS re-serializes 100.0 as 100 (canonical numbers now normalized); GST leaf order depended on DB row order

## Phase 5 — frontend
- [x] 6 routes; tsc strict passes; next build passes
- Fixed: TanStack render loop on row click; stale next-server after rebuild; favicon 404 console error

## Phase 6 — verification
- [x] scripts/verify_all.sh full run from scratch: VERIFY_EXIT 0, "ALL GATES PASSED"
  - 1/5 corpus + training: gate passed (Macro-F1 0.9887, circular recall 0.9771)
  - 2/5 ruff clean, pytest 18 passed, 0 skipped
  - 3/5 tsc --noEmit (app + e2e) 0 errors; next build compiled, 7/7 pages
  - 4/5 Playwright full_flow.spec.ts passed on live Postgres/Redis/ARQ/FastAPI/Next.js; 0 console errors, 0 HTTP 5xx
  - E2E stability: 3/3 consecutive passes before the final run
- Final benchmarks (ks2-759dbe82f815):
  - categorizer test ROC-AUC 0.9999, Brier 0.0114; text-only circular recall 0.1221
  - score grouped-CV entity AUC 0.7691 (Brier 0.2024 vs base 0.2437); test AUC 0.6071 CI [0.313, 0.879]; SHAP max error 2.3e-13
  - forecaster P10-P90 coverage 0.7051 (target 0.80); P50 MAE 1244810 vs naive 3155247
  - PDF forensics: tampered max 0, clean min 100 (42/218)

## Environment notes
- Python 3.13, Node 22, Postgres 16 + Redis local; Docker CLI present but no daemon (compose file not run)
- huggingface.co + CDN hosts allowed via environment update; HF_HUB_DISABLE_XET=1 required

## v2.1 (features round)
- [x] Score model: monotone constraints on all 15 features (fixes ITC variance adding points); test `test_score_never_rewards_a_risk_signal`
- [x] Overdraft shown when ABB < 0
- [x] Agent trajectory (10 agents, recorded timings/outputs), maker/checker decisions, hash-chained audit log, portfolio monitor
- [x] Console, readiness register, guide/glossary, audit page
- [x] Docs: WHITEPAPER, API, ML, AGENTS, SECURITY, DEPLOYMENT, CHANGELOG, CONTRIBUTING, .env.example
- Bugs caught by gates: stage message longer than VARCHAR(80) (Postgres only); expected 422 logged as console error (added /decisions/check)
- [x] verify_all.sh (KS_SKIP_RETRAIN=1, models retrained just before): pytest 22 passed, build OK, E2E passed, VERIFY_EXIT 0
