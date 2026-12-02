"""Quantile cash-flow forecaster, Credit Readiness Score with exact SHAP point attribution, and Monte Carlo stress test."""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

COLLATERAL_FREE_LIMIT_INR = 2_000_000  # RBI MSME (Amendment) Directions 2026, loans sanctioned/renewed from 1 Apr 2026 (RESEARCH_BRIEF 1.1)
PDO_FACTOR = 40 / math.log(2)  # 40 points to double the odds of no-stress
SCORE_BASE = 600.0
QUANTILES = (0.10, 0.50, 0.90)

SCORE_FEATURES = ["log_monthly_op_revenue", "revenue_cv", "cogs_ratio", "drawings_ratio", "circular_share", "emi_ratio",
                  "bounces_per_month", "top1_buyer_share", "adjusted_dscr", "abb_to_monthly_rev", "gst_recon_ratio",
                  "itc_mismatch_pct", "filing_score", "recv_gt45_to_monthly_rev", "doc_integrity"]
FEATURE_LABELS = {
    "log_monthly_op_revenue": "Monthly operating revenue", "revenue_cv": "Revenue volatility", "cogs_ratio": "COGS to revenue",
    "drawings_ratio": "Personal drawings to revenue", "circular_share": "Circular credits share", "emi_ratio": "EMI burden",
    "bounces_per_month": "NACH bounces per month", "top1_buyer_share": "Top buyer concentration", "adjusted_dscr": "Adjusted DSCR",
    "abb_to_monthly_rev": "Average bank balance cover", "gst_recon_ratio": "GST-to-bank reconciliation", "itc_mismatch_pct": "ITC 3B vs 2B variance",
    "filing_score": "GST filing discipline", "recv_gt45_to_monthly_rev": "Receivables > 45 days", "doc_integrity": "Document integrity"}
# Direction each feature may push P(stress): +1 raises risk, -1 lowers it, 0 free.
# Enforced as LightGBM monotone constraints so the score can never reward a risk signal.
SCORE_MONOTONE = {"log_monthly_op_revenue": -1, "revenue_cv": 1, "cogs_ratio": 1, "drawings_ratio": 1, "circular_share": 1,
                  "emi_ratio": 1, "bounces_per_month": 1, "top1_buyer_share": 1, "adjusted_dscr": -1, "abb_to_monthly_rev": -1,
                  "gst_recon_ratio": -1, "itc_mismatch_pct": 1, "filing_score": -1, "recv_gt45_to_monthly_rev": 1, "doc_integrity": -1}
FORECAST_FEATURES = ["op_rev_30", "op_rev_60", "cogs_60", "tax_60", "drawings_60", "emi_60", "circular_60", "nocf_30", "nocf_60",
                     "trend", "active_buyers", "top1_share"]


def _sum(df: pd.DataFrame, cat: str, typ: str) -> float:
    return float(df[(df["category"] == cat) & (df["type"] == typ)]["amount"].sum())


def abb(df: pd.DataFrame) -> float:
    """Average of daily closing balances, forward-filled across days without transactions."""
    s = df.sort_values("ts").groupby(df["ts"].dt.normalize())["balance"].last()
    idx = pd.date_range(s.index.min(), s.index.max(), freq="D")
    return float(s.reindex(idx).ffill().mean())


def cash_metrics(df: pd.DataFrame) -> dict:
    days = max(1, (df["ts"].max() - df["ts"].min()).days + 1)
    months = days / 30.4
    op = _sum(df, "OPERATING_REVENUE", "CREDIT")
    cogs = _sum(df, "SUPPLIER_COGS", "DEBIT") - _sum(df, "SUPPLIER_COGS", "CREDIT")
    tax = _sum(df, "STATUTORY_TAX_GST", "DEBIT")
    draw = _sum(df, "PROPRIETOR_PERSONAL_DRAWING", "DEBIT")
    emi = _sum(df, "INFORMAL_EMI_OBLIGATION", "DEBIT") - _sum(df, "INFORMAL_EMI_OBLIGATION", "CREDIT")
    circ_cr = _sum(df, "CIRCULAR_SELF_TRANSFER", "CREDIT")
    total_cr = float(df[df["type"] == "CREDIT"]["amount"].sum())
    nach_rtn = int(df["narration"].str.contains("NACH RTN [^C]", case=False, regex=True).sum())
    rtn_cr = float(df[df["narration"].str.contains("NACH RTN [^C]", case=False, regex=True) & (df["type"] == "CREDIT")]["amount"].sum())
    nocf = op - cogs - tax
    dscr = (nocf - draw) / emi if emi > 0 else 10.0
    return {"months": months, "op_revenue": op, "cogs": cogs, "tax": tax, "drawings": draw, "emi": emi, "circular_credits": circ_cr,
            "total_credits": total_cr, "nach_bounces": nach_rtn, "net_credit_turnover": total_cr - circ_cr - rtn_cr,
            "nocf": nocf, "adjusted_dscr": float(np.clip(dscr, -5, 10)), "abb": abb(df)}


def score_features(df: pd.DataFrame, recon: dict, doc_integrity: float) -> dict:
    m = cash_metrics(df)
    mo = max(m["months"], 0.5)
    rev_m = max(m["op_revenue"] / mo, 1.0)
    op = df[(df["category"] == "OPERATING_REVENUE") & (df["type"] == "CREDIT")]
    fort = op.groupby(op["ts"].dt.to_period("M"))["amount"].sum()
    buyers = op.groupby("counterparty")["amount"].sum()
    return {
        "log_monthly_op_revenue": math.log1p(rev_m),
        "revenue_cv": float(fort.std(ddof=0) / fort.mean()) if len(fort) > 1 and fort.mean() > 0 else 0.0,
        "cogs_ratio": m["cogs"] / max(m["op_revenue"], 1),
        "drawings_ratio": m["drawings"] / max(m["op_revenue"], 1),
        "circular_share": m["circular_credits"] / max(m["total_credits"], 1),
        "emi_ratio": m["emi"] / max(m["op_revenue"], 1),
        "bounces_per_month": m["nach_bounces"] / mo,
        "top1_buyer_share": float(buyers.max() / buyers.sum()) if len(buyers) else 0.0,
        "adjusted_dscr": m["adjusted_dscr"],
        "abb_to_monthly_rev": m["abb"] / rev_m,
        "gst_recon_ratio": float(recon.get("gst_bank_reconciliation_ratio") or 0.0),
        "itc_mismatch_pct": float(recon.get("itc_mismatch_pct") or 0.0),
        "filing_score": float(recon.get("filing_discipline_score") or 0.0),
        "recv_gt45_to_monthly_rev": float(recon.get("receivables_gt_45d_inr") or 0.0) / rev_m,
        "doc_integrity": float(doc_integrity),
    }


def forecast_features(df: pd.DataFrame, cutoff: pd.Timestamp) -> dict:
    w60 = df[(df["ts"] > cutoff - pd.Timedelta(days=60)) & (df["ts"] <= cutoff)]
    w30 = df[(df["ts"] > cutoff - pd.Timedelta(days=30)) & (df["ts"] <= cutoff)]
    op30, op60 = _sum(w30, "OPERATING_REVENUE", "CREDIT"), _sum(w60, "OPERATING_REVENUE", "CREDIT")
    cogs60, tax60 = _sum(w60, "SUPPLIER_COGS", "DEBIT"), _sum(w60, "STATUTORY_TAX_GST", "DEBIT")
    cogs30, tax30 = _sum(w30, "SUPPLIER_COGS", "DEBIT"), _sum(w30, "STATUTORY_TAX_GST", "DEBIT")
    op = w60[(w60["category"] == "OPERATING_REVENUE") & (w60["type"] == "CREDIT")]
    b = op.groupby("counterparty")["amount"].sum()
    gross60 = float(w60[w60["type"] == "CREDIT"]["amount"].sum())
    scale = max(op60, 0.25 * gross60, 50000.0)  # floor so low-revenue windows cannot explode the ratio target
    return {"op_rev_30": op30 / scale, "op_rev_60": math.log1p(op60), "cogs_60": cogs60 / scale, "tax_60": tax60 / scale,
            "drawings_60": _sum(w60, "PROPRIETOR_PERSONAL_DRAWING", "DEBIT") / scale, "emi_60": _sum(w60, "INFORMAL_EMI_OBLIGATION", "DEBIT") / scale,
            "circular_60": _sum(w60, "CIRCULAR_SELF_TRANSFER", "CREDIT") / scale, "nocf_30": (op30 - cogs30 - tax30) / scale,
            "nocf_60": (op60 - cogs60 - tax60) / scale, "trend": (op30 - (op60 - op30)) / scale, "active_buyers": float(len(b)),
            "top1_share": float(b.max() / b.sum()) if len(b) else 0.0, "_scale": scale}


def nocf_target(df_true: pd.DataFrame, cutoff: pd.Timestamp, horizon: int = 90) -> float:
    w = df_true[(df_true["ts"] > cutoff) & (df_true["ts"] <= cutoff + pd.Timedelta(days=horizon))]
    return _sum(w, "OPERATING_REVENUE", "CREDIT") - _sum(w, "SUPPLIER_COGS", "DEBIT") - _sum(w, "STATUTORY_TAX_GST", "DEBIT")


class Forecaster:
    """LightGBM quantile regressors on revenue-scaled targets, with split-conformal widening of the
    P10-P90 band (CQR, Romano et al. 2019) calibrated on held-out validation entities."""

    def __init__(self):
        self.models = {}
        self.conformal_adj = 0.0

    def calibrate(self, X: pd.DataFrame, y_ratio: np.ndarray, coverage: float = 0.80):
        q = np.sort(np.column_stack([self.models[a].predict(X[FORECAST_FEATURES]) for a in QUANTILES]), axis=1)
        e = np.maximum(q[:, 0] - y_ratio, y_ratio - q[:, 2])
        n = len(e)
        self.conformal_adj = float(np.quantile(e, min(1.0, np.ceil((n + 1) * coverage) / n)))
        return self

    def fit(self, X: pd.DataFrame, y: np.ndarray, seed: int = 7):
        from lightgbm import LGBMRegressor
        for q in QUANTILES:
            self.models[q] = LGBMRegressor(objective="quantile", alpha=q, n_estimators=300, learning_rate=0.04, num_leaves=15,
                                           min_child_samples=15, subsample=0.9, subsample_freq=1, random_state=seed, verbose=-1).fit(X[FORECAST_FEATURES], y)
        return self

    def predict(self, X: pd.DataFrame, scale: np.ndarray) -> np.ndarray:
        p = np.sort(np.column_stack([self.models[q].predict(X[FORECAST_FEATURES]) for q in QUANTILES]), axis=1)
        p[:, 0] -= self.conformal_adj
        p[:, 2] += self.conformal_adj
        return p * scale[:, None]


class ScoreModel:
    def __init__(self):
        self.model = None
        self.explainer = None

    def __getstate__(self):  # never pickle an explainer: it would make loading the model import shap
        d = dict(self.__dict__)
        d["explainer"] = None
        return d

    def fit(self, X: pd.DataFrame, y: np.ndarray, seed: int = 7):
        from lightgbm import LGBMClassifier
        self.model = LGBMClassifier(n_estimators=250, learning_rate=0.04, num_leaves=7, max_depth=3, min_child_samples=12,
                                    subsample=0.9, subsample_freq=1, colsample_bytree=0.9, random_state=seed, verbose=-1,
                                    monotone_constraints=[SCORE_MONOTONE[f] for f in SCORE_FEATURES],
                                    monotone_constraints_method="advanced").fit(X[SCORE_FEATURES], y)
        return self

    def p_stress(self, X: pd.DataFrame) -> np.ndarray:
        return self.model.predict_proba(X[SCORE_FEATURES])[:, 1]

    def explain(self, X: pd.DataFrame) -> list[dict]:
        """Score = SCORE_BASE + F * log-odds(no stress); SHAP points add up exactly to the unclipped score."""
        # LightGBM's own exact TreeSHAP (pred_contrib): identical to shap.TreeExplainer for this model, without
        # loading the shap package (saves memory on small hosts). Last column is the expected value (log-odds).
        contrib = np.asarray(self.model.predict(X[SCORE_FEATURES], pred_contrib=True))
        sv = contrib[:, :-1]
        ev = float(contrib[0, -1])
        raw = self.model.predict(X[SCORE_FEATURES], raw_score=True)
        out = []
        for i in range(len(X)):
            base_points = SCORE_BASE - PDO_FACTOR * ev
            points = -PDO_FACTOR * sv[i]
            unclipped = SCORE_BASE - PDO_FACTOR * float(raw[i])
            attributions = sorted(({"feature": f, "label": FEATURE_LABELS[f], "value": round(float(X.iloc[i][f]), 4), "points": round(float(p), 4)}
                                   for f, p in zip(SCORE_FEATURES, points)), key=lambda a: a["points"])
            out.append({"score": int(round(float(np.clip(unclipped, 300, 900)))), "score_unclipped": round(unclipped, 4),
                        "base_points": round(base_points, 4), "attributions": attributions,
                        "additivity_error": abs(base_points + float(points.sum()) - unclipped),
                        "p_stress": round(float(1 / (1 + math.exp(-float(raw[i])))), 4)})
        return out


def emi_for(principal: float, annual_rate: float, months: int = 36) -> float:
    r = annual_rate / 12
    return principal * r / (1 - (1 + r) ** -months)


def _inv_cdf(u: np.ndarray, p10: float, p50: float, p90: float) -> np.ndarray:
    """Piecewise-linear quantile function through P10/P50/P90 with linear tails (clamped at P10-1.6*(P50-P10) / P90+1.6*(P90-P50))."""
    lo, hi = p10 - 1.6 * max(p50 - p10, 1.0), p90 + 1.6 * max(p90 - p50, 1.0)
    return np.interp(u, [0.0, 0.10, 0.50, 0.90, 1.0], [lo, p10, p50, p90, hi])


def monte_carlo(case: dict, buyer_churn_pct: float, receivable_delay_days: float, rate_shock_bps: float,
                n: int = 5000, seed: int = 11, requested_inr: float | None = None) -> dict:
    """case keys: p10, p50, p90 (90-day NOCF), drawings_90, emi_90, abb, top_buyers (list of shares), base_rate."""
    rng = np.random.default_rng(seed)
    nocf = _inv_cdf(rng.random(n), case["p10"], case["p50"], case["p90"])
    revenue_90 = max(case["revenue_90"], 1.0)
    lost = np.zeros(n)
    for share in case["top_buyers"][:3]:
        lost += (rng.random(n) < buyer_churn_pct / 100) * share * revenue_90
    delayed = revenue_90 * min(1.0, receivable_delay_days / 90) * 0.6
    stressed_nocf = nocf - lost - delayed
    rate = case["base_rate"] + rate_shock_bps / 10000
    existing_ds = case["emi_90"] * (1 + 0.5 * rate_shock_bps / 10000 * 12)  # half of existing debt assumed floating
    free_cash = stressed_nocf - case["drawings_90"]

    def dscr_for(loan: float) -> np.ndarray:
        ds = existing_ds + 3 * emi_for(loan, rate)
        return free_cash / max(ds, 1.0)

    proposed = requested_inr if requested_inr is not None else COLLATERAL_FREE_LIMIT_INR
    dscr = dscr_for(proposed)
    breach = case["abb"] + free_cash - existing_ds - 3 * emi_for(proposed, rate) < 0
    safe = 0.0
    for loan in np.arange(50000, 10_000_001, 50000):
        if np.mean(dscr_for(loan) >= 1.25) >= 0.80:
            safe = float(loan)
        else:
            break
    hist, edges = np.histogram(np.clip(dscr, -2, 6), bins=32)
    return {"n_paths": n, "inputs": {"buyer_churn_pct": buyer_churn_pct, "receivable_delay_days": receivable_delay_days, "rate_shock_bps": rate_shock_bps,
                                     "proposed_loan_inr": proposed, "stressed_rate": round(rate, 4)},
            "stressed_dscr_p10": round(float(np.quantile(dscr, 0.10)), 3), "stressed_dscr_p50": round(float(np.quantile(dscr, 0.50)), 3),
            "stressed_dscr_p90": round(float(np.quantile(dscr, 0.90)), 3),
            "prob_dscr_below_1": round(float(np.mean(dscr < 1.0)), 4), "cash_breach_probability": round(float(np.mean(breach)), 4),
            "safe_sanction_limit_inr": safe, "collateral_free_tier": bool(0 < safe <= COLLATERAL_FREE_LIMIT_INR),
            "collateral_free_limit_inr": COLLATERAL_FREE_LIMIT_INR,
            "stressed_nocf_p50_inr": round(float(np.median(stressed_nocf)), 2),
            "dscr_histogram": [{"x": round(float((edges[i] + edges[i + 1]) / 2), 3), "count": int(h)} for i, h in enumerate(hist)]}
