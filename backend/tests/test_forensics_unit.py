from pathlib import Path

from backend.app.services.crypto import build_passport, inclusion_proof, verify, verify_proof
from backend.app.services.ingestion import load_bundle, pdf_forensics
from backend.app.services.narration import parse

SAMPLES = Path(__file__).resolve().parents[1] / "sample_bundles"


def test_pdf_tamper_score_below_60_and_clean_at_least_90():
    stressed = load_bundle(SAMPLES / "invisible_leverage_stressed")
    healthy = load_bundle(SAMPLES / "healthy_precision_components")
    t = pdf_forensics(stressed["pdf_path"], stressed["bank"])
    c = pdf_forensics(healthy["pdf_path"], healthy["bank"])
    assert t["document_integrity_score"] < 60
    assert c["document_integrity_score"] >= 90
    kinds = {f["kind"] for f in t["forensic_flags"]}
    assert {"INCREMENTAL_REVISION", "FONT_DEVIATION", "METADATA_DATE"} <= kinds
    assert any(f["kind"] == "SOURCE_MISMATCH" and f.get("txn_id") for f in t["forensic_flags"])


def test_narration_parser_formats():
    assert parse("NEFT CR-HDFC0000123-SHREE TRADERS-INV PAYMENT-HDFCN1234") == ("NEFT", "SHREE TRADERS")
    assert parse("UPI/123456789012/Order/swiggy@icici/HDFC Bank/DR") == ("UPI", "SWIGGY")
    assert parse("TO TRANSFER-IMPS/123456/OM SAI FINANCE") == ("IMPS", "OM SAI FINANCE")
    assert parse("ACH D- BAJAJ FINANCE-HDFC1234567890123456") == ("NACH", "BAJAJ FINANCE")


def test_merkle_inclusion_and_rupee_tamper():
    tx = [{"txn_id": f"T{i}", "ts": "2026-05-01T10:00:00", "type": "DEBIT", "amount": 100.0 + i, "balance": 9000.0 - i,
           "narration": "n", "reference": "r"} for i in range(11)]
    p = build_passport("c", tx, [], {"m": 1}, "v")
    hashes = [x["hash"] for x in p["leaves"]]
    for i in range(len(hashes)):
        assert verify_proof(hashes[i], inclusion_proof(hashes, i), p["payload"]["merkle_root"])
    assert verify(p, tx, [], {"m": 1})["valid"]
    bad = [dict(t) for t in tx]
    bad[7]["balance"] += 1
    r = verify(p, bad, [])
    assert not r["valid"] and r["tampered"][0]["ref"] == "T7"
    forged = {**p, "payload": {**p["payload"], "merkle_root": "0" * 64}}
    assert not verify(forged)["signature_valid"]


def test_metrics_hash_survives_javascript_round_trip():
    """A browser re-serializes 100.0 as 100 and 1e-05 as 0.00001; the commitment must not change."""
    import json

    m = {"score": 100.0, "tiny": 1e-05, "ratio": 0.8125, "count": 3, "nested": {"x": [2.0, 2.5]}}
    p = build_passport("c", [], [], m, "v")
    js_like = json.loads(json.dumps(m).replace("100.0", "100").replace("2.0,", "2,").replace("1e-05", "0.00001"))
    assert verify(p, None, None, js_like)["metrics_hash_valid"] is True
