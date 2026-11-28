---
name: indian-msme-forensics
description: Use when writing ingestion, GST reconciliation, circular-trading or scoring code; enforces Indian banking and tax semantics.
---
- Narrations: UPI/<ref>/<vpa>, NEFT/<UTR>/<name>, RTGS/<UTR>, IMPS/<ref>, ACH/NACH DR <mandate>, NACH RTN (bounce).
- ABB: average of daily closing balances (or of the 5th/15th/25th snapshots; state which).
- Net Credit Turnover: credits minus loan disbursals, reversals, inter-account transfers and circular credits.
- Adjusted DSCR: (operating cash flow) / (all debt service incl. detected informal EMIs).
- GSTR-3B vs GSTR-2B: ITC claimed in 3B table 4 vs ITC available in 2B; report the variance %.
- MSMED Act s.15 / Income-tax s.43B(h): payables to MSEs beyond 45 days (with agreement) are disallowed; track receivables > 45 days.
