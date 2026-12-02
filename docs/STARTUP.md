# Startup readiness

Facts only. No customers, revenue, interviews, partnerships or certifications exist yet.

## Founder diagnostic (answered honestly)
- **Who has the problem badly?** NBFC credit heads co-lending MSME loans with banks (hypothesis; zero interviews yet).
- **What do they do today?** Bank-statement analysers plus manual review; partner banks re-check.
- **Narrowest wedge:** the verifiable underwriting file for small-ticket MSE loans that an NBFC co-lends with a bank under the 2026 co-lending directions, where the bank side cannot lean on collateral (≤ ₹20 lakh, bank mandate from 1 April 2026).
- **Evidence of demand:** none yet. Next: one warm contact runs the demo.
- **Why us / why now:** dated regulatory changes (see Strategy below); a working, verifiable pipeline exists.

## Founder answers (evidence-based; hypotheses are marked)
**What is Countersign?** Underwriting support for MSME loans that an NBFC co-lends with a bank. It reads the borrower's bank
statement and GST returns, separates real revenue from circular money, informal EMIs and owner drawings, checks the PDF for
edits, stress-tests repayment, explains the score factor by factor, and seals the evidence in a signed Merkle passport that
the partner bank can verify without trusting us. A maker recommends; a different checker decides; every step is logged.

**Who is the customer?** Buyer: Chief Credit Officer of a mid-size NBFC co-lending MSME loans with banks. Daily users: credit
analysts. Verifier: the partner bank's co-lending desk. (Hypothesis: zero interviews so far.)

**What is broken today?** Analysts read statements and GST returns by hand or with a statement analyser; turnover can be
inflated by money sent in loops, loans repaid over UPI are invisible to bureaus, PDFs can be edited, and the partner bank often
re-checks the file because it cannot verify what the originator saw. (Hypothesis built from public descriptions of the
workflow; to be confirmed in interviews.)

**Why is it significant?** Under the RBI Co-Lending Directions in force from 1 January 2026, each partner keeps at least 10% of
every loan, so each carries the other's underwriting risk. Banks may not take collateral on MSE loans up to ₹20 lakh sanctioned
from 1 April 2026, so those decisions rest on cash flow. Sources: RBI Master Direction 12888; MSME Lending Amendment
Directions 2026 (notification 13290).

**What is different?** Bank-statement analysers (Perfios, FinBox, Digitap and others) already parse and categorise
statements; that is table stakes. Countersign's differentiated parts, in this codebase today: (1) GST-to-bank triangulation
and ITC 2B-vs-3B variance in the same file; (2) circular-loop detection on the counterparty graph; (3) a signed Merkle
passport with per-transaction inclusion proofs that a third party verifies; (4) exact score attributions (points add up to
the score); (5) server-enforced four-eyes with a hash-chained audit log. Expected features we also have: categorisation,
anomaly flags, PDF checks, forecast, stress test.

**Initial wedge:** the verifiable file passed from an NBFC originator to its partner bank for small-ticket co-lent MSE loans.

**Long-term vision (hypothesis):** the passport becomes the shared file format between co-lenders; each bank that verifies
passports asks its other originators for them, which is the network effect that would make Countersign hard to replace.

**First five customers (plan, not done):** (1) the founder's warm contact; (2) ask that credit head which partner bank
re-checks most and which peer NBFCs share that bank; (3) offer a free, time-boxed pilot on 50–200 consented files measured
against their own decisions; (4) use the partner bank's view of the passport to reach its other originators; (5) publish the
pilot measurement either way.

**Pricing hypothesis:** per file underwritten (analysis + passport), verification free for partner banks, a paid
portfolio-monitoring tier. No price is set; the interview guide below asks for the inputs.

**Largest risks:** accuracy on real, messy narrations is unknown; banks may not accept a startup's signature (mitigation:
bank-held or co-signing keys); AA/GST consent friction; incumbents adding verification; data-protection obligations before any
real data.

**What the first conversation must validate:** that partner banks really re-check originator files, how long that takes,
whether circular turnover and UPI-paid loans are seen in their book, and who would sign a pilot.

## 90-second demo (uses only what is built)
| Time | Do | Say |
|---|---|---|
| 0:00 | Open the site; let Fig. 01 move from Read to Separate | "This is one borrower's full statement. Blue is money that left and came back." |
| 0:10 | Click **Try the demo workspace** | "You get a private copy with four synthetic borrowers. No real data." |
| 0:15 | Open **Vardhman Synthetics & Impex** | "₹6.24 Cr of credits, but true operating revenue is far lower; score 583, watchlist." |
| 0:25 | Point at score attribution | "Every point of the score is a named factor; they add up exactly." |
| 0:35 | **GST & network** tab: loop list and graph | "Fifteen loops back to the business, the biggest ₹93 L four times. GST also shows a 28% input-tax-credit gap." |
| 0:50 | **Agents & decision**: Recommend approve | "The analyst recommends." Then **Act as checker** in the header. |
| 1:00 | As checker, try then **Confirm** | "A different person must confirm; the server enforces it." |
| 1:10 | **Verifier**: verify, then Simulate tamper | "Change one rupee and the partner bank's check fails, and it says which transaction." |
| 1:25 | Close | "That file is what your partner bank gets instead of a PDF and a promise." |

## Interview guide: NBFC chief credit officer (45 minutes, no pitch until the end)
Record answers verbatim; do not lead. Nothing here is a finding until it is asked.
1. Walk me through the last MSME file you co-lent with a bank, from documents in to disbursal.
2. Which steps does the partner bank redo? How long does that take? What happens when they disagree?
3. How do you check a statement today (tool, analyst, both)? What does a file cost you in analyst time?
4. When did a file last turn out to be dressed up? How was it found? What did it cost?
5. Circular transfers, UPI-paid loans, edited PDFs: which have you seen this year? How often?
6. How do you use GST returns against bank data today, if at all?
7. What would your partner bank need to accept your file without re-checking? Who there decides?
8. What does model-risk or audit ask you to evidence about a credit decision?
9. If a pilot ran 100 of your past files, what result would make you change how you work?
10. Who else would need to say yes to a pilot, and what would stop it?
Then show the 90-second demo and ask: "What is wrong or missing?"

## Scorecard (out of 100): same rubric as the first assessment
| Area | Before | Now | Evidence |
|---|---|---|---|
| Problem and wedge clarity | 13/15 | 13/15 | Buyer and wedge clear; regulation wording corrected (the ₹20 lakh rule binds banks); still no interviews |
| Product works end to end | 17/20 | 18/20 | Full journey E2E-tested incl. private demo with maker and checker; risk signals now explain what, why, evidence, next check; synthetic data only |
| Technical depth / defensibility | 13/15 | 13/15 | GST triangulation, loop detection, forensics, exact attributions, verifiable passport; models over-confident at the clamps (ML.md) |
| Security and trust basics | 10/15 | 12/15 | 3 real flaws fixed (demo cross-visitor corruption, demo-name hijack of /showcase, concurrent-checker race); 7 adversarial tests; open: Next.js advisory, no SSO/MFA/KMS, no DPDP review |
| Design and site | 8/10 | 8/10 | One consistent system across site and app, every figure live from the demo; built on a licensed template rather than an original identity; no user testing |
| Hostability | 6/10 | 8/10 | Compose verified from a fresh clone (4 build/run defects fixed), Postgres volume, TLS edge, CI; not deployed; model artifacts not in git; `apt-get libgomp1` line unverified here |
| Customer evidence | 0/10 | 0/10 | No conversations, pilots, LOIs or revenue |
| Go-to-market plan | 3/5 | 4/5 | Interview guide, 90-second demo, first-five plan; no channel tested |
| **Total** | **70** | **76/100** | |

## Readiness, by category
| Category | Verdict | Why |
|---|---|---|
| Synthetic-data demonstration | **Ready** | Public landing with live demo data; private demo per visitor; full maker → checker → audit → verify journey passes E2E |
| Controlled customer pilot (consented real files) | **Not ready** | Needs: hosting behind TLS with a KMS-held key, a data-protection (DPDP) review and consent terms, SSO or at least password reset and session revocation UI, the Next.js advisory addressed (edge or upgrade), Redis rate limits, and recalibration once real labels exist |
| Live financial production | **Not ready** | All of the above plus independent model validation, penetration test, monitoring and on-call, retention and deletion, and the lender's own risk sign-off |

**Overall verdict on the original scale: CONDITIONALLY READY**: ready to show the warm contact and run interviews now;
not ready to receive real borrower data.

## Unresolved issues
| Severity | Issue | Evidence | Business impact | Next action |
|---|---|---|---|---|
| Critical (for pilot) | No customer evidence | none exists | the thesis is unproven | 10 interviews with the guide above, starting with the warm contact |
| High | Next.js 14 advisories (fix only in 16) | `npm audit` | a public demo could be attacked through rewrites | deploy behind the Caddy edge; schedule the Next 16 upgrade |
| High | No SSO/MFA/password reset | not built | a lender's IT will not approve | P1 build before pilot data |
| High | Models validated only on generator data; over-confident outputs | ML.md | numbers may mislead a credit committee | label 200 consented files; recalibrate; show uncertainty |
| Medium | Signing key is a file | SECURITY.md | forged passports if stolen | KMS before pilot |
| Medium | Per-process rate limits | SECURITY.md | bypass with replicas | Redis limits before scaling |
| Medium | Model artifacts not versioned outside the machine that trained them | DEPLOYMENT.md | a fresh host must retrain (≈7 min) | publish artifacts to private storage with a checksum, or train in CI and upload |
| Low | `apt-get install libgomp1` unverified in this sandbox | DEPLOYMENT.md | image build could fail on a host | verify on the Mac with the commands in DEPLOYMENT.md |

## Strategy

Facts come from `RESEARCH_BRIEF.md`; everything else is labelled a hypothesis.

### 1. The shift we ride (verified)
- RBI requires **banks** not to take collateral on MSE loans up to ₹20 lakh sanctioned or renewed from 1 April 2026 (MSME Lending Amendment Directions, 9 Feb 2026, rbi.org.in notification 13290). This binds banks, not NBFCs; it matters here because the bank side of a co-lent MSE loan underwrites on cash flow, not collateral.
- RBI's Co-Lending Directions are in force from 1 January 2026: each partner keeps at least 10% of every loan; default-loss guarantee capped at 5% (RBI Master Direction 12888; retention and DLG figures from secondary summaries, check the text). Both partners carry the loan, so each needs to trust the other's underwriting.
- Account Aggregator and GST data are now the sanctioned rails for cash-flow lending.

More unsecured MSME credit, shared between two lenders, on data that can be checked. That needs a file both lenders trust.

### 2. Beachhead (scored with `beachhead-segment`)
| Segment | Burning pain | Willingness to pay | Winnable | Referral | Pick |
|---|---|---|---|---|---|
| **NBFCs/fintechs originating co-lent MSME loans** | Partner banks re-check files; fraud risk with 10% skin in the game | Per-file cost vs analyst hours | Fragmented mid-size lenders; no standard "verifiable file" | **High: every partner bank sees the passport** | ✅ |
| Banks underwriting MSE loans directly | Real, but long sales cycles | High | Hard (incumbent vendors, procurement) | Medium | Later |
| Invoice/supply-chain finance platforms | Circular invoices | Medium | Medium | Medium | Later |

**ICP:** NBFC or fintech lender, mid-size, originating MSME loans and co-lending with at least one bank; buyer is the Chief Credit Officer.

### 3. Positioning (`positioning-ideas`)
**Statement:** For NBFCs co-lending to small businesses, Countersign is the underwriting file a partner bank can verify, not just read. Unlike bank-statement analysers, every file is cross-checked against GST, scanned for circular money and edited PDFs, explained to the rupee, and cryptographically sealed.

**Why it can be big (hypothesis):** the passport is a network wedge. Each partner bank that learns to verify passports can ask its other originators for them; each originator wants one format for all its partner banks. A file standard spreads lender to lender.

### 4. Value proposition (`value-proposition`)
| Customer job | Pain today | Countersign |
|---|---|---|
| Decide fast | Manual statement reading | Ten agents analyse a file in seconds |
| Catch fraud | Circular turnover, edited PDFs, UPI-paid loans | Loop detection, PDF forensics, EMI detection |
| Explain decisions | Black-box scores | Exact SHAP points, adverse reasons, audit log |
| Be trusted by the partner | Partner re-underwrites | Signed passport; ₹1 change is detected |

### 5. Pricing hypothesis (`pricing-strategy`) — to validate, no prices set
- **Value metric:** files underwritten (scales with loan volume).
- **Structure:** per-file fee for analysis + passport; partner banks verify free (drives the network), with a paid tier for portfolio monitoring.
- **Validate:** interview 10 credit heads on cost per manually reviewed file and on partner-bank re-check time.

### 6. Pre-mortem (`pre-mortem`): how this fails
| Failure | Early signal | Mitigation |
|---|---|---|
| Accuracy collapses on real narrations | Pilot categorizer F1 well below synthetic | Label pilot data first; human-in-the-loop on low confidence |
| Banks won't trust a startup's signature | Partner asks to re-check anyway | Bank-held keys / co-signing; open verification spec |
| Data-access friction (AA/GST consent) | Low file completion in pilot | Start with lenders already on AA |
| Regulatory interpretation shifts | Co-lending circulars amended | Keep rules configurable; compliance advisor |
| Incumbent analysers add "verification" | Competitor announcements | Win on GST triangulation + passport standard + speed of pilots |

### 7. Next 90 days (scope guard)
1. Two design-partner NBFCs; 200 consented files labelled.
2. SSO + per-case access; hosted pilot environment.
3. Measure categorizer F1 and analyst time saved on real files.
Nothing else gets built until these are measured.
