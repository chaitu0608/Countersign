# Progress

## Checkpoint (resume from here)
- **Repository:** github.com/chaitu0608/countersign (public), branch `main`
- **Live:** site https://countersign-credit.vercel.app (Vercel project `countersign`), API
  https://countersign-api-yy0v.onrender.com (Render free plan, auto-deploys `main`, demo loaded from a fixture)
- **Verified 2026-12-02:** local gates (32 pytest, build, Playwright) and the Playwright suite against the live site; CI green on `main`
- **Resume:** `git clone https://github.com/chaitu0608/countersign && cd countersign && scripts/countersign setup && scripts/countersign start`
- **Redeploy:** push to `main` (Render rebuilds automatically); site: `cd frontend && npx vercel@65.16.0 deploy --prod`
- **Remaining (outside this scope):** real-data pilot, SSO/MFA, key vault, DPDP review, Next.js 16 upgrade

## 2026-11-29: pilot-readiness pass
- Auth, lender workspaces, roles, server-side four-eyes, rate limits, upload limits, exact money (migration `34fcb1658fa1`).
- Sign-in, sign-up, team pages; header shows user, role and workspace; decisions and console act as the signed-in user.
- Landing rewritten for the NBFC credit head; numbers live from `/showcase`.
- Same-origin API, security headers, 404/error pages, robots, sitemap, metadata; Docker build fixed for same-origin.
- Demo workspace seed (`backend/scripts/seed_demo.py`), run inside `verify_all.sh`.
- Docs: PRODUCT, SCOPE, DESIGN, QA, SECURITY, DEPLOYMENT, STARTUP, this file.
- All gates passed.

## 2026-11-29: independent review and hardening
- GitHub is the source of truth; work on `review/pilot-readiness`, CI on every push.
- Landing rebuilt on a new instrument-style design system; the app uses the same tokens.
- Security: per-visitor demo sandboxes, demo identity by org kind, serialized decisions, precise 401 budget in E2E;
  7 adversarial tests.
- Deployment: Compose verified from a fresh clone; fixed Python version, missing greenlet, missing libgomp,
  lost Postgres data on `down`; Caddy TLS edge; CI.
- Risk signals explain what, source, why, evidence and next check; ML review documented (ML.md).
- Founder material: answers, 90-second demo, interview guide; scorecard 76/100, CONDITIONALLY READY.

## Next
See SCOPE.md P1. First action is outside the code: show the demo to the warm contact.
