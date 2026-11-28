"""Triangulated GST-to-bank reconciliation and Section 43B(h) receivable aging."""
from __future__ import annotations

from datetime import date, datetime

import pandas as pd
from rapidfuzz import fuzz

FILING_DUE = {"GSTR1": 11, "GSTR3B": 20}  # SECONDARY: standard monthly filer due days (RESEARCH_BRIEF 2.2)


def _due(fp: str, day: int) -> date:
    m, y = int(fp[:2]), int(fp[2:])
    return date(y + (m == 12), m % 12 + 1, day)


def reconcile(bank: pd.DataFrame, gstr1: list[dict], gstr3b: list[dict], gstr2b: list[dict], period_end: date) -> dict:
    """bank needs columns: txn_id, ts, type, amount, counterparty, category."""
    invoices = []
    for per in gstr1:
        for b in per.get("b2b", []):
            for i in b["inv"]:
                invoices.append({"inum": i["inum"], "ctin": b["ctin"], "buyer": str(b.get("x_trdnm", "")).upper(),
                                 "idt": datetime.strptime(i["idt"], "%d-%m-%Y"), "val": float(i["val"]), "paid": 0.0, "txn_ids": []})
    invoices.sort(key=lambda x: x["idt"])
    credits = bank[(bank["category"] == "OPERATING_REVENUE") & (bank["type"] == "CREDIT")].sort_values("ts")
    matched_txn: dict[str, str] = {}
    for _, c in credits.iterrows():
        best, best_score = None, 0.0
        for inv in invoices:
            remaining = inv["val"] - inv["paid"]
            if remaining <= inv["val"] * 0.015:
                continue
            days = (c["ts"] - inv["idt"]).days
            if days < -3 or days > 150 or c["amount"] > remaining * 1.02:
                continue
            name = fuzz.token_set_ratio(c["counterparty"], inv["buyer"]) / 100 if inv["buyer"] else 0.0
            amt = 1 - min(1.0, abs(remaining - c["amount"]) / remaining)
            score = 0.6 * name + 0.4 * amt - 0.001 * days
            if (name >= 0.85 or amt >= 0.985) and score > best_score:
                best, best_score = inv, score
        if best is not None:
            best["paid"] += c["amount"]
            best["txn_ids"].append(c["txn_id"])
            matched_txn[c["txn_id"]] = best["inum"]

    total_inv = sum(i["val"] for i in invoices) or 1.0
    paid_val = sum(min(i["paid"], i["val"]) for i in invoices)
    end = datetime.combine(period_end, datetime.min.time())
    # Match rate on invoices old enough to be due (> 45 days, MSMED Act window); recent invoices are not failures
    due = [i for i in invoices if (end - i["idt"]).days > 45]
    due_val = sum(i["val"] for i in due) or 1.0
    due_paid = sum(min(i["paid"], i["val"]) for i in due)
    open_inv = [i for i in invoices if i["val"] - i["paid"] > i["val"] * 0.015]
    aging = []
    for i in open_inv:
        age = (end - i["idt"]).days
        aging.append({"inum": i["inum"], "buyer": i["buyer"], "ctin": i["ctin"], "invoice_date": i["idt"].date().isoformat(),
                      "value_inr": round(i["val"], 2), "outstanding_inr": round(i["val"] - i["paid"], 2), "age_days": age,
                      "bucket": "0-45" if age <= 45 else ("46-90" if age <= 90 else ">90")})
    gt45 = sum(a["outstanding_inr"] for a in aging if a["age_days"] > 45)

    out3b = sum(float(r["sup_details"]["osup_det"]["txval"]) + float(r["sup_details"]["osup_det"]["camt"]) + float(r["sup_details"]["osup_det"]["samt"]) + float(r["sup_details"]["osup_det"]["iamt"]) for r in gstr3b)
    itc3b = sum(sum(float(x[k]) for k in ("iamt", "camt", "samt")) for r in gstr3b for x in r["itc_elg"]["itc_avl"])
    itc2b = sum(float(i["igst"]) + float(i["cgst"]) + float(i["sgst"]) for per in gstr2b for b in per["b2b"] for i in b["inv"] if i.get("itcavl", "Y") == "Y")
    op_credits = float(credits["amount"].sum())
    circ_credits = float(bank[(bank["category"] == "CIRCULAR_SELF_TRANSFER") & (bank["type"] == "CREDIT")]["amount"].sum())

    # Filing discipline: 100 minus 2 points per late day per return, averaged, floored at 0
    lates = []
    for r in gstr1:
        lates.append(max(0, (date.fromisoformat(r["filing_date"]) - _due(r["fp"], FILING_DUE["GSTR1"])).days))
    for r in gstr3b:
        lates.append(max(0, (date.fromisoformat(r["filing_date"]) - _due(r["ret_period"], FILING_DUE["GSTR3B"])).days))
    filing_score = max(0.0, 100 - 2 * (sum(lates) / max(1, len(lates))) * 2)

    monthly = []
    for r in gstr3b:
        fp = r["ret_period"]
        m, y = int(fp[:2]), int(fp[2:])
        o = r["sup_details"]["osup_det"]
        sel = bank[(bank["ts"].dt.month == m) & (bank["ts"].dt.year == y) & (bank["type"] == "CREDIT")]
        itc3 = sum(sum(float(x[k]) for k in ("iamt", "camt", "samt")) for x in r["itc_elg"]["itc_avl"])
        itc2 = sum(float(i["igst"]) + float(i["cgst"]) + float(i["sgst"]) for per in gstr2b if per["rtnprd"] == fp for b in per["b2b"] for i in b["inv"])
        monthly.append({"period": f"{y}-{m:02d}", "gstr3b_outward_inr": round(float(o["txval"]) + float(o["camt"]) + float(o["samt"]) + float(o["iamt"]), 2),
                        "bank_operating_credits_inr": round(float(sel[sel["category"] == "OPERATING_REVENUE"]["amount"].sum()), 2),
                        "bank_circular_credits_inr": round(float(sel[sel["category"] == "CIRCULAR_SELF_TRANSFER"]["amount"].sum()), 2),
                        "itc_3b_inr": round(itc3, 2), "itc_2b_inr": round(itc2, 2),
                        "gstr3b_filing_date": r["filing_date"]})
    return {
        "gst_bank_reconciliation_ratio": round(op_credits / out3b, 4) if out3b else None,
        "invoice_match_rate": round(due_paid / due_val, 4),
        "invoice_match_rate_all": round(paid_val / total_inv, 4),
        "itc_mismatch_pct": round(100 * (itc3b - itc2b) / itc2b, 2) if itc2b else None,
        "filing_discipline_score": round(filing_score, 1),
        "receivables_gt_45d_inr": round(gt45, 2),
        "gstr1_b2b_value_inr": round(total_inv, 2),
        "gstr3b_outward_value_inr": round(out3b, 2),
        "bank_operating_credits_inr": round(op_credits, 2),
        "bank_circular_credits_inr": round(circ_credits, 2),
        "itc_3b_inr": round(itc3b, 2), "itc_2b_inr": round(itc2b, 2),
        "open_invoices": sorted(aging, key=lambda a: -a["age_days"]),
        "monthly": monthly,
        "matched_txn_to_invoice": matched_txn,
    }
