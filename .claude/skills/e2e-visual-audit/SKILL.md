---
name: e2e-visual-audit
description: Use after frontend builds; boots the live stack and runs Playwright E2E across all routes with zero console errors and zero HTTP 500s.
---
1. Start Postgres and Redis (or rely on the configured fallback), run migrations, start FastAPI on :8000 and Next.js on :3000.
2. Run `npx playwright test e2e --trace off` in frontend/.
3. The suite must assert no console errors and no 5xx responses on every route.
4. On failure, read the error, fix the code (not the test), rerun.
