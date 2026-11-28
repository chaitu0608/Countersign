# Security

**This is a prototype. Do not process real personal or financial data with it.**

| Area | Today | Needed before real use |
|---|---|---|
| Authentication | None; anyone reaching the server can read every case | SSO (OIDC/SAML), sessions, roles |
| Authorization | None | Per-case access, maker/checker roles bound to identity |
| Audit | Hash-chained log of analyses and decisions; actor name is typed | Bind actors to identities; log views and exports |
| Signing key | Ed25519 key auto-generated at `backend/artifacts/keys/ed25519.key` (git-ignored), or `KS_SIGNING_KEY_PATH` | HSM or cloud KMS, rotation, published public key |
| Data at rest | Postgres and files in `backend/storage/` unencrypted | Encryption, retention policy, deletion on request (DPDP Act 2023) |
| Transport | HTTP on localhost | TLS everywhere |
| Secrets | None required; see `.env.example` | Secret manager |

Report a vulnerability privately to the repository owner rather than opening a public issue.
