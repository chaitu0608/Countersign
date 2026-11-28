"""Per-case underwriting pipeline: categorize -> reconcile -> graph/anomalies -> PDF forensics -> forecast -> score."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from backend.app.data_factory import CLASSES
from backend.app.ml import features, forensics, reconciler, scoring
from backend.app.ml.categorizer import Categorizer
from backend.app.services.narration import parse

ART = Path(__file__).resolve().parents[2] / "artifacts"
MODEL_VERSION_FILE = ART / "model_version.json"


@lru_cache(maxsize=1)
def models() -> dict:
    import joblib
    return {"categorizer": Categorizer.load(ART / "categorizer.joblib"), "forecaster": joblib.load(ART / "forecaster.joblib"),
            "score": joblib.load(ART / "score_model.joblib"),
            "version": json.loads(MODEL_VERSION_FILE.read_text())["model_version"] if MODEL_VERSION_FILE.exists() else "untrained"}


def categorize(bank: pd.DataFrame, gst: dict, cat: Categorizer) -> pd.DataFrame:
    df = bank.copy().reset_index(drop=True)
    beh = features.build(df, gst)
    proba = cat.predict_proba(df, beh)
    df["counterparty"] = df["narration"].map(lambda n: parse(n)[1])
    df["channel"] = df["narration"].map(lambda n: parse(n)[0])
    df["category"] = [CLASSES[i] for i in proba.argmax(1)]
    df["category_confidence"] = proba.max(1)
    df["circular_prob"] = proba[:, CLASSES.index("CIRCULAR_SELF_TRANSFER")]
    df["category_probs"] = [dict(zip(CLASSES, map(lambda v: round(float(v), 4), row))) for row in proba]
    df["_beh"] = beh.to_dict("records")
    return df


def ews_band(score: int, m: dict, recon: dict, integrity: float, graph: dict) -> tuple[str, list[str]]:
    reasons = []
    if integrity < 60:
        reasons.append("Bank statement PDF failed integrity checks")
    if m["nach_bounces"] >= 2 and m["adjusted_dscr"] < 1.25:
        reasons.append("NACH bounce cluster with thin debt cover")
    if score < 550:
        reasons.append("Credit readiness score below 550")
    if reasons:
        return "HIGH_STRESS", reasons
    watch = []
    if score < 680:
        watch.append("Credit readiness score below 680")
    if m["circular_credits"] / max(m["total_credits"], 1) > 0.10:
        watch.append("More than 10% of credits are circular")
    if (recon.get("itc_mismatch_pct") or 0) > 10:
        watch.append("GSTR-3B ITC exceeds GSTR-2B by more than 10%")
    if graph["buyer_concentration"]["top1_share"] > 0.6:
        watch.append("Single buyer above 60% of revenue")
    if m["nach_bounces"] >= 1:
        watch.append("NACH bounce in the period")
    return ("WATCHLIST", watch) if watch else ("STABLE", ["No early-warning trigger"])


class Trajectory:
    """Records each analysis agent's real start time, duration and output summary."""

    def __init__(self):
        self.steps: list[dict] = []

    def run(self, agent: str, role: str, fn, summarize):
        import time
        from datetime import UTC, datetime
        started = datetime.now(UTC).isoformat(timespec="milliseconds")
        t0 = time.perf_counter()
        out = fn()
        self.steps.append({"agent": agent, "role": role, "started_at": started,
                           "duration_ms": round((time.perf_counter() - t0) * 1000, 1), "status": "done", "output": summarize(out)})
        return out


def analyze(bank: pd.DataFrame, gstr1: list, gstr3b: list, gstr2b: list, pdf_path: Path | None, requested_inr: float = 2_000_000) -> dict:
    from backend.app.services.ingestion import pdf_forensics
    M = models()
    T = Trajectory()
    gst = features.gst_context(gstr1, gstr2b)
    df = T.run("Ledger Agent", "Categorizes every transaction (MiniLM + behavior + GST features, calibrated LightGBM)",
               lambda: categorize(bank, gst, M["categorizer"]),
               lambda d: {"transactions": int(len(d)), "categories": d["category"].value_counts().to_dict(),
                          "low_confidence": int((d["category_confidence"] < 0.8).sum())})
    end = df["ts"].max().date()
    recon = T.run("GST Agent", "Matches bank credits to GSTR-1 invoices; compares GSTR-3B with 2B; ages receivables",
                  lambda: reconciler.reconcile(df, gstr1, gstr3b, gstr2b, end),
                  lambda r: {"invoice_match_rate": r["invoice_match_rate"], "itc_mismatch_pct": r["itc_mismatch_pct"],
                             "receivables_gt_45d_inr": r["receivables_gt_45d_inr"]})
    df["gst_invoice_ref"] = df["txn_id"].map(recon.pop("matched_txn_to_invoice"))
    graph = T.run("Network Agent", "Builds the counterparty graph and finds <=72h circular loops and concentration",
                  lambda: forensics.counterparty_graph(df),
                  lambda g: {"loops": g["cycle_count"], "top1_buyer_share": g["buyer_concentration"]["top1_share"], "nodes": len(g["nodes"])})
    anomalies = T.run("Anomaly Agent", "Scores every day with an IForest + ECOD ensemble and tags window dressing, bounces, cliffs",
                      lambda: forensics.anomaly_ensemble(df),
                      lambda a: {"flagged_days": len(a["flagged_days"]), "nach_bounces": a["nach_bounces"]})
    pdf = T.run("Document Agent", "Checks the bank PDF for edits: metadata, revisions, fonts, balance arithmetic, AA mismatches",
                lambda: pdf_forensics(pdf_path, bank) if pdf_path and Path(pdf_path).exists() else {"document_integrity_score": 100, "forensic_flags": [], "pdf_rows": 0, "metadata": {}},
                lambda r: {"integrity": r["document_integrity_score"], "flags": len(r["forensic_flags"])})
    integrity = float(pdf["document_integrity_score"])
    m = scoring.cash_metrics(df)

    # Forecast next 90 days NOCF
    cutoff = pd.Timestamp(df["ts"].max())
    ff = scoring.forecast_features(df, cutoff)
    q = T.run("Forecast Agent", "Predicts 90-day net operating cash flow at P10/P50/P90 (quantile LightGBM + conformal band)",
              lambda: M["forecaster"].predict(pd.DataFrame([ff]), np.array([ff["_scale"]]))[0],
              lambda v: {"p10_inr": round(float(v[0])), "p50_inr": round(float(v[1])), "p90_inr": round(float(v[2]))})
    monthly = df[df["type"] == "CREDIT"].groupby(df["ts"].dt.to_period("M"))
    hist = []
    for per, grp in df.groupby(df["ts"].dt.to_period("M")):
        mm = scoring.cash_metrics(grp)
        hist.append({"month": str(per), "nocf": round(mm["nocf"], 2), "op_revenue": round(mm["op_revenue"], 2)})

    # Score on the last 90 days
    w = df[df["ts"] > cutoff - pd.Timedelta(days=90)]
    sf = scoring.score_features(w, recon, integrity)
    expl = T.run("Risk Agent", "Scores credit readiness 300-900 with exact SHAP point attributions and an early-warning band",
                 lambda: M["score"].explain(pd.DataFrame([sf]))[0],
                 lambda e: {"score": e["score"], "p_stress": e["p_stress"], "top_negative": e["attributions"][0]["label"]})
    band, band_reasons = ews_band(expl["score"], m, recon, integrity, graph)

    mo = max(m["months"], 0.5)
    m90 = {k: m[k] / mo * (90 / 30.4) for k in ("op_revenue", "drawings", "emi")}
    case_mc = {"p10": float(q[0]), "p50": float(q[1]), "p90": float(q[2]), "revenue_90": m90["op_revenue"], "drawings_90": m90["drawings"],
               "emi_90": m90["emi"], "abb": m["abb"], "top_buyers": [b["share"] for b in graph["buyer_concentration"]["top"]], "base_rate": 0.14}
    stress = T.run("Stress Agent", "Runs 5,000 Monte Carlo paths to find the largest loan that stays safe",
                   lambda: scoring.monte_carlo(case_mc, 0, 0, 0, requested_inr=requested_inr),
                   lambda r: {"safe_sanction_limit_inr": r["safe_sanction_limit_inr"], "cash_breach_probability": r["cash_breach_probability"]})
    metrics = {
        "true_operating_revenue_inr": round(m["op_revenue"], 2), "true_operating_revenue_monthly_inr": round(m["op_revenue"] / mo, 2),
        "gross_credits_inr": round(m["total_credits"], 2), "net_credit_turnover_inr": round(m["net_credit_turnover"], 2),
        "circular_credits_inr": round(m["circular_credits"], 2), "abb_inr": round(m["abb"], 2), "adjusted_dscr": round(m["adjusted_dscr"], 3),
        "detected_emi_monthly_inr": round(m["emi"] / mo, 2), "personal_drawings_monthly_inr": round(m["drawings"] / mo, 2),
        "nach_bounces": m["nach_bounces"], "document_integrity_score": integrity, "credit_score": expl["score"], "ews_band": band,
        "ews_reasons": band_reasons, "p_stress_12m": expl["p_stress"], "months_observed": round(m["months"], 2),
        "period_start": df["ts"].min().date().isoformat(), "period_end": end.isoformat(),
        "category_totals_inr": {c: round(float(df[df["category"] == c]["amount"].sum()), 2) for c in CLASSES},
        "category_counts": {c: int((df["category"] == c).sum()) for c in CLASSES},
    }
    forecast = {"horizon_days": 90, "p10_inr": round(float(q[0]), 2), "p50_inr": round(float(q[1]), 2), "p90_inr": round(float(q[2]), 2),
                "history": hist, "features": {k: round(float(v), 4) for k, v in ff.items() if not k.startswith("_")}}
    _ = monthly
    return {"transactions": df, "metrics": metrics, "forecast": forecast, "shap": expl, "score_features": sf, "graph": graph,
            "anomalies": anomalies, "reconciliation": recon, "pdf": pdf, "stress_baseline": stress, "mc_case": case_mc, "model_version": M["version"],
            "trajectory": T.steps}
