# Startup readiness

Facts only. No customers, revenue, interviews, partnerships or certifications exist yet.

## Office-hours diagnostic (gstack method, answered honestly)
- **Who has the problem badly?** NBFC credit heads co-lending MSME loans with banks (hypothesis; zero interviews yet).
- **What do they do today?** Bank-statement analysers plus manual review; partner banks re-check.
- **Narrowest wedge:** the verifiable underwriting file for small-ticket MSE loans that an NBFC co-lends with a bank under the 2026 co-lending directions, where the bank side cannot lean on collateral (≤ ₹20 lakh, bank mandate from 1 April 2026).
- **Evidence of demand:** none yet. Next: one warm contact runs the demo.
- **Why us / why now:** dated regulatory changes (see STRATEGY.md); a working, verifiable pipeline exists.

## Founder answers (evidence-based; hypotheses are marked)
**What is KhataSense?** Underwriting support for MSME loans that an NBFC co-lends with a bank. It reads the borrower's bank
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
statements; that is table stakes. KhataSense's differentiated parts, in this codebase today: (1) GST-to-bank triangulation
and ITC 2B-vs-3B variance in the same file; (2) circular-loop detection on the counterparty graph; (3) a signed Merkle
passport with per-transaction inclusion proofs that a third party verifies; (4) exact score attributions (points add up to
the score); (5) server-enforced four-eyes with a hash-chained audit log. Expected features we also have: categorisation,
anomaly flags, PDF checks, forecast, stress test.

**Initial wedge:** the verifiable file passed from an NBFC originator to its partner bank for small-ticket co-lent MSE loans.

**Long-term vision (hypothesis):** the passport becomes the shared file format between co-lenders; each bank that verifies
passports asks its other originators for them, which is the network effect that would make KhataSense hard to replace.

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

## Scorecard (out of 100)
| Area | Score | Why |
|---|---|---|
| Problem and wedge clarity | 13 / 15 | Clear buyer, regulation-dated wedge; unvalidated by interviews |
| Product works end to end | 17 / 20 | Full pipeline, E2E-tested; synthetic data only |
| Technical depth / defensibility | 13 / 15 | GST triangulation, loop detection, forensics, exact SHAP, Merkle passport |
| Security and trust basics | 10 / 15 | Auth, tenancy, four-eyes, headers; no SSO, KMS, pen test, DPDP review |
| Design and site | 8 / 10 | Clear 5-second message, honest status; no user testing |
| Hostability | 6 / 10 | Same-origin, Docker files, env documented; not deployed, Compose not run |
| Customer evidence | 0 / 10 | No conversations, pilots or LOIs |
| Go-to-market plan | 3 / 5 | Beachhead, positioning, pricing hypothesis, 90-day plan; no channel tested |
| **Total** | **70 / 100** | |

## Verdict: CONDITIONALLY READY (for a customer pilot conversation)
Ready to demo to the warm contact today. Not ready for real borrower data until: TLS hosting with a KMS key, a data-
protection review, Redis rate limits and a signed pilot agreement covering consent. The biggest gap is customer evidence,
and only conversations close it.
