# Research brief — KhataSense v2

Status key: **VERIFIED** (primary source read via search result), **SECONDARY** (news/vendor/sandbox),
**UNVERIFIED** (convention used in code without a primary source; must be checked before real use).
Research date: 2026-11-28.

## 1. Regulatory

### 1.1 Collateral-free MSE lending — ₹20 lakh
- RBI *Lending to MSME Sector (Amendment) Directions, 2026*, RBI/2025-26/206, FIDD.MSME & NFS.BC.No.12/06.02.31/2025-26, dated 9 Feb 2026. **VERIFIED**
- Collateral-free limit for MSE loans raised from ₹10 lakh to ₹20 lakh; applies to MSE loans **sanctioned or renewed on or after 1 April 2026**. **VERIFIED**
- Banks may use Credit Guarantee Scheme cover where applicable; PMEGP units covered. **VERIFIED (summary)**
- Pre-existing discretion up to ₹25 lakh for units with good track record. **SECONDARY** — not confirmed against amended text.
- Sources: https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=13290 ,
  https://website.rbi.org.in/web/rbi/-/notifications/lending-to-micro-small-medium-enterprises-msme-sector-amendment-directions-2026
- **Code use:** `COLLATERAL_FREE_LIMIT_INR = 2_000_000`; a safe sanction limit ≤ this is flagged `collateral_free_eligible` (eligibility still requires lender policy; we only flag the tier).

### 1.2 Co-Lending Arrangements Directions, 2025
- Dated 6 Aug 2025; in force **1 Jan 2026** (or earlier per RE policy). **VERIFIED**
- Applies to commercial banks (excl. SFB, LAB, RRB), AIFIs, NBFCs incl. HFCs. Not to consortium/syndication. **VERIFIED**
- Each partner retains **≥10%** of each individual loan. **SECONDARY** (YourStory, CARE summary)
- Originating RE may offer **DLG ≤ 5%** of outstanding portfolio. **SECONDARY**
- Borrower is charged the **blended interest rate**. **VERIFIED** (formula not confirmed).
  Code uses the share-weighted average `r = s_a·r_a + s_b·r_b` — **UNVERIFIED** formula.
- KFS disclosure for co-lent loans — **UNVERIFIED** from search; modelled on the general KFS requirement.
- No cherry-picking / synchronized asset classification / audit trail — from directive; **UNVERIFIED** wording.
- Sources: https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12888 ,
  https://yourstory.com/2025/08/kyc-rbi-co-lending-directions-nbfc-digital-lending

### 1.3 Co-Lending Credit Appraisal Memo (CAM) — fields we transmit
No regulator-prescribed CAM format was found (**UNVERIFIED**). Our CAM carries:
case_id, borrower (name, GSTIN, PAN-masked, constitution, sector, city), facility (amount, tenor, purpose),
co-lending split (originator share ≥10%, partner share, each rate, blended rate, DLG %),
cash-flow (true operating revenue, net credit turnover, ABB, adjusted DSCR, P10/P50/P90 90-day NOCF),
GST triangulation (reconciliation ratio, ITC variance %, filing discipline, receivables > 45 d),
forensics (document integrity score, circular loops, buyer HHI/top-1 share, anomaly flags),
score (300–900, EWS band, top SHAP reasons), passport (Merkle root, signature, model version), KFS summary.

### 1.4 Section 43B(h) / MSMED Act
- Income-tax s.43B(h): payment to MSE suppliers beyond the MSMED Act s.15 limit (45 days with agreement) is
  deductible only on payment. **SECONDARY** (well-established; not re-verified in this pass).
- Code: borrower receivables outstanding > 45 days = trapped working capital `receivables_gt_45d_inr`.

## 2. Data schemas

### 2.1 ReBIT AA — Deposit FI type schema v2.0.0
- v2.0.0 for Deposit/RD/TD published 23 Jan 2025; namespace `http://api.rebit.org.in/FISchema/deposit`. **VERIFIED**
- `Summary.currentBalance` (string, required). **VERIFIED**
- Transaction attributes `txnId, type (CREDIT|DEBIT), mode, amount, currentBalance, transactionTimestamp, valueDate, narration, reference` — **SECONDARY** (Finvu sandbox).
- `mode` enumeration used: `UPI, FT, ATM, CASH, CARD, OTHERS` — **UNVERIFIED**.
- JSON shape used:
  `{"Account": {"type":"deposit","maskedAccNumber","linkedAccRef","version":"2.0.0",
    "Profile":{"Holders":{"type":"SINGLE","Holder":[{"name","pan","mobile","email","ckycCompliance"}]}},
    "Summary":{"currentBalance","currency":"INR","balanceDateTime","type":"CURRENT","branch","ifscCode","openingDate","status":"ACTIVE"},
    "Transactions":{"startDate","endDate","Transaction":[...]}}}`
- Sources: https://specifications.rebit.org.in/api_schema/account_aggregator/documentation/deposit.html ,
  https://finvu.github.io/sandbox/fip_data_api.html

### 2.2 GSTN returns
- GSTN has **not published an official JSON schema**; community specs are reverse-engineered. **SECONDARY**
- GSTR-2B JSON may nest under `data.docdata.b2b`; period `MM-YYYY` style. **SECONDARY**
- Field names used (portal conventions, **UNVERIFIED**):
  - GSTR-1: `{"gstin","fp":"MMYYYY","b2b":[{"ctin","inv":[{"inum","idt":"DD-MM-YYYY","val","pos","itms":[{"itm_det":{"txval","rt","iamt","camt","samt"}}]}]}]}`
  - GSTR-3B: `{"gstin","ret_period","filing_date","sup_details":{"osup_det":{"txval","iamt","camt","samt","csamt"}},"itc_elg":{"itc_avl":[{"ty":"OTH","iamt","camt","samt","csamt"}]}}`
  - GSTR-2B: `{"data":{"gstin","rtnprd","docdata":{"b2b":[{"ctin","trdnm","inv":[{"inum","dt","val","txval","igst","cgst","sgst","itcavl":"Y"}]}]},"itcsumm":{...}}}`
- Due dates used: GSTR-1 11th, GSTR-3B 20th of following month — **SECONDARY** (standard monthly filers).
- Sources: https://tutorial.gst.gov.in/userguide/returns/Manual_gstr2b.htm ,
  https://gist.github.com/the-solipsist/d60d4ec9dea279406916b604555ac21e

## 3. Market and UI patterns
- Midday (midday-ai/midday), Tremor Blocks, shadcn/ui: dense transaction tables with faceted filters,
  slide-over detail drawers, KPI cards with small trend lines, neutral palette with semantic status colors.
  Patterns only; no code or branding copied. **SECONDARY** (general knowledge of these public projects).
- Indian incumbents: Vyapar, Khatabook (owner-facing ledgers); Account Aggregator ecosystem for lenders.

## 4. Known gaps to close before any real use
Co-lending blended-rate formula and KFS fields; full ReBIT deposit.xsd mandatory/optional list and `mode` enum;
GSTN official field definitions; legal review (DPDP Act 2023, RBI digital lending directions).
