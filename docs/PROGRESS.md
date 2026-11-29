# Progress

## 2026-11-29: pilot-readiness pass
- Auth, lender workspaces, roles, server-side four-eyes, rate limits, upload limits, exact money (migration `34fcb1658fa1`).
- Sign-in, sign-up, team pages; header shows user, role and workspace; decisions and console act as the signed-in user.
- Landing rewritten for the NBFC credit head; numbers live from `/showcase`; swarm effect landing-only.
- Same-origin API, security headers, 404/error pages, robots, sitemap, metadata; Docker build fixed for same-origin.
- Demo workspace seed (`backend/scripts/seed_demo.py`), run inside `verify_all.sh`.
- 26 skills vendored with licenses (SKILLS.md); graphify and Playwright MCP configured.
- Docs: PRODUCT, SCOPE, DESIGN, QA, SECURITY, DEPLOYMENT, STARTUP, this file.
- All gates passed.

## Next
See SCOPE.md P1. First action is outside the code: show the demo to the warm contact.
