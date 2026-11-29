# Architecture — KhataSense v2

## System
```
 Next.js (App Router, :3000)  ──HTTP JSON──►  FastAPI (:8000)  ──► PostgreSQL (asyncpg; aiosqlite in tests)
   /  /cases/[id]  /ledger           │  routers: cases, ingest, passport, verify, models
   /network  /verify  /models        │
                                     ├─► ARQ worker on Redis  (analysis jobs; sync fallback when Redis absent)
                                     └─► ML pipeline (backend/app/ml, artifacts in backend/artifacts)
 ML DAG per case:
   ingest(CSV | AA JSON | PDF | GSTR-1/3B/2B) ─► PDF forensics ─► categorizer(MiniLM+SVD+behavioral → LightGBM, calibrated)
     ─► reconciler(rapidfuzz GSTR-1↔credits, 3B vs 2B, filing discipline, >45d receivables)
     ─► graph(NetworkX cycles ≤72h, HHI) + anomalies(PyOD IForest+ECOD on daily/weekly aggregates)
     ─► forecaster(LightGBM quantile P10/P50/P90) ─► scorecard(LightGBM + SHAP TreeExplainer, 300–900, EWS)
     ─► Merkle passport (SHA-256 leaves, Ed25519 signature) ─► CAM + KFS
```

## ERD
```
msme_entities(id PK, name, gstin, pan_masked, constitution, sector, city, created_at)
underwriting_cases(id PK, entity_id FK, bundle_key, status, progress, requested_amount_inr, created_at, updated_at)
ingested_documents(id PK, case_id FK, kind, filename, sha256, integrity_score, forensic_flags JSON, meta JSON)
bank_transactions(id PK, case_id FK, txn_id, ts, value_date, type, mode, amount, balance, narration, reference,
                  counterparty, category, category_confidence, category_probs JSON, is_circular, anomaly_score, gst_invoice_ref)
gst_filings(id PK, case_id FK, return_type, period, filing_date, payload JSON)
underwriting_results(id PK, case_id FK, metrics JSON, forecast JSON, shap JSON, graph JSON, anomalies JSON,
                     reconciliation JSON, score, ews_band, model_version, created_at)
cryptographic_passports(id PK, case_id FK, merkle_root, metrics_hash, signature, public_key, model_version, leaves JSON, issued_at)
```

## API (prefix /api/v1)
| Method | Path | Purpose |
|---|---|---|
| GET | /health | liveness |
| GET | /demo-bundles | list 4 flagship bundles |
| POST | /cases/demo/{bundle_key} | create case from bundle, enqueue analysis |
| POST | /cases/upload | multipart upload (csv/json/pdf + gstr1/3b/2b) |
| GET | /cases | list |
| GET | /cases/{id} | status + progress + summary |
| GET | /cases/{id}/transactions | ledger with ML fields |
| GET | /cases/{id}/result | metrics, forecast, SHAP, reconciliation, anomalies |
| GET | /cases/{id}/network | graph nodes/edges + cycles |
| POST | /cases/{id}/stress-test | Monte Carlo {buyer_churn_pct, receivable_delay_days, rate_shock_bps} |
| GET | /cases/{id}/passport | signed Merkle passport |
| GET | /cases/{id}/passport/proof/{txn_id} | inclusion proof |
| POST | /verify | verify signature + root; locate tampered leaf |
| GET | /cases/{id}/credit-memo | CAM + KFS (JSON, `?format=md`) |
| GET | /models/benchmarks | model_benchmarks.json |

## Identity and tenancy (2026-11-29)
`organizations` → `users` (role) → `sessions` (token hash). `underwriting_cases.org_id` and `audit_events.org_id` scope every
read; `_case_or_404` enforces it. The browser calls `/api/v1/*` on the web origin and Next.js proxies it to the API, so the
session cookie is first-party and the API needs no public CORS. See docs/SECURITY.md.
