import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BENCH = json.loads((ROOT / "backend" / "artifacts" / "model_benchmarks.json").read_text())


def test_categorizer_gate_passes_on_heldout_entities():
    t = BENCH["categorizer"]["test"]
    assert t["macro_f1"] >= 0.88
    assert t["per_class_recall"]["CIRCULAR_SELF_TRANSFER"] >= 0.85
    assert BENCH["gate"]["passed"] is True


def test_entity_split_is_disjoint():
    split = json.loads((ROOT / "backend" / "corpus" / "split.json").read_text())
    tr, va, te = set(split["train"]), set(split["val"]), set(split["test"])
    assert not (tr & va or tr & te or va & te)
    assert not (set(split.get("score_extra", [])) & te)
    assert BENCH["categorizer"]["split"]["entity_overlap"] == 0


def test_text_alone_cannot_find_circular_transfers():
    # Guards against narration leakage: circular detection must come from behavior and GST triangulation.
    assert BENCH["categorizer"]["ablation_test_macro_f1"]["text_only"]["circular_recall"] < 0.5


def test_benchmarks_report_calibration_and_auc():
    t = BENCH["categorizer"]["test"]
    assert 0 <= t["brier_multiclass"] < 0.1 and t["roc_auc_ovr_macro"] > 0.95
    assert BENCH["score_model"]["shap_max_additivity_error"] < 1e-2


def test_pdf_forensics_separates_corpus():
    p = BENCH["pdf_forensics"]
    assert p["tampered_max_score"] < 60 and p["clean_min_score"] >= 90


def test_score_never_rewards_a_risk_signal():
    """Monotone constraints: raising a risk factor can never lower P(stress); raising a strength can never raise it."""
    import joblib
    import numpy as np
    import pandas as pd

    from backend.app.ml.scoring import SCORE_FEATURES, SCORE_MONOTONE
    sm = joblib.load(ROOT / "backend" / "artifacts" / "score_model.joblib")
    rng = np.random.default_rng(0)
    base = pd.DataFrame([{f: float(v) for f, v in zip(SCORE_FEATURES, rng.random(len(SCORE_FEATURES)))} for _ in range(30)])
    base["log_monthly_op_revenue"] = 14 + base["log_monthly_op_revenue"] * 2
    base["itc_mismatch_pct"] *= 30
    base["filing_score"] *= 100
    base["doc_integrity"] *= 100
    base["adjusted_dscr"] *= 5
    for f in SCORE_FEATURES:
        d = SCORE_MONOTONE[f]
        if d == 0:
            continue
        up = base.copy()
        up[f] = up[f] + abs(base[f].std() or 1.0)
        delta = sm.p_stress(up) - sm.p_stress(base)
        assert (d * delta >= -1e-9).all(), f
