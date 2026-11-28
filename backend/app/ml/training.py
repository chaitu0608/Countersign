"""Downstream training: quantile forecaster and credit readiness score model, evaluated on held-out entities."""
from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from backend.app.ml import features, reconciler, scoring
from backend.app.ml.categorizer import Categorizer
from backend.app.ml.pipeline import categorize
from backend.app.services.ingestion import load_bundle, pdf_forensics

ROOT = Path(__file__).resolve().parents[3]
CORPUS = ROOT / "backend" / "corpus"
ART = ROOT / "backend" / "artifacts"


def _entity(key: str, cat: Categorizer) -> dict:
    d = (ROOT / "backend" / "corpus_score_extra" / key) if key.startswith("score_extra_") else CORPUS / key
    b = load_bundle(d)
    gst = features.gst_context(b["gstr1"], b["gstr2b"])
    df = categorize(b["bank"], gst, cat)
    lab = pd.read_csv(d / "labels.csv").set_index("txn_id")["label"]
    truth = df.copy()
    truth["category"] = truth["txn_id"].map(lab)
    recon = reconciler.reconcile(df, b["gstr1"], b["gstr3b"], b["gstr2b"], df["ts"].max().date())
    integ = pdf_forensics(b["pdf_path"], b["bank"])["document_integrity_score"]
    meta = json.loads((d / "bundle_meta.json").read_text())
    return {"key": key, "df": df, "truth": truth, "recon": recon, "integrity": integ, "stress": meta["truth"]["stress_label"],
            "tampered": meta["truth"]["tampered_pdf"]}


def _windows(e: dict) -> tuple[list[dict], list[dict]]:
    df, truth = e["df"], e["truth"]
    start, end = df["ts"].min(), df["ts"].max()
    score_rows, fc_rows = [], []
    for off in range(0, 100, 15):
        lo = start + pd.Timedelta(days=off)
        hi = lo + pd.Timedelta(days=90)
        if hi > end + pd.Timedelta(days=1):
            break
        w = df[(df["ts"] >= lo) & (df["ts"] < hi)]
        row = scoring.score_features(w, e["recon"], e["integrity"])
        row.update({"entity": e["key"], "y": e["stress"], "window_end": str(hi.date())})
        score_rows.append(row)
    for off in range(60, 95, 2):
        cutoff = start + pd.Timedelta(days=off)
        if cutoff + pd.Timedelta(days=90) > end:
            break
        ff = scoring.forecast_features(df, cutoff)
        y_inr = scoring.nocf_target(truth, cutoff)
        ff.update({"entity": e["key"], "y": float(np.clip(y_inr / ff["_scale"], -5, 5)), "y_inr": y_inr})
        fc_rows.append(ff)
    return score_rows, fc_rows


def train_downstream(split: dict) -> dict:
    from sklearn.metrics import brier_score_loss, roc_auc_score
    t0 = time.time()
    cat = Categorizer.load(ART / "categorizer.joblib")
    parts = ("train", "val", "test", "score_extra")
    ents = {k: _entity(k, cat) for part in parts for k in split.get(part, [])}
    S, F = {}, {}
    for part in parts:
        s_rows, f_rows = [], []
        for k in split.get(part, []):
            a, b = _windows(ents[k])
            s_rows += a
            f_rows += b
        S[part], F[part] = pd.DataFrame(s_rows), pd.DataFrame(f_rows)

    # ----- score model (train+val windows; test entities held out)
    trn = pd.concat([S["train"], S["val"], S["score_extra"]])
    sm = scoring.ScoreModel().fit(trn, trn["y"].values)
    te = S["test"]
    p = sm.p_stress(te)
    last = te.groupby("entity").tail(1)
    pl = sm.p_stress(last)
    # Primary estimate: 5-fold entity-grouped CV over all non-test entities (the 20-entity test set is too small alone)
    from sklearn.model_selection import GroupKFold
    D = trn.reset_index(drop=True)
    cvp = np.zeros(len(D))
    for a, b in GroupKFold(5).split(D, D["y"], D["entity"]):
        cvp[b] = scoring.ScoreModel().fit(D.loc[a], D.loc[a, "y"].values).p_stress(D.loc[b])
    E = pd.DataFrame({"e": D["entity"], "y": D["y"], "p": cvp}).groupby("e").mean()
    rng = np.random.default_rng(3)
    boots = []
    yl, pl_ = last["y"].values, pl
    for _ in range(2000):
        i = rng.integers(0, len(yl), len(yl))
        if len(set(yl[i])) > 1:
            boots.append(roc_auc_score(yl[i], pl_[i]))
    expl = sm.explain(te)
    add_err = max(x["additivity_error"] for x in expl)
    score_bench = {
        "model": "LightGBM binary (depth 3, monotone constraints on all 15 features) on cash-flow, GST and forensic features; score = 600 + 57.7 * log-odds(no stress)",
        "target": "synthetic 12-month stress label: Bernoulli(sigmoid(2.0 * latent_risk - 8.0)) from generator parameters (not real repayment data)",
        "train_entities": int(trn["entity"].nunique()), "score_extra_entities": len(split.get("score_extra", [])), "train_windows": int(len(trn)), "test_windows": int(len(te)), "test_entities": int(te["entity"].nunique()),
        "test_window_roc_auc": round(float(roc_auc_score(te["y"], p)), 4) if te["y"].nunique() > 1 else None,
        "test_window_brier": round(float(brier_score_loss(te["y"], p)), 4),
        "test_entity_roc_auc": round(float(roc_auc_score(last["y"], pl)), 4) if last["y"].nunique() > 1 else None,
        "test_entity_brier": round(float(brier_score_loss(last["y"], pl)), 4),
        "test_stress_rate": round(float(last["y"].mean()), 4),
        "test_entity_roc_auc_95ci": [round(float(np.quantile(boots, 0.025)), 3), round(float(np.quantile(boots, 0.975)), 3)] if boots else None,
        "groupcv_entities": int(E.shape[0]), "groupcv_entity_roc_auc": round(float(roc_auc_score(E["y"], E["p"])), 4),
        "groupcv_entity_brier": round(float(brier_score_loss(E["y"], E["p"])), 4),
        "groupcv_base_rate_brier": round(float(brier_score_loss(E["y"], np.full(len(E), E["y"].mean()))), 4),
        "shap_max_additivity_error": float(add_err),
    }

    # ----- forecaster
    ftr = F["train"]
    fc = scoring.Forecaster().fit(ftr, ftr["y"].values).calibrate(F["val"], F["val"]["y"].values, coverage=0.80)
    fte = F["test"]
    q = fc.predict(fte, fte["_scale"].values)
    y = fte["y_inr"].values

    def pinball(yv, qv, a):
        d = yv - qv
        return float(np.mean(np.maximum(a * d, (a - 1) * d)))
    naive = fte["nocf_60"].values * fte["_scale"].values * 1.5
    fc_bench = {
        "model": "LightGBM quantile regression (alpha 0.1/0.5/0.9) on revenue-scaled 90-day NOCF",
        "train_samples": int(len(ftr)), "calibration_samples": int(len(F["val"])), "test_samples": int(len(fte)),
        "conformal_adjustment_ratio": round(fc.conformal_adj, 4), "target_coverage": 0.80,
        "p10_p90_coverage": round(float(np.mean((y >= q[:, 0]) & (y <= q[:, 2]))), 4),
        "pinball_p10": round(pinball(y, q[:, 0], 0.1), 2), "pinball_p50": round(pinball(y, q[:, 1], 0.5), 2), "pinball_p90": round(pinball(y, q[:, 2], 0.9), 2),
        "mae_p50_inr": round(float(np.mean(np.abs(y - q[:, 1]))), 2), "mae_naive_inr": round(float(np.mean(np.abs(y - naive))), 2),
    }

    # ----- PDF forensics on the corpus (tampered vs clean)
    tam = [ents[k]["integrity"] for k in ents if ents[k]["tampered"]]
    cln = [ents[k]["integrity"] for k in ents if not ents[k]["tampered"]]
    tam_keys = sum(1 for k in ents if ents[k]["tampered"])
    _ = tam_keys
    pdf_bench = {"tampered_n": len(tam), "clean_n": len(cln), "tampered_max_score": max(tam) if tam else None,
                 "clean_min_score": min(cln) if cln else None,
                 "separation": bool(tam and cln and max(tam) < 60 <= 90 <= min(cln))}

    joblib.dump(fc, ART / "forecaster.joblib")
    joblib.dump(sm, ART / "score_model.joblib")
    h = hashlib.sha256()
    for f in ("categorizer.joblib", "forecaster.joblib", "score_model.joblib"):
        h.update((ART / f).read_bytes())
    version = "ks2-" + h.hexdigest()[:12]
    (ART / "model_version.json").write_text(json.dumps({"model_version": version}))
    return {"model_version": version, "score_model": score_bench, "forecaster": fc_bench, "pdf_forensics": pdf_bench,
            "downstream_seconds": round(time.time() - t0, 1)}
