# Analysis agents

## 1. Analysis agents (runtime)
Each case runs through ten named agents. They are instrumented stages of one deterministic pipeline, not
autonomous LLM agents, so results are reproducible and auditable. The trajectory (start time, duration, output)
is stored with the case and shown on **Agents & decision** and via `agents` in the console.

| # | Agent | Job |
|---|---|---|
| 1 | Intake | Parse AA JSON / CSV and GSTR-1, 3B, 2B |
| 2 | Ledger | Categorize every transaction |
| 3 | GST | Reconcile bank credits with GST filings; age receivables |
| 4 | Network | Counterparty graph, circular loops, concentration |
| 5 | Anomaly | Daily anomaly ensemble with reasons |
| 6 | Document | PDF tamper forensics |
| 7 | Forecast | 90-day cash-flow quantiles |
| 8 | Risk | Score, SHAP points, early-warning band |
| 9 | Stress | Monte Carlo safe sanction limit |
| 10 | Seal | Merkle tree + Ed25519 passport |

Jobs run on an ARQ worker through Redis; without Redis they run in-process.

## 2. Engineering notes
Built in phases: research brief → data factory → ML engines → passport → frontend → verification loop.
- **Problems the loop caught and fixed** (each found by a gate, then fixed in code rather than in the test):
  - label leakage in generated narrations (first score 0.998 was not real);
  - missing hard negatives, which made circular detection trivially easy;
  - a forecaster target that exploded for low-revenue windows;
  - a score model that rewarded a risk signal, fixed with monotone constraints;
  - a TanStack render loop that froze the ledger;
  - JavaScript number re-serialization and database row order breaking signatures.

