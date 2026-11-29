"""Co-lending Credit Appraisal Memo (CAM) and Key Facts Statement (KFS) summary.

Field list: RESEARCH_BRIEF 1.3 (no regulator-prescribed CAM format was found; UNVERIFIED).
Rules applied: >=10% retention per RE and DLG <= 5% (Co-Lending Directions 2025, SECONDARY);
blended rate as share-weighted average (formula UNVERIFIED); Rs 20 lakh collateral-free MSE tier (VERIFIED)."""
from __future__ import annotations

from backend.app.ml.scoring import COLLATERAL_FREE_LIMIT_INR, emi_for

MIN_RETENTION = 0.10
MAX_DLG = 0.05
# Illustrative arrangement terms (configurable per partnership agreement; not regulatory values)
ORIGINATOR_SHARE, PARTNER_SHARE = 0.20, 0.80
ORIGINATOR_RATE, PARTNER_RATE = 0.18, 0.105
DLG_OFFERED = 0.03
TENOR_MONTHS = 36
PROCESSING_FEE_PCT = 0.01


def _inr(x: float) -> str:
    return f"₹{x:,.0f}"


def build(case, entity, result, passport: dict) -> dict:
    m, rec, g = result.metrics, result.reconciliation, result.graph
    st = result.stress_baseline
    requested = case.requested_amount_inr
    sanction = min(requested, st["safe_sanction_limit_inr"]) if st["safe_sanction_limit_inr"] > 0 else 0.0
    blended = ORIGINATOR_SHARE * ORIGINATOR_RATE + PARTNER_SHARE * PARTNER_RATE
    emi = emi_for(sanction, blended, TENOR_MONTHS) if sanction > 0 else 0.0
    fee = sanction * PROCESSING_FEE_PCT
    checks = [
        {"rule": "Originator retention >= 10% of each loan", "value": ORIGINATOR_SHARE, "pass": ORIGINATOR_SHARE >= MIN_RETENTION, "source": "Co-Lending Directions 2025 (SECONDARY)"},
        {"rule": "Partner retention >= 10% of each loan", "value": PARTNER_SHARE, "pass": PARTNER_SHARE >= MIN_RETENTION, "source": "Co-Lending Directions 2025 (SECONDARY)"},
        {"rule": "DLG <= 5% of outstanding portfolio", "value": DLG_OFFERED, "pass": DLG_OFFERED <= MAX_DLG, "source": "Co-Lending Directions 2025 (SECONDARY)"},
        {"rule": "Early-warning band is not HIGH_STRESS", "value": m["ews_band"], "pass": m["ews_band"] != "HIGH_STRESS", "source": "Countersign policy"},
        {"rule": "Bank statement document integrity >= 80", "value": m["document_integrity_score"], "pass": m["document_integrity_score"] >= 80, "source": "Countersign policy"},
        {"rule": "Stress-tested safe sanction limit > 0", "value": st["safe_sanction_limit_inr"], "pass": st["safe_sanction_limit_inr"] > 0, "source": "Countersign policy"},
    ]
    eligible = all(c["pass"] for c in checks)
    top = [a for a in result.shap["attributions"]]
    return {
        "document": "Co-Lending Credit Appraisal Memo", "synthetic_data": True, "case_id": str(case.id),
        "borrower": {"name": entity.name, "gstin": entity.gstin, "pan_masked": entity.pan_masked, "constitution": entity.constitution,
                     "sector": entity.sector, "city": entity.city, "period": [m["period_start"], m["period_end"]]},
        "facility": {"requested_inr": requested, "recommended_sanction_inr": round(sanction, 2), "tenor_months": TENOR_MONTHS, "purpose": "Working capital term loan",
                     "collateral_free_tier": bool(0 < sanction <= COLLATERAL_FREE_LIMIT_INR), "collateral_free_limit_inr": COLLATERAL_FREE_LIMIT_INR},
        "co_lending": {"originator_share": ORIGINATOR_SHARE, "partner_share": PARTNER_SHARE, "originator_rate": ORIGINATOR_RATE, "partner_rate": PARTNER_RATE,
                       "blended_rate": round(blended, 5), "blended_rate_formula": "share-weighted average (UNVERIFIED, RESEARCH_BRIEF 1.2)",
                       "dlg_pct": DLG_OFFERED, "terms_note": "Illustrative arrangement terms; set per partnership agreement."},
        "cash_flow": {"true_operating_revenue_inr": m["true_operating_revenue_inr"], "net_credit_turnover_inr": m["net_credit_turnover_inr"],
                      "gross_credits_inr": m["gross_credits_inr"], "abb_inr": m["abb_inr"], "adjusted_dscr": m["adjusted_dscr"],
                      "detected_emi_monthly_inr": m["detected_emi_monthly_inr"], "forecast_90d_nocf": {k: result.forecast[k] for k in ("p10_inr", "p50_inr", "p90_inr")}},
        "gst_triangulation": {k: rec[k] for k in ("gst_bank_reconciliation_ratio", "invoice_match_rate", "itc_mismatch_pct", "filing_discipline_score", "receivables_gt_45d_inr")},
        "forensics": {"document_integrity_score": m["document_integrity_score"], "circular_loops": g["cycle_count"], "circular_credits_inr": m["circular_credits_inr"],
                      "buyer_hhi": g["buyer_concentration"]["hhi"], "top1_buyer_share": g["buyer_concentration"]["top1_share"],
                      "nach_bounces": m["nach_bounces"], "anomalous_days": len(result.anomalies["flagged_days"]),
                      "pdf_flags": [f["kind"] for f in result.pdf_forensics["forensic_flags"]][:10]},
        "score": {"credit_readiness_score": result.score, "ews_band": result.ews_band, "ews_reasons": m["ews_reasons"], "p_stress_12m": m["p_stress_12m"],
                  "top_negative_factors": top[:3], "top_positive_factors": top[-3:][::-1]},
        "stress_test_baseline": {k: st[k] for k in ("stressed_dscr_p50", "cash_breach_probability", "safe_sanction_limit_inr")},
        "eligibility": {"eligible": eligible, "checks": checks},
        "kfs": {"loan_amount_inr": round(sanction, 2), "annual_rate_blended": round(blended, 5), "tenor_months": TENOR_MONTHS, "emi_inr": round(emi, 2),
                "total_interest_inr": round(emi * TENOR_MONTHS - sanction, 2), "processing_fee_inr": round(fee, 2),
                "apr_note": "APR computation per KFS norms not implemented (UNVERIFIED); fee shown separately.",
                "lenders": [{"role": "Originating NBFC", "share": ORIGINATOR_SHARE, "rate": ORIGINATOR_RATE}, {"role": "Partner bank", "share": PARTNER_SHARE, "rate": PARTNER_RATE}]},
        "passport": {"merkle_root": passport["payload"]["merkle_root"], "signature": passport["signature"], "public_key": passport["public_key"],
                     "model_version": passport["payload"]["model_version"], "issued_at": passport["payload"]["timestamp"]},
    }


def to_markdown(c: dict) -> str:
    b, f, cl, cf, gt, fo, sc, k = c["borrower"], c["facility"], c["co_lending"], c["cash_flow"], c["gst_triangulation"], c["forensics"], c["score"], c["kfs"]
    lines = [f"# {c['document']}", "", "> Synthetic data. Prototype output, not a credit decision.", "",
             f"**Borrower:** {b['name']} · GSTIN {b['gstin']} · {b['sector']} · {b['city']}  ", f"**Period:** {b['period'][0]} to {b['period'][1]}", "",
             "## Facility", f"- Requested: {_inr(f['requested_inr'])}", f"- Recommended sanction: {_inr(f['recommended_sanction_inr'])} ({f['tenor_months']} months)",
             f"- Collateral-free tier (≤ {_inr(f['collateral_free_limit_inr'])}): {'Yes' if f['collateral_free_tier'] else 'No'}", "",
             "## Co-lending split", f"- Originator {cl['originator_share']:.0%} at {cl['originator_rate']:.2%}; partner {cl['partner_share']:.0%} at {cl['partner_rate']:.2%}",
             f"- Blended rate: {cl['blended_rate']:.3%} ({cl['blended_rate_formula']})", f"- DLG: {cl['dlg_pct']:.0%}", "",
             "## Cash flow", f"- True operating revenue: {_inr(cf['true_operating_revenue_inr'])}", f"- Net credit turnover: {_inr(cf['net_credit_turnover_inr'])}",
             f"- ABB: {_inr(cf['abb_inr'])} · Adjusted DSCR: {cf['adjusted_dscr']:.2f}",
             f"- 90-day NOCF forecast P10/P50/P90: {_inr(cf['forecast_90d_nocf']['p10_inr'])} / {_inr(cf['forecast_90d_nocf']['p50_inr'])} / {_inr(cf['forecast_90d_nocf']['p90_inr'])}", "",
             "## GST triangulation", f"- GST-to-bank reconciliation ratio: {gt['gst_bank_reconciliation_ratio']}", f"- Invoice match rate: {gt['invoice_match_rate']:.1%}",
             f"- ITC 3B vs 2B variance: {gt['itc_mismatch_pct']}%", f"- Filing discipline: {gt['filing_discipline_score']}",
             f"- Receivables > 45 days (s.43B(h) context): {_inr(gt['receivables_gt_45d_inr'])}", "",
             "## Forensics", f"- Document integrity: {fo['document_integrity_score']:.0f}/100", f"- Circular loops: {fo['circular_loops']} ({_inr(fo['circular_credits_inr'])} circular credits)",
             f"- Top buyer share: {fo['top1_buyer_share']:.0%} · HHI {fo['buyer_hhi']:.0f}", f"- NACH bounces: {fo['nach_bounces']}", "",
             "## Score", f"- Credit readiness: **{sc['credit_readiness_score']}** · band **{sc['ews_band']}**", *[f"- {r}" for r in sc["ews_reasons"]],
             "", "## Eligibility", *[f"- [{'x' if ch['pass'] else ' '}] {ch['rule']} ({ch['source']})" for ch in c["eligibility"]["checks"]],
             f"- **Eligible: {'Yes' if c['eligibility']['eligible'] else 'No'}**", "",
             "## KFS summary", f"- Loan {_inr(k['loan_amount_inr'])} · rate {k['annual_rate_blended']:.3%} · EMI {_inr(k['emi_inr'])} · fee {_inr(k['processing_fee_inr'])}", f"- {k['apr_note']}", "",
             "## Passport", f"- Merkle root `{c['passport']['merkle_root']}`", f"- Ed25519 signature `{c['passport']['signature'][:32]}…`", f"- Model {c['passport']['model_version']}"]
    return "\n".join(lines) + "\n"
