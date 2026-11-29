"""FastAPI application. All numbers returned come from persisted pipeline output."""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import uuid
from pathlib import Path

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.api.schemas import DecisionRequest, DemoRequest, InviteRequest, LoginRequest, SignupRequest, StressRequest, VerifyRequest
from backend.app.config import CORS_ORIGINS, REDIS_URL, USE_QUEUE
from backend.app.db.models import Organization, Session, User, BankTransaction, CryptographicPassport, GstFiling, MsmeEntity, UnderwritingCase, UnderwritingResult
from backend.app.db.session import get_session
from backend.app.ml import scoring
from backend.app.services import analysis, audit, credit_memo, crypto, demo
from backend.app.services.auth import (ROLES, check_password, cookie_args, current_user, hash_password, new_session, rate_limit,
                                       require_admin, token_hash, user_by_email)

ROOT = Path(__file__).resolve().parents[3]
SAMPLES = ROOT / "backend" / "sample_bundles"
ART = ROOT / "backend" / "artifacts"

app = FastAPI(title="Countersign API", version="2.0.0",
              description="MSME cash-flow forensics, GST-bank reconciliation and co-lending underwriting (synthetic data).")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])
api = "/api/v1"
MAX_UPLOAD_BYTES = 20_000_000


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


async def _case_or_404(s: AsyncSession, case_id: uuid.UUID, user: User) -> UnderwritingCase:
    c = await s.get(UnderwritingCase, case_id)
    # Another organization's case is reported as missing, so case IDs cannot be probed across tenants.
    if c is None or c.org_id != user.org_id:
        raise HTTPException(404, "Case not found")
    return c


async def _result_or_409(s: AsyncSession, case_id: uuid.UUID, user: User) -> UnderwritingResult:
    await _case_or_404(s, case_id, user)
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


async def _not_sandbox(s: AsyncSession, user: User) -> None:
    org = await s.get(Organization, user.org_id)
    if org is not None and org.kind != "lender":
        raise HTTPException(403, "The demo workspace cannot analyze new files or add people. Create a lender workspace to use your own.")


async def _create_case(s: AsyncSession, meta: dict, folder_src: Path | None, uploads: dict[str, bytes] | None, requested: float, key: str | None, user: User) -> UnderwritingCase:
    pan = meta.get("pan") or ""
    e = MsmeEntity(name=meta["name"], gstin=meta.get("gstin"), pan_masked=(pan[:2] + "XXXX" + pan[-4:]) if len(pan) == 10 else None,
                   constitution=meta.get("constitution"), sector=meta.get("sector"), city=meta.get("city"))
    s.add(e)
    await s.flush()
    c = UnderwritingCase(entity_id=e.id, bundle_key=key, requested_amount_inr=requested, org_id=user.org_id, created_by=user.id)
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
async def create_demo_case(bundle_key: str, bg: BackgroundTasks, body: DemoRequest | None = None, s: AsyncSession = Depends(get_session),
                           user: User = Depends(current_user)) -> dict:
    src = SAMPLES / bundle_key
    if not (src / "bundle_meta.json").exists():
        raise HTTPException(404, f"Unknown demo bundle '{bundle_key}'")
    meta = json.loads((src / "bundle_meta.json").read_text())
    await _not_sandbox(s, user)
    c = await _create_case(s, meta, src, None, (body or DemoRequest()).requested_amount_inr, bundle_key, user)
    mode = await _enqueue(c.id, bg)
    return {"id": str(c.id), "status": c.status, "execution": mode}


@app.post(f"{api}/cases/upload", status_code=202)
async def upload_case(bg: BackgroundTasks, name: str = Form(...), gstin: str = Form(""), city: str = Form(""), sector: str = Form(""),
                      requested_amount_inr: float = Form(2_000_000), bank_statement: UploadFile = File(...),
                      bank_pdf: UploadFile | None = File(None), gstr1: UploadFile = File(...), gstr3b: UploadFile = File(...),
                      gstr2b: UploadFile = File(...), s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    await _not_sandbox(s, user)
    if not 0 < requested_amount_inr <= 50_000_000:
        raise HTTPException(422, "Requested amount must be between ₹1 and ₹5 crore.")

    async def read_capped(f: UploadFile, label: str) -> bytes:
        raw = await f.read(MAX_UPLOAD_BYTES + 1)
        if len(raw) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, f"{label} is larger than {MAX_UPLOAD_BYTES // 1_000_000} MB.")
        if not raw:
            raise HTTPException(422, f"{label} is empty.")
        return raw

    up: dict[str, bytes] = {}
    bank_raw = await read_capped(bank_statement, "Bank statement")
    if (bank_statement.filename or "").lower().endswith(".csv"):
        up["bank_statement.csv"] = bank_raw
    else:
        try:
            json.loads(bank_raw)["Account"]["Transactions"]
        except (ValueError, KeyError) as exc:
            raise HTTPException(422, "Bank statement must be a ReBIT AA deposit JSON or the Countersign CSV layout") from exc
        up["aa_fip_deposit.json"] = bank_raw
    if bank_pdf is not None:
        up["bank_statement.pdf"] = await read_capped(bank_pdf, "Statement PDF")
    for key, f in (("gstr1.json", gstr1), ("gstr3b.json", gstr3b), ("gstr2b.json", gstr2b)):
        raw = await read_capped(f, key)
        try:
            json.loads(raw)
        except ValueError as exc:
            raise HTTPException(422, f"{key} is not valid JSON") from exc
        up[key] = raw
    c = await _create_case(s, {"name": name.strip()[:200], "gstin": gstin.strip()[:15] or None, "city": city[:80], "sector": sector[:80], "constitution": None},
                           None, up, requested_amount_inr, None, user)
    mode = await _enqueue(c.id, bg)
    return {"id": str(c.id), "status": c.status, "execution": mode}


@app.get(f"{api}/cases")
async def list_cases(s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> list[dict]:
    rows = (await s.execute(select(UnderwritingCase, MsmeEntity).join(MsmeEntity).where(UnderwritingCase.org_id == user.org_id)
                            .order_by(UnderwritingCase.created_at.desc()).limit(100))).all()
    ids = [c.id for c, _ in rows]
    res = {r.case_id: r for r in (await s.execute(select(UnderwritingResult).where(UnderwritingResult.case_id.in_(ids)))).scalars()} if ids else {}
    return [_case_json(c, e, res.get(c.id)) for c, e in rows]


@app.get(f"{api}/cases/{{case_id}}")
async def get_case(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    c = await _case_or_404(s, case_id, user)
    e = await s.get(MsmeEntity, c.entity_id)
    r = (await s.execute(select(UnderwritingResult).where(UnderwritingResult.case_id == case_id))).scalar_one_or_none()
    return _case_json(c, e, r)


@app.get(f"{api}/cases/{{case_id}}/result")
async def get_result(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    r = await _result_or_409(s, case_id, user)
    return {"metrics": r.metrics, "forecast": r.forecast, "shap": r.shap, "anomalies": {k: v for k, v in r.anomalies.items() if k != "daily"},
            "reconciliation": r.reconciliation, "pdf_forensics": r.pdf_forensics, "stress_baseline": r.stress_baseline,
            "model_version": r.model_version, "score": r.score, "ews_band": r.ews_band}


@app.get(f"{api}/cases/{{case_id}}/transactions")
async def get_transactions(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    await _result_or_409(s, case_id, user)
    rows = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id).order_by(BankTransaction.seq))).scalars().all()
    return {"count": len(rows), "transactions": [
        {"seq": t.seq, "txn_id": t.txn_id, "ts": t.ts.isoformat(), "type": t.type, "mode": t.mode, "channel": t.channel, "amount": t.amount,
         "balance": t.balance, "narration": t.narration, "reference": t.reference, "counterparty": t.counterparty, "category": t.category,
         "category_confidence": round(t.category_confidence, 4), "category_probs": t.category_probs, "features": t.features,
         "is_circular": t.is_circular, "anomaly_score": t.anomaly_score, "gst_invoice_ref": t.gst_invoice_ref} for t in rows]}


@app.get(f"{api}/cases/{{case_id}}/transactions/{{txn_id}}/explain")
async def explain_txn(case_id: uuid.UUID, txn_id: str, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    import asyncio

    from backend.app.ml.categorizer import explain_row
    from backend.app.ml.pipeline import models
    await _result_or_409(s, case_id, user)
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
async def get_network(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    r = await _result_or_409(s, case_id, user)
    return r.graph


@app.get(f"{api}/cases/{{case_id}}/anomalies")
async def get_anomalies(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    return (await _result_or_409(s, case_id, user)).anomalies


@app.post(f"{api}/cases/{{case_id}}/stress-test")
async def stress_test(case_id: uuid.UUID, body: StressRequest, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    r = await _result_or_409(s, case_id, user)
    c = await s.get(UnderwritingCase, case_id)
    return scoring.monte_carlo(r.mc_case, body.buyer_churn_pct, body.receivable_delay_days, body.rate_shock_bps,
                               requested_inr=body.requested_amount_inr or c.requested_amount_inr)


async def _passport_row(s: AsyncSession, case_id: uuid.UUID, user: User) -> CryptographicPassport:
    await _result_or_409(s, case_id, user)
    return (await s.execute(select(CryptographicPassport).where(CryptographicPassport.case_id == case_id))).scalar_one()


@app.get(f"{api}/cases/{{case_id}}/passport")
async def get_passport(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    return (await _passport_row(s, case_id, user)).passport


@app.get(f"{api}/cases/{{case_id}}/passport/data")
async def get_passport_data(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    """The exact leaf inputs (transactions, GST summaries) and metrics the passport commits to."""
    r = await _result_or_409(s, case_id, user)
    rows = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == case_id))).scalars().all()
    g = (await s.execute(select(GstFiling).where(GstFiling.case_id == case_id))).scalars().all()
    g1 = [x.payload for x in g if x.return_type == "GSTR1"]
    g3 = [x.payload for x in g if x.return_type == "GSTR3B"]
    g2 = [x.payload for x in g if x.return_type == "GSTR2B"]
    return {"transactions": analysis.leaf_txns(list(rows)), "gst_summaries": analysis.gst_summaries(g1, g3, g2), "metrics": r.metrics}


@app.get(f"{api}/cases/{{case_id}}/passport/proof/{{txn_id}}")
async def get_proof(case_id: uuid.UUID, txn_id: str, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    p = (await _passport_row(s, case_id, user)).passport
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
async def get_credit_memo(case_id: uuid.UUID, format: str = "json", s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict | PlainTextResponse:
    r = await _result_or_409(s, case_id, user)
    c = await s.get(UnderwritingCase, case_id)
    e = await s.get(MsmeEntity, c.entity_id)
    p = (await _passport_row(s, case_id, user)).passport
    memo = credit_memo.build(c, e, r, p)
    return PlainTextResponse(credit_memo.to_markdown(memo), media_type="text/markdown") if format == "md" else memo


@app.get(f"{api}/cases/{{case_id}}/trajectory")
async def get_trajectory(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    r = await _result_or_409(s, case_id, user)
    steps = r.trajectory or []
    return {"steps": steps, "agents": len(steps), "total_ms": round(sum(x["duration_ms"] for x in steps), 1), "model_version": r.model_version}


def _decisions_json(evs: list, user: User) -> dict:
    return {"state": audit.decision_state(evs), "events": [audit.ev_json(e) for e in evs],
            "you": {"name": user.name, "role": user.role, "can_make": user.role in ("ADMIN", "MAKER"), "can_check": user.role in ("ADMIN", "CHECKER")}}


@app.get(f"{api}/cases/{{case_id}}/decisions")
async def get_decisions(case_id: uuid.UUID, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    await _case_or_404(s, case_id, user)
    evs = await audit.case_events(case_id)
    return _decisions_json(evs, user)


@app.post(f"{api}/cases/{{case_id}}/decisions/check")
async def check_decision(case_id: uuid.UUID, body: DecisionRequest, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    """Dry run of the workflow rules, so the UI can explain a refusal before submitting."""
    await _result_or_409(s, case_id, user)
    err = audit.validate(body.action, user, body.reason, audit.decision_state(await audit.case_events(case_id)))
    return {"allowed": err is None, "error": err}


@app.post(f"{api}/cases/{{case_id}}/decisions")
async def post_decision(case_id: uuid.UUID, body: DecisionRequest, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    """The actor is always the signed-in user; the client cannot choose who it acts as. Decisions on one case are
    serialized (row lock + process lock) so two people cannot both act on the same pending recommendation."""
    await _result_or_409(s, case_id, user)
    async with _case_lock(case_id):
        # FOR NO KEY UPDATE: serializes deciders on this case but does not block the audit insert's foreign-key check
        await s.execute(select(UnderwritingCase.id).where(UnderwritingCase.id == case_id).with_for_update(key_share=True))
        return await _decide_locked(s, case_id, body, user)


_locks: dict[uuid.UUID, asyncio.Lock] = {}


def _case_lock(case_id: uuid.UUID) -> asyncio.Lock:
    return _locks.setdefault(case_id, asyncio.Lock())


async def _decide_locked(s: AsyncSession, case_id: uuid.UUID, body: DecisionRequest, user: User) -> dict:
    err = audit.validate(body.action, user, body.reason, audit.decision_state(await audit.case_events(case_id)))
    if err:
        raise HTTPException(422, err)
    role = "CHECKER" if body.action in audit.CHECKER_ACTIONS else "MAKER"
    await audit.record(case_id, user.name, role, body.action, {"amount_inr": body.amount_inr, "reason": body.reason.strip(), "actor_id": str(user.id)}, org_id=user.org_id)
    out = _decisions_json(await audit.case_events(case_id), user)
    await s.commit()  # releases the row lock
    return out


@app.get(f"{api}/audit")
async def get_audit(limit: int = 200, s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    from backend.app.db.models import AuditEvent
    rows = list((await s.execute(select(AuditEvent).where(AuditEvent.org_id == user.org_id).order_by(AuditEvent.seq.desc()).limit(min(max(limit, 1), 1000)))).scalars())
    return {"chain": await audit.verify_chain(), "events": [audit.ev_json(e) for e in rows]}


@app.get(f"{api}/portfolio")
async def portfolio(s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    rows = (await s.execute(select(UnderwritingCase, MsmeEntity, UnderwritingResult).join(MsmeEntity)
                            .join(UnderwritingResult, UnderwritingResult.case_id == UnderwritingCase.id)
                            .where(UnderwritingCase.org_id == user.org_id))).all()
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


# ---------------- public showcase (demo workspace only; synthetic data)

DEMO_ENABLED = os.environ.get("KS_DEMO_ENABLED", "1") == "1"


@app.on_event("startup")
async def _seed_on_start() -> None:
    """Single-container hosting (KS_SEED_ON_START=1): build the synthetic demo in the background after the server is up,
    inside this process, so a 512 MB host never runs two copies of the models at once."""
    if os.environ.get("KS_SEED_ON_START") == "1" and DEMO_ENABLED:
        import asyncio as _a

        from backend.scripts.seed_demo import main as seed
        _a.get_running_loop().create_task(seed())


async def _demo_org(s: AsyncSession) -> Organization | None:
    return await demo.template_org(s)


@app.get(f"{api}/showcase")
async def showcase(s: AsyncSession = Depends(get_session)) -> dict:
    """Public data for the marketing site, read only from the synthetic demo workspace."""
    org = await _demo_org(s)
    if org is None:
        return {"available": False}
    rows = (await s.execute(select(UnderwritingCase, MsmeEntity, UnderwritingResult).join(MsmeEntity)
                            .join(UnderwritingResult, UnderwritingResult.case_id == UnderwritingCase.id).where(UnderwritingCase.org_id == org.id))).all()
    if not rows:
        return {"available": False}
    files = []
    for c, e, r in rows:
        m = r.metrics
        files.append({"key": c.bundle_key, "name": e.name, "city": e.city, "score": r.score, "band": r.ews_band,
                      "integrity": m["document_integrity_score"], "nach_bounces": m["nach_bounces"], "adjusted_dscr": m["adjusted_dscr"],
                      "circular_credits_inr": m["circular_credits_inr"], "gross_credits_inr": m["gross_credits_inr"],
                      "itc_mismatch_pct": r.reconciliation.get("itc_mismatch_pct"), "loop": (r.graph.get("cycles") or [None])[0],
                      "loops": r.graph.get("cycle_count", 0), "period": [m["period_start"], m["period_end"]],
                      "agents_seconds": round(sum(x["duration_ms"] for x in (r.trajectory or [])) / 1000, 2),
                      "true_revenue_inr": m["true_operating_revenue_inr"], "emi_monthly_inr": m["detected_emi_monthly_inr"],
                      "drawings_monthly_inr": m["personal_drawings_monthly_inr"]})
    focus_case, focus_entity, focus_result = max(rows, key=lambda x: x[2].metrics["circular_credits_inr"] / max(x[2].metrics["gross_credits_inr"], 1))
    txns = (await s.execute(select(BankTransaction).where(BankTransaction.case_id == focus_case.id).order_by(BankTransaction.seq))).scalars().all()
    pp = (await s.execute(select(CryptographicPassport).where(CryptographicPassport.case_id == focus_case.id))).scalar_one()
    bench = json.loads((ART / "model_benchmarks.json").read_text()) if (ART / "model_benchmarks.json").exists() else {}
    return {"available": True, "demo_login": DEMO_ENABLED, "files": files,
            "focus": {"key": focus_case.bundle_key, "name": focus_entity.name,
                      "loops": [{"path": c["path"], "occurrences": c["occurrences"], "total_inr": c["total_inr"], "hours": min((leg["hours"] for leg in c.get("legs", [])), default=None)}
                                for c in sorted(focus_result.graph.get("cycles") or [], key=lambda c: -c["total_inr"])[:5]],
                      "points": [[t.ts.isoformat(), float(t.amount), t.category] for t in txns],
                      "passport": {"merkle_root": pp.merkle_root, "signature": pp.signature, "leaf_count": pp.passport["leaf_count"], "model_version": pp.model_version}},
            "metrics": {"macro_f1": bench.get("categorizer", {}).get("test", {}).get("macro_f1"),
                        "circular_recall": bench.get("categorizer", {}).get("test", {}).get("per_class_recall", {}).get("CIRCULAR_SELF_TRANSFER"),
                        "tampered_max_score": bench.get("pdf_forensics", {}).get("tampered_max_score"), "tampered_n": bench.get("pdf_forensics", {}).get("tampered_n"),
                        "score_cv_auc": bench.get("score_model", {}).get("groupcv_entity_roc_auc")}}


@app.post(f"{api}/auth/demo")
async def demo_login(request: Request, response: Response, role: str = "MAKER", s: AsyncSession = Depends(get_session)) -> dict:
    """Signs the visitor into their own private copy of the synthetic demo workspace (created on first use, kept for
    24 h). Asking for the other role inside the same copy switches between its maker and checker. KS_DEMO_ENABLED=0 disables it."""
    if not DEMO_ENABLED:
        raise HTTPException(404, "The demo workspace is not available on this server.")
    want = "CHECKER" if role == "CHECKER" else "MAKER"
    current = None
    tok = request.cookies.get("ks_session")
    if tok:
        row = await s.get(Session, token_hash(tok))
        u0 = await s.get(User, row.user_id) if row else None
        org0 = await s.get(Organization, u0.org_id) if u0 else None
        if org0 is not None and org0.kind == demo.SANDBOX:
            current = org0
    if current is None:
        rate_limit(request, "demo", 10, 600)  # each new sandbox copies four cases; cap creation per IP
        await demo.purge_expired(s)
        try:
            current, users = await demo.create_sandbox(s)
        except LookupError as exc:
            raise HTTPException(503, "The demo workspace has not been set up. Run backend/scripts/seed_demo.py.") from exc
    else:
        users = await demo.sandbox_users(s, current.id)
    u = users[want]
    response.set_cookie(value=await new_session(s, u), **cookie_args())
    return _user_json(u, current)


# ---------------- authentication and team

@app.post(f"{api}/auth/signup", status_code=201)
async def signup(body: SignupRequest, request: Request, response: Response, s: AsyncSession = Depends(get_session)) -> dict:
    """Creates a lender workspace and its first admin."""
    rate_limit(request, "signup", 5, 3600)
    if await user_by_email(s, body.email):
        raise HTTPException(409, "An account with this email already exists. Sign in instead.")
    org = Organization(name=body.org_name.strip())
    s.add(org)
    await s.flush()
    u = User(org_id=org.id, email=body.email.strip().lower(), name=body.name.strip(), role="ADMIN", password_hash=hash_password(body.password))
    s.add(u)
    await s.commit()
    response.set_cookie(value=await new_session(s, u), **cookie_args())
    return _user_json(u, org)


@app.post(f"{api}/auth/login")
async def login(body: LoginRequest, request: Request, response: Response, s: AsyncSession = Depends(get_session)) -> dict:
    rate_limit(request, f"login:{body.email.lower()}", 10, 300)
    u = await user_by_email(s, body.email)
    if u is None or not check_password(body.password, u.password_hash):
        raise HTTPException(401, "Email or password is incorrect.")
    response.set_cookie(value=await new_session(s, u), **cookie_args())
    return _user_json(u, await s.get(Organization, u.org_id))


@app.post(f"{api}/auth/logout")
async def logout(request: Request, response: Response, s: AsyncSession = Depends(get_session)) -> dict:
    tok = request.cookies.get("ks_session")
    if tok:
        row = await s.get(Session, token_hash(tok))
        if row:
            await s.delete(row)
            await s.commit()
    response.delete_cookie("ks_session", path="/")
    return {"ok": True}


@app.get(f"{api}/auth/me")
async def me(s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> dict:
    return _user_json(user, await s.get(Organization, user.org_id))


@app.get(f"{api}/team")
async def team(s: AsyncSession = Depends(get_session), user: User = Depends(current_user)) -> list[dict]:
    rows = (await s.execute(select(User).where(User.org_id == user.org_id).order_by(User.created_at))).scalars()
    return [{"id": str(u.id), "name": u.name, "email": u.email, "role": u.role} for u in rows]


@app.post(f"{api}/team", status_code=201)
async def invite(body: InviteRequest, s: AsyncSession = Depends(get_session), admin: User = Depends(require_admin)) -> dict:
    """Admin adds a colleague with a one-time password they change on first use (password change is backlog)."""
    await _not_sandbox(s, admin)
    if body.role not in ROLES:
        raise HTTPException(422, "Role must be ADMIN, MAKER or CHECKER.")
    if await user_by_email(s, body.email):
        raise HTTPException(409, "That email already has an account.")
    u = User(org_id=admin.org_id, email=body.email.strip().lower(), name=body.name.strip(), role=body.role, password_hash=hash_password(body.password))
    s.add(u)
    await s.commit()
    return {"id": str(u.id), "name": u.name, "email": u.email, "role": u.role}


def _user_json(u: User, org: Organization | None) -> dict:
    return {"id": str(u.id), "name": u.name, "email": u.email, "role": u.role, "org": {"id": str(u.org_id), "name": org.name if org else "", "kind": org.kind if org else "lender"}}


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
    return json.loads(f.read_text())
