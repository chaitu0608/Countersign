# QA

Run everything: `KS_SKIP_RETRAIN=1 scripts/verify_all.sh` (drop the variable to retrain and re-gate the models).

| Gate | What | Last result (2026-11-29) |
|---|---|---|
| 1 | Model benchmark gate (macro F1 ≥ 0.88, circular recall ≥ 0.85) | passed: 0.9887 / 0.9771 (synthetic held-out) |
| 2 | ruff + pytest (no skips allowed) | 32 passed (incl. 7 adversarial security tests) |
| 3 | TypeScript (no `any`), E2E typecheck, production build | passed |
| 4 | Playwright E2E on the live stack | 1 passed (covers the steps below) |

E2E path: signed-out redirect → sign-up → analyze the tampered demo file → KPIs, PDF flags, stress slider →
ledger drawer and Merkle leaf proof → circular network → passport verify and tamper rejection → model card →
maker recommends → same person blocked by four-eyes → admin adds a checker on the team page → checker signs in,
cannot make, confirms → portfolio, audit chain, readiness, guide → console commands → public landing page →
a second workspace gets 404 on the first one's case → a demo visitor gets a private copy and switches maker/checker →
no console errors, no 5xx, and exactly two 401s (the signed-out page data and header `/me` in step 0).

Also verified this pass: Docker Compose from a fresh clone (see DEPLOYMENT.md), migration down/up on Postgres 16,
`pip-audit` clean, `npm audit` (Next.js advisory, see SECURITY.md), landing and app screenshots at 1440 and 390 px with no
horizontal overflow and no page errors.

CI (`.github/workflows/ci.yml`): lint, migrations, corpus + training + benchmark gate, pytest, TypeScript, build. The
Playwright run needs the live stack and stays in `verify_all.sh`.

**Live system (2026-12-02):** the same Playwright suite passed against the deployed site and backend
(`E2E_BASE_URL=https://countersign-credit.vercel.app npx playwright test`), 1 passed in 1.3 min: sign-up, a real analysis
on the hosted backend, risk signals, ledger and Merkle proof, network, passport verify and tamper rejection, four-eyes
decisions, portfolio, audit chain, landing page, private demo with role switch, and cross-tenant 404.

Not covered yet: visual regression, a screen-reader accessibility audit, load testing, Safari.
