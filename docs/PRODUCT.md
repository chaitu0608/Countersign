# Product

**One line:** the underwriting file a partner bank can verify.

**First user:** the Chief Credit Officer of a mid-size NBFC that co-lends MSME loans with a bank.
**Their problem:** turnover in a small business's bank statement can be dressed up (money sent in circles, loans repaid over UPI,
edited PDFs). Checking by hand is slow and the partner bank often redoes it.
**What Countersign does:** reads the bank statement (AA JSON, CSV or PDF) and GST returns, classifies every transaction,
finds circular loops on the money graph, checks the PDF for edits, forecasts and stress-tests cash flow, explains the score
factor by factor, and seals the evidence in a signed Merkle passport. A maker recommends, a different checker confirms.
**The outcome to aim for next:** a warm contact at an NBFC runs the demo and agrees to a pilot on consented files.

## Principles (the product's ideology)
1. **Verify, don't trust.** Every number traces to transactions; every file can be checked without us.
2. **Honest about what is measured.** Synthetic-data metrics are labelled as such. No invented customers or claims.
3. **Credit-memo plain.** Words a credit officer uses. No "AI magic".
4. **Humans decide.** The model supports; the maker and checker decide, and both are on the record.
5. **Smallest sufficient change.** Scope is below; anything else waits.

See STARTUP.md for beachhead, positioning, pricing hypothesis and pre-mortem.

## Scope

### P0: needed before showing it to a credit head (done)
- Sign-in, lender workspaces with isolation, roles, server-side four-eyes.
- Landing page that says who it is for and what it does in five seconds, using only real demo numbers.
- One-click synthetic demo workspace.
- Same-origin hosting shape, security headers, 404/error pages, robots/sitemap, metadata.
- Exact money columns.

### P1: before a paid pilot
- Redis-backed rate limits; password reset; session list and revoke.
- Per-org audit chain; export of the case file as PDF for the partner bank.
- Real hosting behind TLS with KMS-held signing key (needs approval and spend).
- Measure accuracy on consented real files; publish the result either way.

### Backlog (not now)
Live Account Aggregator and GSTN connections, SSO/MFA, retraining on real data, billing, bank-side verifier portal,
mobile layouts for analysts' detailed screens, more languages.

### Out of scope
Making credit decisions automatically; consumer lending; storing data without consent.
