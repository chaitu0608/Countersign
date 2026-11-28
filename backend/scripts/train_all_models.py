"""Train every model on the entity-level split and write backend/artifacts/model_benchmarks.json.
Exits non-zero if the categorizer gates fail (Macro-F1 >= 0.88, CIRCULAR_SELF_TRANSFER recall >= 0.85)."""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.app.data_factory import CLASSES  # noqa: E402
from backend.app.ml import features  # noqa: E402
from backend.app.ml.categorizer import Categorizer  # noqa: E402

CORPUS = ROOT / "backend" / "corpus"
ART = ROOT / "backend" / "artifacts"
GATE_F1, GATE_CIRC = 0.88, 0.85


def load_split() -> dict:
    return json.loads((CORPUS / "split.json").read_text())


def load_entity(key: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    d = CORPUS / key
    df = features.load_bundle_frame(d)
    lab = pd.read_csv(d / "labels.csv").set_index("txn_id")
    df["label"] = df["txn_id"].map(lab["label"])
    df["entity"] = key
    return df, features.build(df, features.load_gst_context(d))


def frame(keys: list[str]) -> tuple[pd.DataFrame, pd.DataFrame]:
    parts = [load_entity(k) for k in keys]
    df = pd.concat([p[0] for p in parts], ignore_index=True)
    beh = pd.concat([p[1] for p in parts], ignore_index=True)
    return df, beh


def metrics(y: np.ndarray, proba: np.ndarray) -> dict:
    from sklearn.metrics import confusion_matrix, f1_score, recall_score, roc_auc_score
    pred = proba.argmax(1)
    onehot = np.eye(len(CLASSES))[y]
    rec = recall_score(y, pred, labels=range(len(CLASSES)), average=None, zero_division=0)
    return {
        "macro_f1": round(float(f1_score(y, pred, average="macro")), 4),
        "accuracy": round(float((pred == y).mean()), 4),
        "per_class_recall": {c: round(float(r), 4) for c, r in zip(CLASSES, rec)},
        "per_class_f1": {c: round(float(v), 4) for c, v in zip(CLASSES, f1_score(y, pred, labels=range(len(CLASSES)), average=None, zero_division=0))},
        "roc_auc_ovr_macro": round(float(roc_auc_score(y, proba, multi_class="ovr", average="macro")), 4),
        "brier_multiclass": round(float(((proba - onehot) ** 2).sum(1).mean()), 4),
        "confusion_matrix": {"labels": CLASSES, "matrix": confusion_matrix(y, pred, labels=range(len(CLASSES))).tolist()},
        "n": int(len(y)),
    }


def ablation(tr_df, tr_b, ytr, te_df, te_b, yte, cat) -> dict:
    """Uncalibrated LightGBM on each modality alone, to show what drives performance."""
    from lightgbm import LGBMClassifier
    from sklearn.metrics import f1_score

    from backend.app.ml.categorizer import text_matrix
    etr, ete = cat.svd.transform(text_matrix(tr_df)), cat.svd.transform(text_matrix(te_df))
    res = {}
    for name, (A, B) in {"text_only": (etr, ete), "behavioral_only": (tr_b.values, te_b.values)}.items():
        m = LGBMClassifier(n_estimators=300, learning_rate=0.05, class_weight="balanced", random_state=7, verbose=-1).fit(A, ytr)
        p = m.predict(B)
        res[name] = {"macro_f1": round(float(f1_score(yte, p, average="macro")), 4),
                     "circular_recall": round(float(((p == 3) & (yte == 3)).sum() / max(1, (yte == 3).sum())), 4)}
    return res


def train_categorizer(split: dict) -> dict:
    t0 = time.time()
    tr_df, tr_b = frame(split["train"])
    va_df, va_b = frame(split["val"])
    te_df, te_b = frame(split["test"])
    assert not set(tr_df.entity) & set(te_df.entity) and not set(va_df.entity) & set(te_df.entity)
    enc = {c: i for i, c in enumerate(CLASSES)}
    ytr, yva, yte = (x["label"].map(enc).values for x in (tr_df, va_df, te_df))
    cat = Categorizer().fit(tr_df, tr_b, ytr, tr_df["entity"].values)
    out = {
        "model": "MiniLM-L6-v2 (SVD-32, fit on train) + behavioral -> LightGBM, isotonic CalibratedClassifierCV (GroupKFold by entity)",
        "split": {"train_entities": len(split["train"]), "val_entities": len(split["val"]), "test_entities": len(split["test"]),
                  "train_txns": int(len(tr_df)), "val_txns": int(len(va_df)), "test_txns": int(len(te_df)), "entity_overlap": 0},
        "val": metrics(yva, cat.predict_proba(va_df, va_b)),
        "test": metrics(yte, cat.predict_proba(te_df, te_b)),
        "train_seconds": round(time.time() - t0, 1),
        "ablation_test_macro_f1": ablation(tr_df, tr_b, ytr, te_df, te_b, yte, cat),
    }
    ART.mkdir(parents=True, exist_ok=True)
    cat.save(ART / "categorizer.joblib")
    return out


def main() -> int:
    split = load_split()
    bench = {"synthetic_data": True, "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "categorizer": train_categorizer(split)}
    t = bench["categorizer"]["test"]
    gate = {"macro_f1_min": GATE_F1, "circular_recall_min": GATE_CIRC,
            "macro_f1": t["macro_f1"], "circular_recall": t["per_class_recall"]["CIRCULAR_SELF_TRANSFER"]}
    gate["passed"] = gate["macro_f1"] >= GATE_F1 and gate["circular_recall"] >= GATE_CIRC
    bench["gate"] = gate
    if "--categorizer-only" not in sys.argv:
        from backend.app.ml.training import train_downstream
        bench.update(train_downstream(split))
    (ART / "model_benchmarks.json").write_text(json.dumps(bench, indent=1))
    print(json.dumps({"gate": gate, "test_per_class_recall": t["per_class_recall"]}, indent=1))
    return 0 if gate["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
