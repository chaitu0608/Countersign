# Product Marketing Context
**Document version:** v1
**Last updated:** 2026-11-29

## Product Overview
**One-liner:** The verifiable underwriting file for MSME co-lending.
**What it does:** Reads a small business's bank statement (Account Aggregator, CSV or PDF) and GST returns, separates real revenue from circular money and hidden loans, checks the PDF for edits, stress-tests repayment, explains the score, and seals the whole file so a co-lending partner can verify it to the rupee.
**Product category:** Cash-flow underwriting / credit decisioning for MSME lending (India).
**Product type:** B2B SaaS + API.
**Business model:** Hypothesis (to validate): per-case fee for analysis and passport, plus a platform fee for lenders that verify passports. No prices set.

## Target Audience
**Target companies:** NBFCs and fintech lenders originating small-ticket MSME loans, especially those co-lending with banks under the RBI Co-Lending Directions (in force 1 Jan 2026).
**Decision-makers:** Chief Credit Officer / Head of Risk (buyer); credit officers and analysts (users); partner-bank co-lending desk (verifier).
**Primary use case:** Underwrite a small-ticket MSE loan to be co-lent with a bank (banks may not take collateral up to ₹20 lakh from 1 Apr 2026) from bank and GST data, and hand the partner bank a file it can trust without redoing the work.
**Jobs to be done:**
- Find the business's true repayment capacity fast.
- Catch inflated turnover, hidden leverage and edited statements before disbursal.
- Get the partner bank to accept the file without re-underwriting it.
**Use cases:** first-time MSE loans; co-lent portfolio onboarding; periodic re-underwriting / early warning.

## Problems & Pain Points
**Core problem:** A small business's books can be dressed up (money sent in circles, loans paid by UPI, edited PDFs), and checking by hand is slow and inconsistent.
**Why alternatives fall short:**
- Bank-statement analysers summarise cash flow but do not prove the file was not edited after underwriting.
- Manual review does not scale and is hard to evidence to a partner bank.
- Bureau data misses informal loans.
**What it costs them:** analyst hours per file; partner banks re-checking files; losses from inflated turnover. (Quantify in pilots; no figures claimed yet.)
**Emotional tension:** "Will the partner bank trust my file?" "Did we miss a circular-trading ring?"

## Competitive Landscape
**Direct:** bank-statement and cash-flow analysis vendors — fall short on cryptographic verifiability and GST triangulation in one file.
**Secondary:** in-house credit teams with spreadsheets — slow, inconsistent.
**Indirect:** collateral-backed lending — excludes the MSEs the ₹20 lakh tier is meant for.

## Differentiation
**Key differentiators:** GST–bank triangulation; circular-loop detection on the money graph; PDF tamper forensics; SHAP points that add up exactly to the score; Ed25519-signed Merkle passport; maker/checker with hash-chained audit log.
**Why customers choose us (hypothesis):** the partner bank can verify, not trust.

## Objections
| Objection | Response |
|---|---|
| "Is it accurate on real data?" | Not yet measured; numbers so far are on synthetic data. A pilot on consented files measures it. |
| "Will it pass model-risk review?" | Every score is decomposed into exact factor points and logged; independent validation is part of the pilot plan. |
| "Data privacy?" | Designed for consent-based AA data; DPDP review and SSO are on the readiness list before real data. |

## Proof Points
**Metrics (synthetic, held-out):** see `backend/artifacts/model_benchmarks.json` — only cite live values.
**Customers / testimonials:** none yet. Do not invent.

## Brand Voice
**Tone:** plain, exact, calm. Like a good credit memo.
**Words to use:** verify, file, partner bank, cash flow, rupee, sealed.
**Words to avoid:** revolutionary, AI-powered magic, guaranteed, 100% accurate.

## Goals
**Primary site action:** Open the live demo / request a pilot.
**Current metrics:** none (pre-launch).

## Changelog
- v1 (2026-11-29): drafted from the codebase and research brief.
