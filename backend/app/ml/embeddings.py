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


BACKEND = os.environ.get("KS_EMBED_BACKEND", "torch")  # "onnx" for small hosts: same MiniLM weights, no PyTorch


class _Onnx:
    """fastembed's ONNX export of the same model; embeddings match PyTorch (cosine 1.0 on checked samples)."""
    def __init__(self) -> None:
        from fastembed import TextEmbedding
        self.m = TextEmbedding(MODEL_NAME, cache_dir=os.environ.get("KS_ONNX_CACHE"), threads=1)

    def encode(self, texts, batch_size=256, normalize_embeddings=True, show_progress_bar=False):
        # small batches keep peak memory low (a batch of 256 costs ~200 MB of activations, 32 costs ~35 MB)
        v = np.array(list(self.m.embed(texts, batch_size=min(batch_size, 32))), dtype=np.float32)
        return v / np.linalg.norm(v, axis=1, keepdims=True) if normalize_embeddings else v


def _get_model():
    global _model
    if _model is None:
        if BACKEND == "onnx":
            _model = _Onnx()
        else:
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
