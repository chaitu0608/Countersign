"""Case orchestration: files on disk -> ML pipeline -> Postgres rows -> signed passport."""
from __future__ import annotations

import asyncio
import hashlib
import json
import uuid
from datetime import datetime
from pathlib import Path

from sqlalchemy import delete, select

from backend.app.db.models import (BankTransaction, CryptographicPassport, GstFiling, IngestedDocument, UnderwritingCase,
                                   UnderwritingResult)
from backend.app.db.session import SessionLocal
from backend.app.services import crypto, ingestion

STORAGE = Path(__file__).resolve().parents[2] / "storage"
FILE_KINDS = {"aa_fip_deposit.json": "AA_JSON", "bank_statement.csv": "CSV", "bank_statement.pdf": "PDF",
              "gstr1.json": "GSTR1", "gstr3b.json": "GSTR3B", "gstr2b.json": "GSTR2B"}


def _period_key(mmyyyy: str) -> tuple[int, int]:
    return int(mmyyyy[2:]), int(mmyyyy[:2])


def gst_summaries(gstr1: list, gstr3b: list, gstr2b: list) -> list[dict]:
    """Deterministic leaf order: return type, then chronological period (MMYYYY), independent of input/DB order."""
    out = []
    for rt, rows, pk in (("GSTR1", gstr1, "fp"), ("GSTR3B", gstr3b, "ret_period"), ("GSTR2B", gstr2b, "rtnprd")):
        for r in sorted(rows, key=lambda x: _period_key(x.get("data", x)[pk])):
            d = r.get("data", r)  # GSTR-2B portal files nest under "data" (RESEARCH_BRIEF 2.2)
            out.append({"return_type": rt, "period": d[pk], "filing_date": d.get("filing_date") or d.get("gendt"),
                        "payload_sha256": crypto.sha(crypto.canonical(r))})
    return out


def leaf_txns(rows: list[BankTransaction]) -> list[dict]:
    return [{"txn_id": t.txn_id, "ts": t.ts.isoformat(), "type": t.type, "amount": t.amount, "balance": t.balance,
             "narration": t.narration, "reference": t.reference} for t in sorted(rows, key=lambda r: r.seq)]


async def _stage(case_id: uuid.UUID, progress: int, stage: str, status: str = "RUNNING", error: str | None = None) -> None:
    async with SessionLocal() as s:
        c = await s.get(UnderwritingCase, case_id)
        c.progress, c.stage, c.status, c.error = progress, stage, status, error
        await s.commit()


def _load_files(folder: Path) -> dict:
    if (folder / "aa_fip_deposit.json").exists():
        bank = ingestion.parse_aa_json((folder / "aa_fip_deposit.json").read_text())
    else:
        bank = ingestion.parse_csv((folder / "bank_statement.csv").read_text())
    return {"bank": bank,
            "gstr1": ingestion.parse_gstr1((folder / "gstr1.json").read_text()),
            "gstr3b": ingestion.parse_gstr3b((folder / "gstr3b.json").read_text()),
            "gstr2b": ingestion.parse_gstr2b((folder / "gstr2b.json").read_text()),
            "gstr2b_raw": json.loads((folder / "gstr2b.json").read_text()),
            "pdf": folder / "bank_statement.pdf" if (folder / "bank_statement.pdf").exists() else None}


def _release_memory() -> None:
    """Return freed memory to the OS after an analysis, so a small host does not creep up case after case."""
    import ctypes
    import gc
    gc.collect()
    try:
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except OSError:
        pass


async def run_case(case_id: uuid.UUID | str) -> None:
    try:
        await _run_case(case_id)
    finally:
        _release_memory()


async def _run_case(case_id: uuid.UUID | str) -> None:
    from backend.app.ml import pipeline
    case_id = uuid.UUID(str(case_id))
    try:
        async with SessionLocal() as s:
            case = await s.get(UnderwritingCase, case_id)
            folder, requested = Path(case.storage_path), case.requested_amount_inr
        await _stage(case_id, 10, "Intake Agent: parsing bank statement and GST returns")
        import time as _t
        from datetime import UTC, datetime
        t_start, t0 = datetime.now(UTC).isoformat(timespec="milliseconds"), _t.perf_counter()
        files = await asyncio.to_thread(_load_files, folder)
        intake = {"agent": "Intake Agent", "role": "Parses ReBIT AA / CSV bank data and GSTR-1, 3B, 2B returns", "started_at": t_start,
                  "duration_ms": round((_t.perf_counter() - t0) * 1000, 1), "status": "done",
                  "output": {"transactions": int(len(files["bank"])), "gstr1_periods": len(files["gstr1"]), "gstr3b_periods": len(files["gstr3b"]),
                             "gstr2b_periods": len(files["gstr2b"]), "pdf": files["pdf"] is not None}}
        await _stage(case_id, 30, "Analysis agents running: ledger, GST, network, risk, stress")
        def _analyze():
            try:
                return pipeline.analyze(files["bank"], files["gstr1"], files["gstr3b"], files["gstr2b"], files["pdf"], requested)
            finally:
                _release_memory()  # trim in the worker thread's own allocator arena too
        res = await asyncio.to_thread(_analyze)
        await _stage(case_id, 75, "Persisting ledger and signing Merkle passport")
        df = res["transactions"]
        anomaly_by_day = {d["date"]: d["score"] for d in res["anomalies"]["daily"]}
        async with SessionLocal() as s:
            for model in (BankTransaction, GstFiling, UnderwritingResult, CryptographicPassport, IngestedDocument):
                await s.execute(delete(model).where(model.case_id == case_id))
            rows = []
            for i, t in df.iterrows():
                rows.append(BankTransaction(
                    case_id=case_id, seq=int(i), txn_id=t["txn_id"], ts=t["ts"].to_pydatetime(), value_date=str(t["value_date"]),
                    type=t["type"], mode=t["mode"], channel=t["channel"], amount=float(t["amount"]), balance=float(t["balance"]),
                    narration=t["narration"], reference=str(t["reference"]), counterparty=t["counterparty"], category=t["category"],
                    category_confidence=float(t["category_confidence"]), category_probs=t["category_probs"],
                    features={k: round(float(v), 4) for k, v in t["_beh"].items()}, is_circular=t["category"] == "CIRCULAR_SELF_TRANSFER",
                    anomaly_score=anomaly_by_day.get(t["ts"].date().isoformat()),
                    gst_invoice_ref=t["gst_invoice_ref"] if isinstance(t["gst_invoice_ref"], str) else None))
            s.add_all(rows)
            for rt, lst, pk in (("GSTR1", files["gstr1"], "fp"), ("GSTR3B", files["gstr3b"], "ret_period")):
                for r in lst:
                    s.add(GstFiling(case_id=case_id, return_type=rt, period=r[pk], filing_date=r.get("filing_date"), payload=r))
            for r in files["gstr2b_raw"]:
                d = r.get("data", r)
                s.add(GstFiling(case_id=case_id, return_type="GSTR2B", period=d["rtnprd"], filing_date=None, payload=r))
            for fn, kind in FILE_KINDS.items():
                f = folder / fn
                if f.exists():
                    s.add(IngestedDocument(case_id=case_id, kind=kind, filename=fn, sha256=hashlib.sha256(f.read_bytes()).hexdigest(),
                                           integrity_score=res["pdf"]["document_integrity_score"] if kind == "PDF" else None,
                                           forensic_flags=res["pdf"]["forensic_flags"] if kind == "PDF" else None,
                                           meta=res["pdf"].get("metadata") if kind == "PDF" else {"bytes": f.stat().st_size}))
            m = res["metrics"]
            result_row = UnderwritingResult(case_id=case_id, metrics=m, forecast=res["forecast"], shap=res["shap"], graph=res["graph"],
                                     anomalies=res["anomalies"], reconciliation=res["reconciliation"], pdf_forensics=res["pdf"],
                                     stress_baseline=res["stress_baseline"], mc_case=res["mc_case"], score=m["credit_score"],
                                     ews_band=m["ews_band"], model_version=res["model_version"])
            s.add(result_row)
            await s.flush()
            t_seal, s0 = datetime.now(UTC).isoformat(timespec="milliseconds"), _t.perf_counter()
            passport = crypto.build_passport(str(case_id), leaf_txns(rows), gst_summaries(files["gstr1"], files["gstr3b"], files["gstr2b_raw"]), m, res["model_version"])
            seal = {"agent": "Seal Agent", "role": "Builds the SHA-256 Merkle tree and signs it with Ed25519", "started_at": t_seal,
                    "duration_ms": round((_t.perf_counter() - s0) * 1000, 1), "status": "done",
                    "output": {"leaves": passport["leaf_count"], "merkle_root": passport["payload"]["merkle_root"][:16]}}
            result_row.trajectory = [intake, *res["trajectory"], seal]
            s.add(CryptographicPassport(case_id=case_id, merkle_root=passport["payload"]["merkle_root"],
                                        metrics_hash=passport["payload"]["underwriting_metrics_hash"], signature=passport["signature"],
                                        public_key=passport["public_key"], model_version=res["model_version"], passport=passport))
            await s.commit()
        from backend.app.services import audit
        async with SessionLocal() as s:
            org_id = (await s.get(UnderwritingCase, case_id)).org_id
        await audit.record(case_id, "system", "SYSTEM", "ANALYSIS_COMPLETE", {"model_version": res["model_version"], "score": res["metrics"]["credit_score"], "band": res["metrics"]["ews_band"]}, org_id=org_id)
        await _stage(case_id, 100, "Complete", "COMPLETE")
    except Exception as exc:  # surface failure on the case instead of a silent worker crash
        await _stage(case_id, 100, "Failed", "FAILED", f"{type(exc).__name__}: {exc}")
        raise


async def latest_rows(case_id: uuid.UUID) -> list[BankTransaction]:
    async with SessionLocal() as s:
        return list((await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id).order_by(BankTransaction.seq))).scalars())


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")
