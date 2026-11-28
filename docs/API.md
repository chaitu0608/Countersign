# API reference

Base URL `http://localhost:8000/api/v1`. Interactive OpenAPI docs: `http://localhost:8000/docs`.
All responses are JSON unless noted. No authentication yet (see `docs/SECURITY.md`).

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness and whether models are trained |
| GET | `/demo-bundles` | The four flagship demo borrowers |
| POST | `/cases/demo/{bundle_key}` | Start analysis of a demo borrower (202) |
| POST | `/cases/upload` | Multipart: `name`, `bank_statement` (AA JSON or CSV), optional `bank_pdf`, `gstr1`, `gstr3b`, `gstr2b` |
| GET | `/cases` | Recent cases |
| GET | `/cases/{id}` | Status, progress stage, headline summary |
| GET | `/cases/{id}/result` | Metrics, forecast, SHAP, reconciliation, PDF forensics, baseline stress |
| GET | `/cases/{id}/transactions` | Categorized ledger with probabilities and features |
| GET | `/cases/{id}/transactions/{txn_id}/explain` | Exact LightGBM contributions for one transaction and its matched invoice |
| GET | `/cases/{id}/network` | Counterparty graph, circular loops, concentration |
| GET | `/cases/{id}/anomalies` | Daily anomaly scores and flagged days |
| POST | `/cases/{id}/stress-test` | `{buyer_churn_pct, receivable_delay_days, rate_shock_bps, requested_amount_inr?}` → Monte Carlo result |
| GET | `/cases/{id}/trajectory` | Agents that ran, with timings and outputs |
| GET/POST | `/cases/{id}/decisions` | Maker/checker workflow: `{actor, role: MAKER|CHECKER, action, amount_inr?, reason}` |
| GET | `/cases/{id}/passport` | Signed Merkle passport |
| GET | `/cases/{id}/passport/data` | The exact leaf inputs and metrics the passport commits to |
| GET | `/cases/{id}/passport/proof/{txn_id}` | Merkle inclusion proof for one transaction |
| POST | `/verify` | `{passport, transactions?, gst_summaries?, metrics?}` → signature/root/metrics validity and tampered leaves |
| GET | `/cases/{id}/credit-memo` | Co-lending CAM + KFS (`?format=md` for Markdown) |
| GET | `/portfolio` | All borrowers ranked by early-warning band, exposure at risk |
| GET | `/audit` | Hash-chained audit events and chain validity |
| GET | `/readiness` | Production-readiness register with live model figures |
| GET | `/models/benchmarks` | Model benchmark file |

Decision actions: maker `RECOMMEND_APPROVE | RECOMMEND_DECLINE | REFER`; checker `APPROVE | REJECT_RECOMMENDATION`.
Rules: a checker must be a different person from the maker; decline, refer and return need a reason of 10+ characters.
