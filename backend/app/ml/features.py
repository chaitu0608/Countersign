"""Behavioral transaction features, computed per MSME from the statement alone (never from labels)."""
from __future__ import annotations

import numpy as np
import pandas as pd

from backend.app.services.narration import parse

CHANNELS = ["UPI", "NEFT", "RTGS", "IMPS", "NACH", "GST", "ATM", "CARD", "OTHER"]
BEHAVIORAL = (
    ["is_credit", "log_amount", "round_1k", "round_10k", "round_1l", "dom", "month_end", "month_start", "rel_amount"]
    + [f"ch_{c}" for c in CHANNELS]
    + ["cp_count", "cp_months", "cp_credit_share", "cp_both_dirs", "cp_amount_cv", "cp_dom_std",
       "rev72_any", "rev72_hours", "rev72_same_cp", "rev72_count", "nach_rtn",
       # GST triangulation features (from the bundle's own GSTR-1 / GSTR-2B, never from labels)
       "cp_gst_supplier", "cp_gst_buyer", "amt_match_2b", "amt_match_g1", "rev72_partner_gst_supplier", "cp_net_flow_ratio"]
)


def gst_context(gstr1: list[dict], gstr2b: list[dict]) -> dict:
    """Counterparty names and invoice amounts. gstr2b is the ingestion.parse_gstr2b output.
    GSTR-1 buyer names come from x_trdnm (Countersign enrichment field, UNVERIFIED in RESEARCH_BRIEF 2.2)."""
    from datetime import datetime as _dt
    buyers, inv1 = set(), []
    for per in gstr1:
        for b in per.get("b2b", []):
            buyers.add(str(b.get("x_trdnm", "")).upper())
            for i in b["inv"]:
                inv1.append((float(i["val"]), _dt.strptime(i["idt"], "%d-%m-%Y")))
    suppliers, inv2 = set(), []
    for per in gstr2b:
        for b in per["b2b"]:
            suppliers.add(str(b.get("trdnm", "")).upper())
            for i in b["inv"]:
                inv2.append((float(i["val"]), _dt.strptime(i["dt"], "%d-%m-%Y")))
    return {"buyers": sorted(buyers - {""}), "suppliers": sorted(suppliers - {""}), "inv1": inv1, "inv2b": inv2}


def load_gst_context(bundle_dir) -> dict:
    from backend.app.services.ingestion import parse_gstr1, parse_gstr2b
    return gst_context(parse_gstr1((bundle_dir / "gstr1.json").read_text()), parse_gstr2b((bundle_dir / "gstr2b.json").read_text()))


def _name_match(names: list[str], pool: list[str]) -> dict:
    from rapidfuzz import fuzz, process
    out = {}
    for n in set(names):
        if not pool or n in ("UNKNOWN", "CASH", "GSTN", "TDS"):
            out[n] = 0
            continue
        best = process.extractOne(n, pool, scorer=fuzz.token_set_ratio)
        out[n] = int(best is not None and best[1] >= 90)
    return out


def _amount_match(amts: np.ndarray, ts: pd.Series, invs: list, back_days: int) -> np.ndarray:
    """1 if an invoice with value within 1.5% exists dated within back_days before the transaction."""
    if not invs:
        return np.zeros(len(amts))
    vals = np.array([v for v, _ in invs])
    dates = np.array([d for _, d in invs], dtype="datetime64[s]")
    order = np.argsort(vals)
    vals, dates = vals[order], dates[order]
    t = ts.values.astype("datetime64[s]")
    out = np.zeros(len(amts))
    for k, (a, tk) in enumerate(zip(amts, t)):
        lo, hi = np.searchsorted(vals, a / 1.015), np.searchsorted(vals, a * 1.015, "right")
        for j in range(lo, hi):
            delta = (tk - dates[j]) / np.timedelta64(1, "D")
            if -3 <= delta <= back_days:
                out[k] = 1
                break
    return out


def build(df: pd.DataFrame, gst: dict | None = None) -> pd.DataFrame:
    """df columns: ts, type, amount, narration. gst: output of load_gst_context. Returns feature frame."""
    d = df.copy()
    parsed = d["narration"].map(parse)
    d["channel"] = parsed.map(lambda x: x[0])
    d["counterparty"] = parsed.map(lambda x: x[1])
    f = pd.DataFrame(index=d.index)
    f["is_credit"] = (d["type"] == "CREDIT").astype(int)
    f["log_amount"] = np.log1p(d["amount"])
    f["round_1k"] = (d["amount"] % 1000 == 0).astype(int)
    f["round_10k"] = (d["amount"] % 10000 == 0).astype(int)
    f["round_1l"] = (d["amount"] % 100000 == 0).astype(int)
    f["dom"] = d["ts"].dt.day
    f["month_end"] = (d["ts"].dt.day >= 26).astype(int)
    f["month_start"] = (d["ts"].dt.day <= 5).astype(int)
    f["rel_amount"] = np.log1p(d["amount"]) - np.log1p(d["amount"].median())
    for c in CHANNELS:
        f[f"ch_{c}"] = (d["channel"] == c).astype(int)
    g = d.groupby("counterparty")
    f["cp_count"] = g["amount"].transform("count")
    f["cp_months"] = g["ts"].transform(lambda s: s.dt.to_period("M").nunique())
    f["cp_credit_share"] = g["type"].transform(lambda s: (s == "CREDIT").mean())
    f["cp_both_dirs"] = ((f["cp_credit_share"] > 0) & (f["cp_credit_share"] < 1)).astype(int)
    f["cp_amount_cv"] = g["amount"].transform(lambda s: s.std(ddof=0) / s.mean() if len(s) > 1 else 1.0)
    f["cp_dom_std"] = g["ts"].transform(lambda s: s.dt.day.std(ddof=0) if len(s) > 1 else 15.0)
    # 72h matched-amount reverse flow (opposite direction, amount within 1%)
    ts = d["ts"].values.astype("datetime64[s]").astype(np.int64)
    amt = d["amount"].values
    cr = (d["type"] == "CREDIT").values
    cp = d["counterparty"].values
    order = np.argsort(ts)
    any_, hrs, same, cnt = np.zeros(len(d)), np.full(len(d), 999.0), np.zeros(len(d)), np.zeros(len(d))
    win = 72 * 3600
    sorted_ts = ts[order]
    for i in order:
        lo = np.searchsorted(sorted_ts, ts[i] - win, "left")
        hi = np.searchsorted(sorted_ts, ts[i] + win, "right")
        for j in order[lo:hi]:
            if j == i or cr[j] == cr[i] or amt[i] < 20000:
                continue
            if abs(amt[j] - amt[i]) <= 0.01 * max(amt[i], amt[j]):
                any_[i] = 1
                cnt[i] += 1
                hrs[i] = min(hrs[i], abs(ts[j] - ts[i]) / 3600)
                if cp[j] == cp[i]:
                    same[i] = 1
    f["rev72_any"], f["rev72_hours"], f["rev72_same_cp"], f["rev72_count"] = any_, hrs, same, cnt
    f["nach_rtn"] = d["narration"].str.upper().str.contains("NACH RTN").astype(int)
    gst = gst or {"buyers": [], "suppliers": [], "inv1": [], "inv2b": []}
    sup = _name_match(list(d["counterparty"]), gst["suppliers"])
    buy = _name_match(list(d["counterparty"]), gst["buyers"])
    f["cp_gst_supplier"] = d["counterparty"].map(sup).values
    f["cp_gst_buyer"] = d["counterparty"].map(buy).values
    is_cr = d["type"] == "CREDIT"
    f["amt_match_2b"] = np.where(~is_cr, _amount_match(d["amount"].values, d["ts"], gst["inv2b"], 60), 0)
    f["amt_match_g1"] = np.where(is_cr, _amount_match(d["amount"].values, d["ts"], gst["inv1"], 120), 0)
    # For a matched reverse-flow leg: is the opposite leg's counterparty a registered GST supplier?
    partner_sup = np.zeros(len(d))
    cps = d["counterparty"].values
    supv = f["cp_gst_supplier"].values
    for i in order:
        if any_[i] == 0:
            continue
        lo = np.searchsorted(sorted_ts, ts[i] - win, "left")
        hi = np.searchsorted(sorted_ts, ts[i] + win, "right")
        for j in order[lo:hi]:
            if j != i and cr[j] != cr[i] and abs(amt[j] - amt[i]) <= 0.01 * max(amt[i], amt[j]):
                partner_sup[i] = max(partner_sup[i], supv[j] if not cr[j] else supv[i])
    f["rev72_partner_gst_supplier"] = partner_sup
    signed = np.where(cr, amt, -amt)
    net = pd.Series(signed).groupby(cps).transform("sum").values
    gross = pd.Series(amt).groupby(cps).transform("sum").values
    f["cp_net_flow_ratio"] = np.abs(net) / np.maximum(gross, 1)
    return f[BEHAVIORAL]


def load_bundle_frame(bundle_dir) -> pd.DataFrame:
    import json
    acct = json.loads((bundle_dir / "aa_fip_deposit.json").read_text())["Account"]
    rows = acct["Transactions"]["Transaction"]
    df = pd.DataFrame({
        "txn_id": [t["txnId"] for t in rows],
        "ts": pd.to_datetime([t["transactionTimestamp"][:19] for t in rows]),
        "type": [t["type"] for t in rows],
        "mode": [t["mode"] for t in rows],
        "amount": [float(t["amount"]) for t in rows],
        "balance": [float(t["currentBalance"]) for t in rows],
        "narration": [t["narration"] for t in rows],
        "reference": [t["reference"] for t in rows],
    })
    return df
