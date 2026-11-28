"""Multi-modal transaction disentangler: MiniLM narration embeddings (SVD fit on train only)
+ behavioral features -> LightGBM, calibrated with entity-grouped CV."""
from __future__ import annotations

import joblib
import numpy as np
import pandas as pd

from backend.app.data_factory import CLASSES
from backend.app.ml import embeddings
from backend.app.services.narration import normalize

N_SVD = 32


def text_matrix(df: pd.DataFrame) -> np.ndarray:
    return embeddings.embed([normalize(n) for n in df["narration"]])


class Categorizer:
    def __init__(self):
        self.svd = None
        self.model = None
        self.classes = CLASSES

    def _X(self, df: pd.DataFrame, beh: pd.DataFrame) -> np.ndarray:
        e = self.svd.transform(text_matrix(df))
        return np.hstack([e, beh.values.astype(float)])

    def fit(self, df: pd.DataFrame, beh: pd.DataFrame, y: np.ndarray, groups: np.ndarray, seed: int = 7):
        from lightgbm import LGBMClassifier
        from sklearn.calibration import CalibratedClassifierCV
        from sklearn.decomposition import TruncatedSVD
        from sklearn.model_selection import GroupKFold

        self.svd = TruncatedSVD(N_SVD, random_state=seed).fit(text_matrix(df))
        X = self._X(df, beh)
        base = LGBMClassifier(n_estimators=400, learning_rate=0.05, num_leaves=31, min_child_samples=10,
                              subsample=0.9, subsample_freq=1, colsample_bytree=0.8, class_weight="balanced",
                              random_state=seed, verbose=-1)
        splits = list(GroupKFold(n_splits=3).split(X, y, groups))
        self.model = CalibratedClassifierCV(base, method="isotonic", cv=splits).fit(X, y)
        return self

    def predict_proba(self, df: pd.DataFrame, beh: pd.DataFrame) -> np.ndarray:
        return self.model.predict_proba(self._X(df, beh))

    def save(self, path):
        joblib.dump({"svd": self.svd, "model": self.model, "classes": self.classes}, path)

    @classmethod
    def load(cls, path):
        o = cls()
        d = joblib.load(path)
        o.svd, o.model, o.classes = d["svd"], d["model"], d["classes"]
        return o


def explain_row(cat: Categorizer, narration: str, behavioral: dict[str, float], top: int = 8) -> dict:
    """Exact LightGBM per-feature contributions (pred_contrib, log-odds) for the predicted class,
    averaged over the calibration folds' base estimators. The 32 narration-embedding components
    are reported together as one 'Narration text' contribution."""
    from backend.app.ml.features import BEHAVIORAL

    e = cat.svd.transform(embeddings.embed([normalize(narration)]))
    x = np.hstack([e, np.array([[behavioral[k] for k in BEHAVIORAL]], dtype=float)])
    proba = cat.model.predict_proba(x)[0]
    k = int(proba.argmax())
    n_feat = x.shape[1]
    contribs = []
    for cc in cat.model.calibrated_classifiers_:
        raw = np.asarray(cc.estimator.booster_.predict(x, pred_contrib=True)).reshape(len(cat.classes), n_feat + 1)
        contribs.append(raw[k])
    c = np.mean(contribs, axis=0)
    items = [{"feature": "narration_text_embedding", "label": "Narration text (MiniLM, 32 SVD dims)", "value": None, "contribution": float(c[:N_SVD].sum())}]
    for i, name in enumerate(BEHAVIORAL):
        items.append({"feature": name, "label": name, "value": float(x[0, N_SVD + i]), "contribution": float(c[N_SVD + i])})
    items.sort(key=lambda d: -abs(d["contribution"]))
    return {"predicted": cat.classes[k], "probability": float(proba[k]), "bias": float(c[-1]), "contributions": items[:top],
            "method": "LightGBM pred_contrib (log-odds, uncalibrated base models, mean over calibration folds)"}
