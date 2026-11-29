# Scope

## P0: needed before showing it to a credit head (done)
- Sign-in, lender workspaces with isolation, roles, server-side four-eyes.
- Landing page that says who it is for and what it does in five seconds, using only real demo numbers.
- One-click synthetic demo workspace.
- Same-origin hosting shape, security headers, 404/error pages, robots/sitemap, metadata.
- Exact money columns.

## P1: before a paid pilot
- Redis-backed rate limits; password reset; session list and revoke.
- Per-org audit chain; export of the case file as PDF for the partner bank.
- Real hosting behind TLS with KMS-held signing key (needs approval and spend).
- Measure accuracy on consented real files; publish the result either way.

## Backlog (not now)
Live Account Aggregator and GSTN connections, SSO/MFA, retraining on real data, billing, bank-side verifier portal,
mobile layouts for analysts' detailed screens, more languages.

## Out of scope
Making credit decisions automatically; consumer lending; storing data without consent.
