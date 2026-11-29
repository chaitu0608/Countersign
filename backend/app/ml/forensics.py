"""Counterparty graph (NetworkX), circular-loop detection, concentration, and PyOD anomaly ensemble."""
from __future__ import annotations

import networkx as nx
import numpy as np
import pandas as pd

SELF = "SELF"


def _matched_pairs(df: pd.DataFrame, hours: int = 72) -> list[tuple[int, int]]:
    """Pairs (debit_idx, credit_idx) with amounts within 1% inside the window, either order."""
    big = df[df["amount"] >= 20000]
    out = []
    deb = big[big["type"] == "DEBIT"]
    cre = big[big["type"] == "CREDIT"]
    for i, d in deb.iterrows():
        near = cre[(abs(cre["ts"] - d["ts"]) <= pd.Timedelta(hours=hours)) & (abs(cre["amount"] - d["amount"]) <= 0.01 * d["amount"])]
        for j in near.index:
            out.append((i, j))
    return out


def counterparty_graph(df: pd.DataFrame) -> dict:
    """df: txn_id, ts, type, amount, counterparty, category, circular_prob."""
    g = nx.DiGraph()
    g.add_node(SELF, kind="self")
    kind_of = {"OPERATING_REVENUE": "buyer", "SUPPLIER_COGS": "supplier", "PROPRIETOR_PERSONAL_DRAWING": "personal",
               "CIRCULAR_SELF_TRANSFER": "circular", "INFORMAL_EMI_OBLIGATION": "lender", "STATUTORY_TAX_GST": "tax"}
    for cp, grp in df.groupby("counterparty"):
        kinds = grp["category"].value_counts()
        g.add_node(cp, kind=kind_of[kinds.index[0]], inflow=float(grp[grp["type"] == "CREDIT"]["amount"].sum()),
                   outflow=float(grp[grp["type"] == "DEBIT"]["amount"].sum()), txns=int(len(grp)))
    for _, t in df.iterrows():
        u, v = (t["counterparty"], SELF) if t["type"] == "CREDIT" else (SELF, t["counterparty"])
        e = g.get_edge_data(u, v) or {"amount": 0.0, "count": 0, "inferred": False, "circular_amount": 0.0}
        e["amount"] += float(t["amount"])
        e["count"] += 1
        if t["category"] == "CIRCULAR_SELF_TRANSFER":
            e["circular_amount"] += float(t["amount"])
        g.add_edge(u, v, **e)

    # Loop graph: matched-amount pairs within 72h whose legs the categorizer marks circular (prob >= 0.5).
    loop = nx.DiGraph()
    pair_info = {}
    for i, j in _matched_pairs(df):
        d, c = df.loc[i], df.loc[j]
        if min(d["circular_prob"], c["circular_prob"]) < 0.5:
            continue
        b, src = d["counterparty"], c["counterparty"]
        loop.add_edge(SELF, b)
        loop.add_edge(src, SELF)
        if b != src:
            loop.add_edge(b, src, inferred=True)
            if not g.has_edge(b, src):
                g.add_edge(b, src, amount=float(d["amount"]), count=1, inferred=True, circular_amount=float(d["amount"]))
        pair_info.setdefault((b, src), []).append({"debit_txn": d["txn_id"], "credit_txn": c["txn_id"], "amount": float(d["amount"]),
                                                    "hours": round(abs((c["ts"] - d["ts"]).total_seconds()) / 3600, 1)})
    cycles = []
    for cyc in nx.simple_cycles(loop, length_bound=4):
        if SELF not in cyc:
            continue
        k = cyc.index(SELF)
        cyc = cyc[k:] + cyc[:k]
        b, src = cyc[1], cyc[-1]
        legs = pair_info.get((b, src), [])
        if legs:
            cycles.append({"path": cyc + [SELF], "hops": len(cyc), "kind": "A-B-A" if len(cyc) == 2 else "A-B-C-A",
                           "occurrences": len(legs), "total_inr": round(sum(x["amount"] for x in legs), 2), "legs": legs[:10]})
    cycles.sort(key=lambda c: -c["total_inr"])
    cyc_nodes = {n for c in cycles for n in c["path"] if n != SELF}

    def conc(kind_filter: str, typ: str) -> dict:
        s = df[(df["category"] == kind_filter) & (df["type"] == typ)].groupby("counterparty")["amount"].sum().sort_values(ascending=False)
        tot = s.sum()
        if tot <= 0:
            return {"hhi": 0.0, "top1_share": 0.0, "top3_share": 0.0, "top": []}
        sh = s / tot
        return {"hhi": round(float((sh ** 2).sum() * 10000), 1), "top1_share": round(float(sh.iloc[0]), 4),
                "top3_share": round(float(sh.iloc[:3].sum()), 4),
                "top": [{"name": n, "share": round(float(v), 4), "amount_inr": round(float(s[n]), 2)} for n, v in sh.iloc[:5].items()]}

    nodes = [{"id": n, "label": n, "kind": a.get("kind", "other"), "inflow": round(a.get("inflow", 0.0), 2),
              "outflow": round(a.get("outflow", 0.0), 2), "in_cycle": n in cyc_nodes} for n, a in g.nodes(data=True)]
    edges = [{"source": u, "target": v, "amount": round(a["amount"], 2), "count": a["count"], "inferred": bool(a.get("inferred")),
              "circular": a.get("circular_amount", 0) > 0 or (u in cyc_nodes and v in cyc_nodes and bool(a.get("inferred")))}
             for u, v, a in g.edges(data=True)]
    return {"nodes": nodes, "edges": edges, "cycles": cycles[:25], "cycle_count": len(cycles),
            "buyer_concentration": conc("OPERATING_REVENUE", "CREDIT"), "supplier_concentration": conc("SUPPLIER_COGS", "DEBIT")}


def _ecdf(m: np.ndarray) -> np.ndarray:
    """Column-wise empirical CDF P(x <= v), ties share the highest probability (as pyod's column_ecdf)."""
    n = m.shape[0]
    s = np.sort(m, axis=0)
    out = np.empty_like(m, dtype=float)
    for j in range(m.shape[1]):
        out[:, j] = np.searchsorted(s[:, j], m[:, j], side="right") / n
    return out


def ecod_scores(X: np.ndarray) -> np.ndarray:
    """ECOD (Li et al. 2022), same formula as pyod.models.ecod.ECOD.decision_scores_, without pyod/numba."""
    from scipy.stats import skew
    u_l, u_r = -np.log(_ecdf(X)), -np.log(_ecdf(-X))
    sk = np.sign(np.nan_to_num(skew(X, axis=0)))
    u_skew = u_l * -1 * np.sign(sk - 1) + u_r * np.sign(sk + 1)
    return np.maximum(u_skew, np.maximum(u_l, u_r)).sum(axis=1)


def iforest_scores(X: np.ndarray, seed: int) -> np.ndarray:
    """Isolation Forest outlier scores (higher = more anomalous), as pyod's IForest wrapper of scikit-learn."""
    from sklearn.ensemble import IsolationForest
    return -IsolationForest(n_estimators=200, random_state=seed, contamination=0.05).fit(X).decision_function(X)


def anomaly_ensemble(df: pd.DataFrame, seed: int = 7) -> dict:
    """Isolation Forest + ECOD on daily cash-flow aggregates; rank-averaged scores; rule-tagged reasons."""

    d = df.copy()
    d["date"] = d["ts"].dt.normalize()
    idx = pd.date_range(d["date"].min(), d["date"].max(), freq="D")
    cr = d[d["type"] == "CREDIT"].groupby("date")["amount"]
    db = d[d["type"] == "DEBIT"].groupby("date")["amount"]
    daily = pd.DataFrame(index=idx)
    daily["credits"] = cr.sum().reindex(idx, fill_value=0)
    daily["debits"] = db.sum().reindex(idx, fill_value=0)
    daily["max_credit"] = cr.max().reindex(idx, fill_value=0)
    daily["n_txn"] = d.groupby("date").size().reindex(idx, fill_value=0)
    daily["round_share"] = d.assign(r=(d["amount"] % 100000 == 0)).groupby("date")["r"].mean().reindex(idx, fill_value=0)
    daily["nach_rtn"] = d.assign(r=d["narration"].str.contains("NACH RTN", case=False)).groupby("date")["r"].sum().reindex(idx, fill_value=0)
    daily["month_end"] = (idx.day >= 28).astype(int)
    daily["net"] = daily["credits"] - daily["debits"]
    X = np.column_stack([np.log1p(daily["credits"]), np.log1p(daily["debits"]), np.log1p(daily["max_credit"]),
                         daily["n_txn"], daily["round_share"], daily["nach_rtn"], daily["month_end"] * np.log1p(daily["max_credit"])])
    X = (X - X.mean(0)) / (X.std(0) + 1e-9)
    s1 = iforest_scores(X, seed)
    s2 = ecod_scores(X)
    rank = (pd.Series(s1).rank(pct=True).values + pd.Series(s2).rank(pct=True).values) / 2
    daily["score"] = rank
    thr = np.quantile(rank, 0.95)
    weekly = daily[["credits", "debits"]].resample("W-SUN").sum()
    flags = []
    for day, row in daily[daily["score"] >= thr].sort_values("score", ascending=False).iterrows():
        reasons = []
        nxt = daily.loc[day + pd.Timedelta(days=1): day + pd.Timedelta(days=3)]
        if row["month_end"] and row["max_credit"] > 0 and (nxt["debits"] >= 0.9 * row["max_credit"]).any():
            reasons.append("WINDOW_DRESSING")
        win = daily.loc[day - pd.Timedelta(days=30): day]
        if win["nach_rtn"].sum() >= 2:
            reasons.append("BOUNCE_CLUSTER")
        wk = day - pd.Timedelta(days=day.dayofweek) + pd.Timedelta(days=6)
        if wk in weekly.index:
            pos = weekly.index.get_loc(wk)
            if pos >= 4 and weekly["credits"].iloc[pos] < 0.5 * weekly["credits"].iloc[pos - 4:pos].mean():
                reasons.append("REVENUE_CLIFF")
        if row["round_share"] > 0.5 and row["max_credit"] >= 500000:
            reasons.append("ROUND_AMOUNT_SPIKE")
        flags.append({"date": day.date().isoformat(), "score": round(float(row["score"]), 4), "credits_inr": round(float(row["credits"]), 2),
                      "debits_inr": round(float(row["debits"]), 2), "reasons": reasons or ["STATISTICAL_OUTLIER"]})
    bounces = int(daily["nach_rtn"].sum())
    return {"flagged_days": flags, "n_days": int(len(daily)), "nach_bounces": bounces,
            "window_dressing_days": sum("WINDOW_DRESSING" in f["reasons"] for f in flags),
            "daily": [{"date": i.date().isoformat(), "credits": round(float(r["credits"]), 2), "debits": round(float(r["debits"]), 2),
                       "score": round(float(r["score"]), 4)} for i, r in daily.iterrows()],
            "weekly": [{"week": i.date().isoformat(), "credits": round(float(r["credits"]), 2), "debits": round(float(r["debits"]), 2)} for i, r in weekly.iterrows()]}
