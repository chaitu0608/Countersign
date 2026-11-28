"""FastAPI application. All numbers returned come from persisted pipeline output."""
from __future__ import annotations

import json
import shutil
import uuid
from pathlib import Path

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.api.schemas import DecisionRequest, DemoRequest, StressRequest, VerifyRequest
from backend.app.config import CORS_ORIGINS, REDIS_URL, USE_QUEUE
from backend.app.db.models import BankTransaction, CryptographicPassport, GstFiling, MsmeEntity, UnderwritingCase, UnderwritingResult
from backend.app.db.session import get_session
from backend.app.ml import scoring
from backend.app.services import analysis, audit, credit_memo, crypto

ROOT = Path(__file__).resolve().parents[3]
SAMPLES = ROOT / "backend" / "sample_bundles"
ART = ROOT / "backend" / "artifacts"

app = FastAPI(title="KhataSense v2 API", version="2.0.0",
              description="MSME cash-flow forensics, GST-bank reconciliation and co-lending underwriting (synthetic data).")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])
api = "/api/v1"


async def _enqueue(case_id: uuid.UUID, bg: BackgroundTasks) -> str:
    if USE_QUEUE:
        try:
            from arq import create_pool
            from arq.connections import RedisSettings
            pool = await create_pool(RedisSettings.from_dsn(REDIS_URL))
            await pool.enqueue_job("analyze_case", str(case_id))
            await pool.aclose()
            return "arq"
        except OSError:
            pass  # Redis unreachable: fall back to in-process execution
    bg.add_task(analysis.run_case, case_id)
    return "in_process"


async def _case_or_404(s: AsyncSession, case_id: uuid.UUID) -> UnderwritingCase:
    c = await s.get(UnderwritingCase, case_id)
    if c is None:
        raise HTTPException(404, "Case not found")
    return c


async def _result_or_409(s: AsyncSession, case_id: uuid.UUID) -> UnderwritingResult:
    await _case_or_404(s, case_id)
    r = (await s.execute(select(UnderwritingResult).where(UnderwritingResult.case_id == case_id))).scalar_one_or_none()
    if r is None:
        raise HTTPException(409, "Analysis is not complete for this case yet")
    return r


def _case_json(c: UnderwritingCase, e: MsmeEntity, r: UnderwritingResult | None) -> dict:
    return {"id": str(c.id), "status": c.status, "progress": c.progress, "stage": c.stage, "error": c.error,
            "bundle_key": c.bundle_key, "requested_amount_inr": c.requested_amount_inr, "created_at": c.created_at.isoformat(),
            "entity": {"id": str(e.id), "name": e.name, "gstin": e.gstin, "pan_masked": e.pan_masked, "constitution": e.constitution,
                       "sector": e.sector, "city": e.city},
            "summary": None if r is None else {"credit_score": r.score, "ews_band": r.ews_band, "model_version": r.model_version,
                                               "document_integrity_score": r.metrics["document_integrity_score"],
                                               "adjusted_dscr": r.metrics["adjusted_dscr"],
                                               "true_operating_revenue_inr": r.metrics["true_operating_revenue_inr"]}}


@app.get(f"{api}/health")
async def health(s: AsyncSession = Depends(get_session)) -> dict:
    await s.execute(select(1))
    return {"status": "ok", "models_trained": (ART / "model_version.json").exists()}


@app.get(f"{api}/demo-bundles")
async def demo_bundles() -> list[dict]:
    out = []
    for d in sorted(SAMPLES.iterdir()):
        if (d / "bundle_meta.json").exists():
            m = json.loads((d / "bundle_meta.json").read_text())
            out.append({"key": m["key"], "name": m["name"], "city": m["city"], "sector": m["sector"], "constitution": m["constitution"],
                        "gstin": m["gstin"], "period": m["period"], "files": sorted(f.name for f in d.iterdir() if f.name in analysis.FILE_KINDS)})
    return out


async def _create_case(s: AsyncSession, meta: dict, folder_src: Path | None, uploads: dict[str, bytes] | None, requested: float, key: str | None) -> UnderwritingCase:
    pan = meta.get("pan") or ""
    e = MsmeEntity(name=meta["name"], gstin=meta.get("gstin"), pan_masked=(pan[:2] + "XXXX" + pan[-4:]) if len(pan) == 10 else None,
                   constitution=meta.get("constitution"), sector=meta.get("sector"), city=meta.get("city"))
    s.add(e)
    await s.flush()
    c = UnderwritingCase(entity_id=e.id, bundle_key=key, requested_amount_inr=requested)
    s.add(c)
    await s.flush()
    folder = analysis.STORAGE / str(c.id)
    folder.mkdir(parents=True, exist_ok=True)
    if folder_src is not None:
        for fn in analysis.FILE_KINDS:
            if (folder_src / fn).exists():
                shutil.copy(folder_src / fn, folder / fn)
    for fn, data in (uploads or {}).items():
        (folder / fn).write_bytes(data)
    c.storage_path = str(folder)
    await s.commit()
    return c


@app.post(f"{api}/cases/demo/{{bundle_key}}", status_code=202)
async def create_demo_case(bundle_key: str, bg: BackgroundTasks, body: DemoRequest | None = None, s: AsyncSession = Depends(get_session)) -> dict:
    src = SAMPLES / bundle_key
    if not (src / "bundle_meta.json").exists():
        raise HTTPException(404, f"Unknown demo bundle '{bundle_key}'")
    meta = json.loads((src / "bundle_meta.json").read_text())
    c = await _create_case(s, meta, src, None, (body or DemoRequest()).requested_amount_inr, bundle_key)
    mode = await _enqueue(c.id, bg)
    return {"id": str(c.id), "status": c.status, "execution": mode}


@app.post(f"{api}/cases/upload", status_code=202)
async def upload_case(bg: BackgroundTasks, name: str = Form(...), gstin: str = Form(""), city: str = Form(""), sector: str = Form(""),
                      requested_amount_inr: float = Form(2_000_000), bank_statement: UploadFile = File(...),
                      bank_pdf: UploadFile | None = File(None), gstr1: UploadFile = File(...), gstr3b: UploadFile = File(...),
                      gstr2b: UploadFile = File(...), s: AsyncSession = Depends(get_session)) -> dict:
    up: dict[str, bytes] = {}
    bank_raw = await bank_statement.read()
    if (bank_statement.filename or "").lower().endswith(".csv"):
        up["bank_statement.csv"] = bank_raw
    else:
        try:
            json.loads(bank_raw)["Account"]["Transactions"]
        except (ValueError, KeyError) as exc:
            raise HTTPException(422, "Bank statement must be a ReBIT AA deposit JSON or the KhataSense CSV layout") from exc
        up["aa_fip_deposit.json"] = bank_raw
    if bank_pdf is not None:
        up["bank_statement.pdf"] = await bank_pdf.read()
    for key, f in (("gstr1.json", gstr1), ("gstr3b.json", gstr3b), ("gstr2b.json", gstr2b)):
        raw = await f.read()
        try:
            json.loads(raw)
        except ValueError as exc:
            raise HTTPException(422, f"{key} is not valid JSON") from exc
        up[key] = raw
    c = await _create_case(s, {"name": name, "gstin": gstin or None, "city": city, "sector": sector, "constitution": None}, None, up, requested_amount_inr, None)
    mode = await _enqueue(c.id, bg)
    return {"id": str(c.id), "status": c.status, "execution": mode}


@app.get(f"{api}/cases")
async def list_cases(s: AsyncSession = Depends(get_session)) -> list[dict]:
    rows = (await s.execute(select(UnderwritingCase, MsmeEntity).join(MsmeEntity).order_by(UnderwritingCase.created_at.desc()).limit(100))).all()
    res = {r.case_id: r for r in (await s.execute(select(UnderwritingResult))).scalars()}
    return [_case_json(c, e, res.get(c.id)) for c, e in rows]


@app.get(f"{api}/cases/{{case_id}}")
async def get_case(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    c = await _case_or_404(s, case_id)
    e = await s.get(MsmeEntity, c.entity_id)
    r = (await s.execute(select(UnderwritingResult).where(UnderwritingResult.case_id == case_id))).scalar_one_or_none()
    return _case_json(c, e, r)


@app.get(f"{api}/cases/{{case_id}}/result")
async def get_result(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    r = await _result_or_409(s, case_id)
    return {"metrics": r.metrics, "forecast": r.forecast, "shap": r.shap, "anomalies": {k: v for k, v in r.anomalies.items() if k != "daily"},
            "reconciliation": r.reconciliation, "pdf_forensics": r.pdf_forensics, "stress_baseline": r.stress_baseline,
            "model_version": r.model_version, "score": r.score, "ews_band": r.ews_band}


@app.get(f"{api}/cases/{{case_id}}/transactions")
async def get_transactions(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    await _result_or_409(s, case_id)
    rows = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id).order_by(BankTransaction.seq))).scalars().all()
    return {"count": len(rows), "transactions": [
        {"seq": t.seq, "txn_id": t.txn_id, "ts": t.ts.isoformat(), "type": t.type, "mode": t.mode, "channel": t.channel, "amount": t.amount,
         "balance": t.balance, "narration": t.narration, "reference": t.reference, "counterparty": t.counterparty, "category": t.category,
         "category_confidence": round(t.category_confidence, 4), "category_probs": t.category_probs, "features": t.features,
         "is_circular": t.is_circular, "anomaly_score": t.anomaly_score, "gst_invoice_ref": t.gst_invoice_ref} for t in rows]}


@app.get(f"{api}/cases/{{case_id}}/transactions/{{txn_id}}/explain")
async def explain_txn(case_id: uuid.UUID, txn_id: str, s: AsyncSession = Depends(get_session)) -> dict:
    import asyncio

    from backend.app.ml.categorizer import explain_row
    from backend.app.ml.pipeline import models
    await _result_or_409(s, case_id)
    t = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id, BankTransaction.txn_id == txn_id))).scalar_one_or_none()
    if t is None:
        raise HTTPException(404, "Transaction not found")
    out = await asyncio.to_thread(explain_row, models()["categorizer"], t.narration, t.features)
    invoice = None
    if t.gst_invoice_ref:
        for g in (await s.execute(select(GstFiling).where(GstFiling.case_id == case_id, GstFiling.return_type == "GSTR1"))).scalars():
            for b in g.payload.get("b2b", []):
                for i in b["inv"]:
                    if i["inum"] == t.gst_invoice_ref:
                        invoice = {"inum": i["inum"], "idt": i["idt"], "val": i["val"], "ctin": b["ctin"], "buyer": b.get("x_trdnm"), "period": g.period}
    return {**out, "txn_id": txn_id, "category_probs": t.category_probs, "gst_invoice": invoice}


@app.get(f"{api}/cases/{{case_id}}/network")
async def get_network(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    r = await _result_or_409(s, case_id)
    return r.graph


@app.get(f"{api}/cases/{{case_id}}/anomalies")
async def get_anomalies(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    return (await _result_or_409(s, case_id)).anomalies


@app.post(f"{api}/cases/{{case_id}}/stress-test")
async def stress_test(case_id: uuid.UUID, body: StressRequest, s: AsyncSession = Depends(get_session)) -> dict:
    r = await _result_or_409(s, case_id)
    c = await s.get(UnderwritingCase, case_id)
    return scoring.monte_carlo(r.mc_case, body.buyer_churn_pct, body.receivable_delay_days, body.rate_shock_bps,
                               requested_inr=body.requested_amount_inr or c.requested_amount_inr)


async def _passport_row(s: AsyncSession, case_id: uuid.UUID) -> CryptographicPassport:
    await _result_or_409(s, case_id)
    return (await s.execute(select(CryptographicPassport).where(CryptographicPassport.case_id == case_id))).scalar_one()


@app.get(f"{api}/cases/{{case_id}}/passport")
async def get_passport(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    return (await _passport_row(s, case_id)).passport


@app.get(f"{api}/cases/{{case_id}}/passport/data")
async def get_passport_data(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    """The exact leaf inputs (transactions, GST summaries) and metrics the passport commits to."""
    r = await _result_or_409(s, case_id)
    rows = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id))).scalars().all()
    g = (await s.execute(select(GstFiling).where(GstFiling.case_id == case_id))).scalars().all()
    g1 = [x.payload for x in g if x.return_type == "GSTR1"]
    g3 = [x.payload for x in g if x.return_type == "GSTR3B"]
    g2 = [x.payload for x in g if x.return_type == "GSTR2B"]
    return {"transactions": analysis.leaf_txns(list(rows)), "gst_summaries": analysis.gst_summaries(g1, g3, g2), "metrics": r.metrics}


@app.get(f"{api}/cases/{{case_id}}/passport/proof/{{txn_id}}")
async def get_proof(case_id: uuid.UUID, txn_id: str, s: AsyncSession = Depends(get_session)) -> dict:
    p = (await _passport_row(s, case_id)).passport
    idx = next((leaf["index"] for leaf in p["leaves"] if leaf["ref"] == txn_id), None)
    if idx is None:
        raise HTTPException(404, "Transaction is not a leaf of this passport")
    t = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id, BankTransaction.txn_id == txn_id))).scalar_one()
    leaf_data = crypto.txn_leaf_data(analysis.leaf_txns([t])[0])
    leaf = crypto.leaf_hash(leaf_data)
    proof = crypto.inclusion_proof([x["hash"] for x in p["leaves"]], idx)
    return {"txn_id": txn_id, "leaf_index": idx, "leaf_data": leaf_data, "leaf_hash": leaf, "proof": proof,
            "merkle_root": p["payload"]["merkle_root"], "verified": crypto.verify_proof(leaf, proof, p["payload"]["merkle_root"]),
            "signature": p["signature"], "public_key": p["public_key"]}


@app.post(f"{api}/verify")
async def verify(body: VerifyRequest) -> dict:
    return crypto.verify(body.passport, body.transactions, body.gst_summaries, body.metrics)


@app.get(f"{api}/cases/{{case_id}}/credit-memo", response_model=None)
async def get_credit_memo(case_id: uuid.UUID, format: str = "json", s: AsyncSession = Depends(get_session)) -> dict | PlainTextResponse:
    r = await _result_or_409(s, case_id)
    c = await s.get(UnderwritingCase, case_id)
    e = await s.get(MsmeEntity, c.entity_id)
    p = (await _passport_row(s, case_id)).passport
    memo = credit_memo.build(c, e, r, p)
    return PlainTextResponse(credit_memo.to_markdown(memo), media_type="text/markdown") if format == "md" else memo


@app.get(f"{api}/cases/{{case_id}}/trajectory")
async def get_trajectory(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    r = await _result_or_409(s, case_id)
    steps = r.trajectory or []
    return {"steps": steps, "agents": len(steps), "total_ms": round(sum(x["duration_ms"] for x in steps), 1), "model_version": r.model_version}


@app.get(f"{api}/cases/{{case_id}}/decisions")
async def get_decisions(case_id: uuid.UUID, s: AsyncSession = Depends(get_session)) -> dict:
    await _case_or_404(s, case_id)
    evs = await audit.case_events(case_id)
    return {"state": audit.decision_state(evs), "events": [audit.ev_json(e) for e in evs]}


@app.post(f"{api}/cases/{{case_id}}/decisions/check")
async def check_decision(case_id: uuid.UUID, body: DecisionRequest, s: AsyncSession = Depends(get_session)) -> dict:
    """Dry run of the workflow rules, so the UI can explain a refusal before submitting."""
    await _result_or_409(s, case_id)
    err = audit.validate(body.action, body.role, body.actor, body.reason, audit.decision_state(await audit.case_events(case_id)))
    return {"allowed": err is None, "error": err}


@app.post(f"{api}/cases/{{case_id}}/decisions")
async def post_decision(case_id: uuid.UUID, body: DecisionRequest, s: AsyncSession = Depends(get_session)) -> dict:
    await _result_or_409(s, case_id)
    state = audit.decision_state(await audit.case_events(case_id))
    err = audit.validate(body.action, body.role, body.actor, body.reason, state)
    if err:
        raise HTTPException(422, err)
    await audit.record(case_id, body.actor.strip(), body.role, body.action, {"amount_inr": body.amount_inr, "reason": body.reason.strip()})
    evs = await audit.case_events(case_id)
    return {"state": audit.decision_state(evs), "events": [audit.ev_json(e) for e in evs]}


@app.get(f"{api}/audit")
async def get_audit(limit: int = 200) -> dict:
    from sqlalchemy import select as _sel

    from backend.app.db.models import AuditEvent
    from backend.app.db.session import SessionLocal
    async with SessionLocal() as s2:
        rows = list((await s2.execute(_sel(AuditEvent).order_by(AuditEvent.seq.desc()).limit(min(limit, 1000)))).scalars())
    return {"chain": await audit.verify_chain(), "events": [audit.ev_json(e) for e in rows]}


@app.get(f"{api}/portfolio")
async def portfolio(s: AsyncSession = Depends(get_session)) -> dict:
    rows = (await s.execute(select(UnderwritingCase, MsmeEntity, UnderwritingResult).join(MsmeEntity).join(UnderwritingResult, UnderwritingResult.case_id == UnderwritingCase.id))).all()
    out = []
    for c, e, r in rows:
        m = r.metrics
        state = audit.decision_state(await audit.case_events(c.id))
        out.append({"case_id": str(c.id), "name": e.name, "sector": e.sector, "city": e.city, "score": r.score, "ews_band": r.ews_band,
                    "ews_reasons": m["ews_reasons"], "p_stress_12m": m["p_stress_12m"], "adjusted_dscr": m["adjusted_dscr"],
                    "true_operating_revenue_monthly_inr": m["true_operating_revenue_monthly_inr"], "document_integrity_score": m["document_integrity_score"],
                    "circular_share": round(m["circular_credits_inr"] / max(m["gross_credits_inr"], 1), 4), "nach_bounces": m["nach_bounces"],
                    "safe_sanction_limit_inr": r.stress_baseline["safe_sanction_limit_inr"], "requested_amount_inr": c.requested_amount_inr,
                    "decision": state["status"], "analyzed_at": r.created_at.isoformat()})
    order = {"HIGH_STRESS": 0, "WATCHLIST": 1, "STABLE": 2}
    out.sort(key=lambda x: (order.get(x["ews_band"], 3), x["score"]))
    bands = {b: sum(1 for x in out if x["ews_band"] == b) for b in order}
    exposure = sum(x["requested_amount_inr"] for x in out)
    at_risk = sum(x["requested_amount_inr"] for x in out if x["ews_band"] != "STABLE")
    return {"borrowers": out, "count": len(out), "bands": bands, "requested_exposure_inr": exposure, "exposure_at_risk_inr": at_risk}


@app.get(f"{api}/readiness")
async def readiness() -> dict:
    from backend.app.services.readiness import register
    f = ART / "model_benchmarks.json"
    return register(json.loads(f.read_text()) if f.exists() else None)


@app.get(f"{api}/models/benchmarks")
async def benchmarks(s: AsyncSession = Depends(get_session)) -> dict:
    f = ART / "model_benchmarks.json"
    if not f.exists():
        raise HTTPException(404, "Models have not been trained")
    n_cases = (await s.execute(select(func.count()).select_from(UnderwritingCase))).scalar_one()
    return {**json.loads(f.read_text()), "cases_analyzed": n_cases}
