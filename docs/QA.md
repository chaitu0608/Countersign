# QA

Run everything: `KS_SKIP_RETRAIN=1 scripts/verify_all.sh` (drop the variable to retrain and re-gate the models).

| Gate | What | Last result (2026-11-29) |
|---|---|---|
| 1 | Model benchmark gate (macro F1 ≥ 0.88, circular recall ≥ 0.85) | passed: 0.9887 / 0.9771 (synthetic held-out) |
| 2 | ruff + pytest (no skips allowed) | 26 passed |
| 3 | TypeScript (no `any`), E2E typecheck, production build | passed |
| 4 | Playwright E2E on the live stack | 1 passed (covers the steps below) |

E2E path: signed-out redirect → sign-up → analyze the tampered demo file → KPIs, PDF flags, stress slider →
ledger drawer and Merkle leaf proof → circular network → passport verify and tamper rejection → model card →
maker recommends → same person blocked by four-eyes → admin adds a checker on the team page → checker signs in,
cannot make, confirms → portfolio, audit chain, readiness, guide → console commands → public landing page →
a second workspace gets 404 on the first one's case → no console errors and no 5xx (401s from the signed-out step excepted).

Not covered yet: visual regression, accessibility audit with a screen reader, load testing, Safari.
