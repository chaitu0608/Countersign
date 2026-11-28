"""MiniLM narration embeddings with an on-disk cache keyed by normalized narration."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path

import numpy as np

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("HF_HOME", str(Path(__file__).resolve().parents[3] / ".hf"))
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
CACHE = Path(__file__).resolve().parents[2] / "artifacts" / "emb_cache"
_model = None


def _get_model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer(MODEL_NAME, device="cpu")
    return _model


def embed(texts: list[str]) -> np.ndarray:
    CACHE.mkdir(parents=True, exist_ok=True)
    keys = [hashlib.sha1(t.encode()).hexdigest() for t in texts]
    out = np.zeros((len(texts), 384), dtype=np.float32)
    missing = {}
    for i, k in enumerate(keys):
        f = CACHE / f"{k}.npy"
        if f.exists():
            out[i] = np.load(f)
        else:
            missing.setdefault(texts[i], []).append(i)
    if missing:
        uniq = list(missing)
        vecs = _get_model().encode(uniq, batch_size=256, normalize_embeddings=True, show_progress_bar=False)
        for t, v in zip(uniq, vecs):
            np.save(CACHE / f"{hashlib.sha1(t.encode()).hexdigest()}.npy", v.astype(np.float32))
            for i in missing[t]:
                out[i] = v
    return out
