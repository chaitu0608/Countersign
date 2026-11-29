# Security

**Prototype. Not certified or audited against any regulation. Do not process real personal or financial data yet.**

## Controls in place (tests: `backend/tests/test_security.py`, `test_api_pipeline.py`, `frontend/e2e`)
| Area | Control | Evidence |
|---|---|---|
| Authentication | scrypt (n=2^14) passwords; server-side sessions storing only the token's SHA-256; cookie httpOnly, SameSite=Lax, `Secure` with `KS_SECURE_COOKIES=1`; 7-day expiry | expired and forged sessions → 401; logout revokes the token (replay → 401) |
| Tenancy | `org_id` on every case and audit event; other tenants get 404 (existence not confirmed) | all 12 case endpoints checked against a second org; a random UUID behaves the same |
| Roles | ADMIN, MAKER, CHECKER; only admins add people; the actor is always the session user (client-sent actor/role ignored) | maker cannot invite or confirm; checker cannot recommend |
| Four-eyes | the checker must be a different user id than the maker, admins included | admin self-confirm → 422 |
| Concurrency | decisions on a case are serialized (Postgres `FOR NO KEY UPDATE` + process lock) | two checkers confirm at once → exactly one 200 |
| Duplicates | a pending recommendation cannot be overwritten; a decided case cannot be confirmed again | 422 in tests |
| Demo | each visitor gets a private sandbox copy (24 h); sandboxes cannot analyze files or add people; the template is found by `kind`, not by name | two visitors isolated; an org named like the demo does not hijack `/showcase` |
| Uploads | 20 MB per file; empty and malformed files rejected; amount 1 to 5 crore | 413/422 in tests |
| Abuse | rate limits: sign-up 5/h, login 10 per 5 min per email+IP, new demo sandbox 10 per 10 min per IP | in-memory |
| Money | `NUMERIC(16,2)`; balances reconcile to the paisa | test over a full statement |
| Audit | hash-chained log; decisions record `actor_id`; chain intact after all attack tests | test |
| Browser | one origin; CSP `default-src 'self'`, frame-ancestors none, HSTS, nosniff | headers checked through Next and Caddy |
| Secrets | none in git (checked before each push); signing key file git-ignored | `git ls-files` scan |
| Logs | the app logs no narrations, amounts or tokens; uvicorn access logs show paths only | code search |
| Dependencies | `pip-audit`: no known vulnerabilities (2026-11-29) | npm below |

## Open issues, by severity
| Sev | Issue | Evidence | Impact | Next action |
|---|---|---|---|---|
| High | Next.js 14.2.35 advisories incl. request smuggling in rewrites, RSC and image-optimizer DoS; fixed only in Next 16 | `npm audit --omit=dev` | a public deployment that proxies the API through Next rewrites is exposed | deploy behind the Caddy edge (routes `/api` around Next); plan Next 16 + React 19 and re-test Tremor |
| High | No SSO/MFA, password reset or session list | not built | weak account hygiene for a lender | P1 before real data |
| Med | Rate limits are per process | in-memory dict | bypass with several replicas | Redis-backed limits before scaling |
| Med | CSP allows `'unsafe-inline'` scripts | Next inline runtime | CSP does not reduce XSS impact | nonces |
| Med | Signing key is a file | `KS_SIGNING_KEY_PATH` | key theft = forged passports | KMS/HSM, rotation, published public key |
| Med | No encryption at rest, retention or deletion workflow | — | DPDP Act 2023 obligations | data-protection review before pilot data |
| Low | Audit chain verification is global across orgs | `/audit` | a lender cannot verify only its own chain | per-org chains |
| Low | PDF parsing (PyMuPDF) of untrusted files runs in the worker process | — | parser bugs reach the app | isolate the parser |

Report a vulnerability privately to the repository owner, not as a public issue.
