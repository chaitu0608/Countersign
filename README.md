# Countersign

**Live demo: https://countersign-credit.vercel.app** · built by chaitu0608

Triangulated MSME cash-flow forensics, GST–bank reconciliation and co-lending underwriting.
A lender uploads a bank statement (ReBIT Account Aggregator JSON, CSV or PDF) and GSTR-1/3B/2B returns. It gets back a categorized ledger,
GST triangulation, circular-trading and PDF-tamper forensics, a 90-day cash-flow forecast, a stress-tested
safe sanction limit, an explainable 300–900 score, a co-lending credit memo, and an Ed25519-signed Merkle passport
that a partner bank can verify down to a single ₹1 change.

> **Everything here runs on synthetic data.** The metrics describe how well the method works on generated MSMEs,
> not real-world accuracy. Regulatory facts and their verification status are in `RESEARCH_BRIEF.md`.

## Measured results

<!-- METRICS:START -->
Model version `ks2-05155146e417`, generated 2026-11-28T19:55:09. All data synthetic.

| Measure | Result | Note |
|---|---|---|
| Categorizer Macro-F1, 20 held-out entities | 0.9887 | gate ≥ 0.88 |
| Categorizer CIRCULAR_SELF_TRANSFER recall | 0.9771 | gate ≥ 0.85 |
| Categorizer ROC-AUC (OvR macro) / Brier | 0.9999 / 0.0114 | 4,847 test transactions |
| Ablation: text only (Macro-F1 / circular recall) | 0.719 / 0.122 | narration alone cannot find round-tripping |
| Ablation: behavior + GST only | 0.994 / 0.977 |  |
| Credit score, grouped-CV entity ROC-AUC (240 entities) | 0.781 | Brier 0.196 vs base-rate 0.244 |
| Credit score, test entity ROC-AUC (20 entities) | 0.702 | 95% CI 0.448–0.923 (small sample) |
| SHAP additivity, max error | 4.5e-13 | gate < 1e-2 |
| Forecaster P10–P90 coverage (target 80%) | 70.5% | after split-conformal calibration |
| Forecaster P50 MAE vs naive | ₹12.4 L vs ₹31.6 L | 90-day NOCF |
| PDF forensics: tampered max / clean min score | 0 / 100 | 42 tampered, 218 clean PDFs |
<!-- METRICS:END -->

## What it does

| Engine | Method | Where |
|---|---|---|
| Ingestion + PDF forensics | ReBIT AA / CSV / pdfplumber parsing; PyMuPDF metadata, `%%EOF` revisions, per-span font deviation, balance continuity, row cross-check against AA data | `backend/app/services/ingestion.py` |
| Transaction disentangler | MiniLM-L6-v2 narration embeddings (SVD fit on train only) + behavioral and GST-triangulation features → LightGBM, isotonic calibration with entity-grouped folds | `backend/app/ml/categorizer.py`, `features.py` |
| GST reconciler | rapidfuzz buyer matching of revenue credits to GSTR-1 invoices, ITC 3B vs 2B, filing discipline, > 45-day receivables | `backend/app/ml/reconciler.py` |
| Graph + anomalies | NetworkX counterparty graph, ≤ 72 h matched-amount loops (`simple_cycles`), HHI; PyOD IForest + ECOD on daily aggregates | `backend/app/ml/forensics.py` |
| Forecast, stress, score | LightGBM quantile P10/P50/P90 + split-conformal; Monte Carlo stress test; LightGBM score with exact SHAP points | `backend/app/ml/scoring.py` |
| Passport | SHA-256 Merkle tree (RFC 6962 domain separation), Ed25519 (PyNaCl), inclusion proofs, tamper pinpointing | `backend/app/services/crypto.py` |
| Credit memo | Co-lending CAM + KFS summary (JSON / Markdown) | `backend/app/services/credit_memo.py` |

Frontend (Next.js 14, TypeScript strict, Tailwind, shadcn-style components, Tremor, TanStack Table, React Flow):

| Page | For |
|---|---|
| `/` Cases | Upload a borrower or run one of four demo MSMEs |
| `/cases/[id]` Underwriting | Revenue, DSCR, score with SHAP points, forecast, Monte Carlo sliders, early warning, credit memo |
| `/cases/[id]/ledger` Forensic ledger | Every transaction with ML category, exact contributions, matched invoice, in-browser Merkle check, PDF tamper card |
| `/cases/[id]/network` GST & network | GSTR-3B vs bank, ITC 3B vs 2B, 45-day receivables, counterparty graph with circular loops |
| `/cases/[id]/decision` Agents & decision | The ten analysis agents' trajectory; maker/checker decision; case audit log |
| `/portfolio` | Early-warning watchlist across all borrowers |
| `/console` | Type commands (`run stressed`, `why`, `stress churn=40`, `decide`, `tamper`, `memo`…) |
| `/verify` | Partner-bank passport verifier with ₹1 tamper simulation |
| `/audit` | Hash-chained log of every analysis and decision |
| `/models` · `/readiness` · `/guide` | Model card, honest production-readiness register, glossary for credit teams |

The browser never runs ML; it re-checks Merkle proofs with Web Crypto.

Docs: [Whitepaper](docs/WHITEPAPER.md) · [API](docs/API.md) · [Models](docs/ML.md) · [Agents & how it was built](docs/AGENTS.md) ·
[Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) · [Research brief](RESEARCH_BRIEF.md) · [Architecture](ARCHITECTURE.md)

## Use it

**Hosted (nothing to install):** open https://countersign-credit.vercel.app → *Try the demo workspace* → follow *Start here*.
The live backend runs on a free host that sleeps when idle; the first request after a pause can take about a minute.

**Local, one command at a time** (Linux or macOS with Python 3.13 and Node 22):
```bash
scripts/countersign setup      # Python env, frontend packages, models (trained models ship in the repo)
scripts/countersign start      # database, API on :8000, web app on :3000, demo seeded
scripts/countersign analyze backend/sample_bundles/circular_trading_textile   # analyse a folder from the terminal
scripts/countersign stop
```
**Docker:** `docker compose up -d --build`, then `docker compose exec api python -m backend.scripts.seed_demo`.

**Checks:** `./scripts/verify_all.sh` runs training, tests, type checks, the build and the browser test.

## Honest limits

- Synthetic corpus: 60 bundles (40 train/val, 20 held-out test, disjoint entities), 4 flagship demos, and 200 extra
  entities used only to train the credit score. The generator was hardened during development after leakage was
  found: invoice-number notes leaked labels, circular partners always flowed both ways, and buyers never received money.
  Genuine back-to-back trades and job-work counterparties were added as hard negatives. The categorizer's high scores
  still reflect cleaner data than real statements.
- Logins, lender isolation and four-eyes decisions are in place; SSO, MFA and a key vault are not. See `docs/SECURITY.md`.
- The credit score is the weakest engine. Its target is a synthetic stress label drawn from the generator's latent risk,
  and its grouped-CV ROC-AUC (table above) sits well below what a model that knew the latent risk could reach (≈ 0.86–0.92
  on an earlier corpus version). The 20-entity test estimate is noisy; see its confidence interval.
- The forecaster's P10–P90 coverage is below its 80% target on test entities.
- Co-lending blended-rate formula, KFS/APR fields, the ReBIT `mode` enumeration and the GSTN JSON field names are
  marked UNVERIFIED in `RESEARCH_BRIEF.md`. GSTR-1 buyer names use a Countersign enrichment field (`x_trdnm`).
- Not legal, regulatory or credit advice. No real borrower data was used.

Built by chaitu0608.
