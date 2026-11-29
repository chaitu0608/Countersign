# Progress

## Checkpoint (resume from here)
- **Branch:** `review/pilot-readiness` on github.com/chaitu0608/khatasense (PR into `main`; do not merge without the founder)
- **Last verified commit:** see `git log -1` on the branch; all local gates passed on it (32 pytest, build, E2E)
- **Resume in a new session or on the Mac:**
  ```bash
  git clone https://github.com/chaitu0608/khatasense && cd khatasense && git checkout review/pilot-readiness
  python3.13 -m venv .venv && . .venv/bin/activate && pip install -r backend/requirements.txt
  python backend/scripts/generate_msme_corpus.py && python backend/scripts/train_all_models.py   # models are not in git
  (cd frontend && npm ci)
  ./scripts/verify_all.sh            # Linux: boots Postgres/Redis itself; Mac: see README "Run it" or use docker compose
  ```
- **Remaining:** customer interviews; SCOPE.md P1 (SSO/password reset, KMS key, Redis limits, Next 16 upgrade, DPDP
  review); verify `apt-get libgomp1` in the Docker build on the Mac; decide hosting (founder approval).
- **Known blockers:** none for the synthetic demo; pilot blockers are listed in STARTUP.md.


## 2026-11-29: pilot-readiness pass
- Auth, lender workspaces, roles, server-side four-eyes, rate limits, upload limits, exact money (migration `34fcb1658fa1`).
- Sign-in, sign-up, team pages; header shows user, role and workspace; decisions and console act as the signed-in user.
- Landing rewritten for the NBFC credit head; numbers live from `/showcase`; swarm effect landing-only.
- Same-origin API, security headers, 404/error pages, robots, sitemap, metadata; Docker build fixed for same-origin.
- Demo workspace seed (`backend/scripts/seed_demo.py`), run inside `verify_all.sh`.
- 26 skills vendored with licenses (SKILLS.md); graphify and Playwright MCP configured.
- Docs: PRODUCT, SCOPE, DESIGN, QA, SECURITY, DEPLOYMENT, STARTUP, this file.
- All gates passed.

## 2026-11-29: independent review and hardening
- GitHub is the source of truth; work on `review/pilot-readiness`, CI on every push.
- Landing rebuilt on the Norrvik template design system (founder-licensed); the app uses the same tokens.
- Security: per-visitor demo sandboxes, demo identity by org kind, serialized decisions, precise 401 budget in E2E;
  7 adversarial tests.
- Deployment: Compose verified from a fresh clone; fixed Python version, missing greenlet, missing libgomp,
  lost Postgres data on `down`; Caddy TLS edge; CI.
- Risk signals explain what, source, why, evidence and next check; ML review documented (ML.md).
- Founder material: answers, 90-second demo, interview guide; scorecard 76/100, CONDITIONALLY READY.

## Next
See SCOPE.md P1. First action is outside the code: show the demo to the warm contact.
