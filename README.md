# Countersign

**The underwriting file a partner bank can verify.**

[![Live demo](https://img.shields.io/badge/live%20demo-countersign--credit.vercel.app-0A0908?style=flat-square)](https://countersign-credit.vercel.app) [![CI](https://github.com/chaitu0608/countersign/actions/workflows/ci.yml/badge.svg)](https://github.com/chaitu0608/countersign/actions/workflows/ci.yml)

**Live demo: [countersign-credit.vercel.app](https://countersign-credit.vercel.app)** · built by chaitu0608

Countersign reads a small business's bank statement and GST returns, works out how much of the money is real revenue,
finds money sent in circles and loans repaid over UPI, checks the statement PDF for edits, stress-tests repayment,
explains the score factor by factor, and seals the whole file so an NBFC's co-lending bank can check it to the rupee
instead of redoing the work.

> **Prototype on synthetic data.** Every borrower in the demo is invented. The results below describe how the method
> performs on generated businesses, not real-world accuracy. Nothing here is certified or audited.

![Real revenue separated from circular money](docs/screenshots/landing-separate.jpg)

## Who it is for

A large NBFC that lends to small businesses (MSMEs) and shares those loans with banks under the RBI co-lending rules.

| Person | Uses Countersign to |
|---|---|
| Credit analyst (maker) | read a borrower's file in minutes and recommend approve, decline or refer |
| Credit manager (checker) | confirm or return the recommendation; the system will not let the same person do both |
| Partner bank | verify the sealed file instead of re-underwriting it |
| Business or credit head | watch the book for early warnings, with every decision on record |

## Try it in two minutes

1. Open **[countersign-credit.vercel.app](https://countersign-credit.vercel.app)** and step through the four scenes:
   *Read*, *Separate*, *Obligations*, *Seal*.
2. Click **Try the demo workspace**. You get a private copy of four synthetic borrowers for 24 hours.
3. Open **Vardhman Synthetics & Impex**. The *Bottom line* says what the file means and what to check first.
4. Go to **Agents & decision**, recommend, then press **Act as checker** in the header and confirm.
5. Open **Verifier**, verify the sealed file, then **Simulate tamper**: a one-rupee change is rejected and the
   changed transaction is named.

The *Start here* page in the app walks through the whole workflow. The free backend sleeps when idle; the first click
after a pause can take about a minute.

## How it works

```
 bank statement (AA JSON / CSV / PDF) + GSTR-1, 3B, 2B
        │
        ▼
 ┌────────────────────────── ten analysis steps ──────────────────────────┐
 │ read → label every transaction → match GST to bank → find circular loops │
 │ → flag unusual days → check the PDF for edits → forecast cash (range)    │
 │ → score 300–900 with exact reasons → stress-test → seal (Merkle + sign)  │
 └──────────────────────────────────────────────────────────────────────────┘
        │
        ▼
 risk signals with evidence → maker recommends → checker confirms → hash-chained audit log
        │
        ▼
 sealed passport → the partner bank re-computes it; any change is rejected
```

| Step | What it does | Method |
|---|---|---|
| Read | parses Account Aggregator JSON, CSV or PDF statements and three GST returns | ReBIT AA schema, pdfplumber |
| Label | sorts each transaction into revenue, suppliers, owner drawings, informal EMIs, tax or circular | MiniLM embeddings + behaviour and GST features → LightGBM, calibrated |
| GST check | matches bank credits to declared sales; compares tax credit claimed with suppliers' filings | rapidfuzz matching, 3B vs 2B |
| Loops | finds money that leaves and comes back to the business | counterparty graph, NetworkX cycles |
| Anomalies | flags window dressing, bounced auto-debits, revenue cliffs | Isolation Forest + ECOD |
| PDF check | looks for edits in the statement | fonts, metadata, revisions, balance continuity |
| Forecast | next 90 days of cash as a low / likely / high range | LightGBM quantiles + conformal band |
| Score | 300–900 readiness score; every point traced to a named factor | monotone LightGBM, exact TreeSHAP |
| Stress | 5,000 scenarios to find a safe loan amount | Monte Carlo |
| Seal | signs a fingerprint of every transaction and GST return | RFC 6962 Merkle tree, Ed25519 |

![Case page with the bottom line](docs/screenshots/case-bottom-line.jpg)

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

## Tech stack

- **Frontend:** Next.js 14, React, Tailwind, Tremor charts, React Flow; hosted on Vercel.
- **Backend:** FastAPI (Python 3.13), SQLAlchemy, Alembic, Postgres 16 or SQLite, Redis + ARQ worker for queues.
- **ML:** LightGBM, scikit-learn, MiniLM sentence embeddings (PyTorch locally, ONNX on small hosts), NetworkX, PyMuPDF.
- **Trust:** scrypt passwords, server-side sessions, per-lender isolation, four-eyes on the server, Ed25519 + Merkle
  passports, hash-chained audit log.
- **Hosting (free):** web on Vercel, API on Render's free plan with the demo pre-loaded.

## Run it yourself

Needs Python 3.13 and Node 22 (or Docker).

```bash
git clone https://github.com/chaitu0608/countersign && cd countersign
scripts/countersign setup     # Python env, frontend packages; trained models ship in the repo
scripts/countersign start     # database, API on :8000, web app on :3000, demo seeded
open http://localhost:3000
scripts/countersign analyze backend/sample_bundles/circular_trading_textile   # analyse a folder from the terminal
scripts/countersign stop
```

With Docker: `docker compose up -d --build`, then `docker compose exec api python -m backend.scripts.seed_demo`.

Run every check (training gate, tests, type checks, build, browser test): `./scripts/verify_all.sh`.

## Project layout

```
backend/    FastAPI app, ML engines, services (auth, demo, audit, crypto), tests, migrations, sample borrowers
frontend/   Next.js site (app/(site)) and underwriting app (app/(app))
deploy/     Render Dockerfile and Caddy TLS edge
docs/       whitepaper, security, deployment, QA, product, scope and startup notes
scripts/    countersign CLI, local stack, all-gates runner
```

## Documentation

[Whitepaper](docs/WHITEPAPER.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) ·
[QA](docs/QA.md) · [Product](docs/PRODUCT.md) · [Scope](docs/SCOPE.md) · [Founder notes](docs/STARTUP.md)

## Honest limits

- All data is synthetic. Accuracy on real borrower files is unknown until a pilot measures it.
- The credit score is the weakest engine (grouped-CV ROC-AUC 0.78 on synthetic entities) and is over-confident at
  its limits; it supports a decision and never makes one.
- Not yet built: single sign-on, multi-factor login, a key vault for the signing key, a data-protection review.
- Regulatory notes and their verification status are in `RESEARCH_BRIEF.md`. Not legal, regulatory or credit advice.

---

Built by chaitu0608.
