# Security

**Prototype. Not certified or audited against any regulation. Do not process real personal or financial data yet.**

## What is in place (tested in `backend/tests`, `frontend/e2e`)
| Area | Control |
|---|---|
| Authentication | Email + password (scrypt, n=2^14). Server-side sessions; only a SHA-256 of the token is stored. Cookie `ks_session`: httpOnly, SameSite=Lax, `Secure` when `KS_SECURE_COOKIES=1`. |
| Tenancy | Every case and audit event carries `org_id`. Another lender's case returns 404, not 403, so IDs are not confirmable (`test_tenant_isolation_and_auth`, E2E step 11b). |
| Roles | ADMIN, MAKER, CHECKER. Only admins add people. Decision actor is always the signed-in user; the client cannot choose it. |
| Four-eyes | Server rejects a checker action by the user who made the recommendation (by user id, not name). |
| Audit | Hash-chained log; each decision records `actor_id`. |
| Abuse | Rate limits: sign-up 5/h, login 10/5 min, demo login 30/5 min per IP (in-memory, single process). Uploads capped at 20 MB; empty files rejected; amount 1 to 5 crore. |
| Money | `NUMERIC(16,2)` in Postgres. |
| Browser | Same-origin API through Next.js rewrites (no CORS needed). CSP `default-src 'self'`, X-Frame-Options DENY, HSTS, nosniff, Referrer-Policy. |
| Demo | Shared synthetic workspace; `KS_DEMO_ENABLED=0` removes it and `/auth/demo`. The public `/showcase` reads only that org. |

## Known gaps, in order
1. Rate limits are per process; use Redis-backed limits before running more than one API replica.
2. No SSO, MFA, password reset or session revocation UI.
3. CSP allows `'unsafe-inline'` scripts (Next.js inline runtime); move to nonces.
4. Signing key is a file (`KS_SIGNING_KEY_PATH`); needs KMS/HSM, rotation and a published public key.
5. No encryption at rest beyond the host's disk; no retention or deletion workflow (DPDP Act 2023).
6. Audit chain verification is global across orgs; per-org chains would let a lender verify only its own.
7. No independent penetration test.

Report a vulnerability privately to the repository owner, not as a public issue.
