# Strategy: why Countersign can be a company

Built with the `beachhead-segment`, `ideal-customer-profile`, `value-proposition`, `positioning-ideas`, `pricing-strategy`
and `pre-mortem` skills. Facts come from `RESEARCH_BRIEF.md`; everything else is labelled a hypothesis.

## 1. The shift we ride (verified)
- RBI requires **banks** not to take collateral on MSE loans up to ₹20 lakh sanctioned or renewed from 1 April 2026 (MSME Lending Amendment Directions, 9 Feb 2026, rbi.org.in notification 13290). This binds banks, not NBFCs; it matters here because the bank side of a co-lent MSE loan underwrites on cash flow, not collateral.
- RBI's Co-Lending Directions are in force from 1 January 2026: each partner keeps at least 10% of every loan; default-loss guarantee capped at 5% (RBI Master Direction 12888; retention and DLG figures from secondary summaries, check the text). Both partners carry the loan, so each needs to trust the other's underwriting.
- Account Aggregator and GST data are now the sanctioned rails for cash-flow lending.

More unsecured MSME credit, shared between two lenders, on data that can be checked. That needs a file both lenders trust.

## 2. Beachhead (scored with `beachhead-segment`)
| Segment | Burning pain | Willingness to pay | Winnable | Referral | Pick |
|---|---|---|---|---|---|
| **NBFCs/fintechs originating co-lent MSME loans** | Partner banks re-check files; fraud risk with 10% skin in the game | Per-file cost vs analyst hours | Fragmented mid-size lenders; no standard "verifiable file" | **High: every partner bank sees the passport** | ✅ |
| Banks underwriting MSE loans directly | Real, but long sales cycles | High | Hard (incumbent vendors, procurement) | Medium | Later |
| Invoice/supply-chain finance platforms | Circular invoices | Medium | Medium | Medium | Later |

**ICP:** NBFC or fintech lender, mid-size, originating MSME loans and co-lending with at least one bank; buyer is the Chief Credit Officer.

## 3. Positioning (`positioning-ideas`)
**Statement:** For NBFCs co-lending to small businesses, Countersign is the underwriting file a partner bank can verify, not just read. Unlike bank-statement analysers, every file is cross-checked against GST, scanned for circular money and edited PDFs, explained to the rupee, and cryptographically sealed.

**Why it can be big (hypothesis):** the passport is a network wedge. Each partner bank that learns to verify passports can ask its other originators for them; each originator wants one format for all its partner banks. A file standard spreads lender to lender.

## 4. Value proposition (`value-proposition`)
| Customer job | Pain today | Countersign |
|---|---|---|
| Decide fast | Manual statement reading | Ten agents analyse a file in seconds |
| Catch fraud | Circular turnover, edited PDFs, UPI-paid loans | Loop detection, PDF forensics, EMI detection |
| Explain decisions | Black-box scores | Exact SHAP points, adverse reasons, audit log |
| Be trusted by the partner | Partner re-underwrites | Signed passport; ₹1 change is detected |

## 5. Pricing hypothesis (`pricing-strategy`) — to validate, no prices set
- **Value metric:** files underwritten (scales with loan volume).
- **Structure:** per-file fee for analysis + passport; partner banks verify free (drives the network), with a paid tier for portfolio monitoring.
- **Validate:** interview 10 credit heads on cost per manually reviewed file and on partner-bank re-check time.

## 6. Pre-mortem (`pre-mortem`): how this fails
| Failure | Early signal | Mitigation |
|---|---|---|
| Accuracy collapses on real narrations | Pilot categorizer F1 well below synthetic | Label pilot data first; human-in-the-loop on low confidence |
| Banks won't trust a startup's signature | Partner asks to re-check anyway | Bank-held keys / co-signing; open verification spec |
| Data-access friction (AA/GST consent) | Low file completion in pilot | Start with lenders already on AA |
| Regulatory interpretation shifts | Co-lending circulars amended | Keep rules configurable; compliance advisor |
| Incumbent analysers add "verification" | Competitor announcements | Win on GST triangulation + passport standard + speed of pilots |

## 7. Next 90 days (scope guard)
1. Two design-partner NBFCs; 200 consented files labelled.
2. SSO + per-case access; hosted pilot environment.
3. Measure categorizer F1 and analyst time saved on real files.
Nothing else gets built until these are measured.
