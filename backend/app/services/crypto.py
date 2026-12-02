"""Co-lending cryptographic passport: SHA-256 Merkle tree over canonical transactions and GST summaries,
signed with Ed25519 (PyNaCl). Leaves use 0x00 and nodes 0x01 domain separation (RFC 6962 style);
an odd node is promoted unchanged, so no duplicate-leaf ambiguity."""
from __future__ import annotations

import hashlib
import json
import os
from datetime import UTC, datetime
from pathlib import Path

from nacl.encoding import HexEncoder
from nacl.exceptions import BadSignatureError
from nacl.signing import SigningKey, VerifyKey

KEY_PATH = Path(os.environ.get("KS_SIGNING_KEY_PATH", Path(__file__).resolve().parents[2] / "artifacts" / "keys" / "ed25519.key"))


def _normalize(o):
    """Language-neutral numbers: JavaScript re-serializes 100.0 as 100, so whole-number floats become ints."""
    if isinstance(o, bool) or o is None or isinstance(o, str | int):
        return o
    if isinstance(o, float):
        return int(o) if o.is_integer() else o
    if isinstance(o, dict):
        return {k: _normalize(v) for k, v in o.items()}
    if isinstance(o, list | tuple):
        return [_normalize(v) for v in o]
    return o


def canonical(obj) -> bytes:
    return json.dumps(_normalize(obj), sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def txn_leaf_data(t: dict) -> dict:
    return {"kind": "txn", "txn_id": t["txn_id"], "ts": t["ts"], "type": t["type"], "amount": f"{float(t['amount']):.2f}",
            "balance": f"{float(t['balance']):.2f}", "narration": t["narration"], "reference": t["reference"]}


def leaf_hash(data: dict) -> str:
    return sha(b"\x00" + canonical(data))


def _node(a: str, b: str) -> str:
    return sha(b"\x01" + bytes.fromhex(a) + bytes.fromhex(b))


def merkle_root(leaves: list[str]) -> str:
    if not leaves:
        return sha(b"")
    level = leaves
    while len(level) > 1:
        nxt = [_node(level[i], level[i + 1]) for i in range(0, len(level) - 1, 2)]
        if len(level) % 2:
            nxt.append(level[-1])
        level = nxt
    return level[0]


def inclusion_proof(leaves: list[str], index: int) -> list[dict]:
    proof, level, i = [], leaves, index
    while len(level) > 1:
        if i % 2 == 1:
            proof.append({"position": "left", "hash": level[i - 1]})
        elif i + 1 < len(level):
            proof.append({"position": "right", "hash": level[i + 1]})
        nxt = [_node(level[k], level[k + 1]) for k in range(0, len(level) - 1, 2)]
        if len(level) % 2:
            nxt.append(level[-1])
        level, i = nxt, i // 2
    return proof


def verify_proof(leaf: str, proof: list[dict], root: str) -> bool:
    h = leaf
    for step in proof:
        h = _node(step["hash"], h) if step["position"] == "left" else _node(h, step["hash"])
    return h == root


def signing_key() -> SigningKey:
    hex_key = os.environ.get("KS_SIGNING_KEY_HEX", "").strip()  # hosted deployments: keep the key in a secret
    if hex_key:
        return SigningKey(hex_key.encode(), encoder=HexEncoder)
    if KEY_PATH.exists():
        return SigningKey(KEY_PATH.read_bytes().strip(), encoder=HexEncoder)
    KEY_PATH.parent.mkdir(parents=True, exist_ok=True)
    sk = SigningKey.generate()
    KEY_PATH.write_bytes(sk.encode(encoder=HexEncoder))
    os.chmod(KEY_PATH, 0o600)
    return sk


def build_passport(case_id: str, txns: list[dict], gst_summaries: list[dict], metrics: dict, model_version: str) -> dict:
    leaf_data = [txn_leaf_data(t) for t in txns] + [{"kind": "gst", **g} for g in gst_summaries]
    leaves = [leaf_hash(d) for d in leaf_data]
    root = merkle_root(leaves)
    payload = {"case_id": case_id, "merkle_root": root, "underwriting_metrics_hash": sha(canonical(metrics)),
               "model_version": model_version, "timestamp": datetime.now(UTC).replace(microsecond=0).isoformat()}
    sk = signing_key()
    sig = sk.sign(canonical(payload)).signature.hex()
    return {"payload": payload, "signature": sig, "public_key": sk.verify_key.encode(encoder=HexEncoder).decode(),
            "algorithm": "Ed25519", "hash": "SHA-256", "leaf_count": len(leaves),
            "leaves": [{"index": i, "ref": d.get("txn_id") or f"GST:{d.get('return_type')}:{d.get('period')}", "hash": h}
                       for i, (d, h) in enumerate(zip(leaf_data, leaves))]}


def verify(passport: dict, txns: list[dict] | None = None, gst_summaries: list[dict] | None = None, metrics: dict | None = None) -> dict:
    """Check the signature, then (if data is supplied) recompute every leaf and the root, naming any tampered leaf."""
    out = {"signature_valid": False, "merkle_root_valid": None, "metrics_hash_valid": None, "tampered": []}
    try:
        VerifyKey(passport["public_key"], encoder=HexEncoder).verify(canonical(passport["payload"]), bytes.fromhex(passport["signature"]))
        out["signature_valid"] = True
    except (BadSignatureError, ValueError, KeyError):
        out["signature_valid"] = False
    if txns is not None:
        data = [txn_leaf_data(t) for t in txns] + [{"kind": "gst", **g} for g in (gst_summaries or [])]
        leaves = [leaf_hash(d) for d in data]
        root = merkle_root(leaves)
        out["recomputed_root"] = root
        out["merkle_root_valid"] = root == passport["payload"]["merkle_root"]
        ref = passport.get("leaves", [])
        for i, h in enumerate(leaves):
            if i >= len(ref) or ref[i]["hash"] != h:
                d = data[i]
                out["tampered"].append({"index": i, "ref": d.get("txn_id") or f"GST:{d.get('return_type')}:{d.get('period')}",
                                        "expected_hash": ref[i]["hash"] if i < len(ref) else None, "actual_hash": h})
        if len(leaves) != len(ref):
            out["leaf_count_mismatch"] = {"expected": len(ref), "actual": len(leaves)}
    if metrics is not None:
        out["metrics_hash_valid"] = sha(canonical(metrics)) == passport["payload"]["underwriting_metrics_hash"]
    checks = [out["signature_valid"]] + [v for v in (out["merkle_root_valid"], out["metrics_hash_valid"]) if v is not None]
    out["valid"] = all(checks) and not out["tampered"]
    return out
