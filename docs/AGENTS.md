# Agents, swarm and how this was built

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

## 2. Swarm cursors (UI)
A "Watch it build" effect (a swarm of multiplayer cursors rebuilding the page) was used in private builds. Its engine
comes from Swarm Rebuild, adapted from Joel Califa's Swarm (califa.github.io/swarm-site), which has no license, so it is
**not included in this public repository**. With the authors' permission, add it back by placing `swarm-cursors.js` in
`frontend/public/` and loading it from `frontend/app/layout.tsx` with
`<Script src="/swarm-cursors.js" strategy="afterInteractive" data-label="Watch it build" />`.

## 3. Development trajectory (built with an AI coding agent)
The project was built by Claude Code working autonomously against a written directive, with its own harness:

- **Harness**: `CLAUDE.md` invariants, five project skills in `.claude/skills/` (research, ML gate, Indian MSME
  forensics, fintech UI, E2E audit) plus `swarm-cursors` and `survey-instrument-ui`, a lint hook after every edit
  and a Stop hook that runs `scripts/verify_all.sh`.
- **Phases**: research brief → data factory → ML engines → passport → frontend → verification loop.
  State was kept in `EXECUTION_STATE.md`.
- **Problems the loop caught and fixed** (each found by a gate, then fixed in code rather than in the test):
  - label leakage in generated narrations (first score 0.998 was not real);
  - missing hard negatives, which made circular detection trivially easy;
  - a forecaster target that exploded for low-revenue windows;
  - a score model that rewarded a risk signal, fixed with monotone constraints;
  - a TanStack render loop that froze the ledger;
  - JavaScript number re-serialization and database row order breaking signatures.

See `EXECUTION_STATE.md` for the command outputs and benchmark numbers.
