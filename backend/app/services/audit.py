"""Hash-chained, append-only audit log and the maker/checker credit-decision workflow."""
from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from backend.app.db.models import AuditEvent
from backend.app.db.session import SessionLocal
from backend.app.services.crypto import canonical, sha

GENESIS = "0" * 64
MAKER_ACTIONS = {"RECOMMEND_APPROVE", "RECOMMEND_DECLINE", "REFER"}
CHECKER_ACTIONS = {"APPROVE", "REJECT_RECOMMENDATION"}


def event_hash(prev: str, seq: int, case_id: str | None, actor: str, role: str, action: str, payload: dict) -> str:
    return sha(prev.encode() + canonical({"seq": seq, "case_id": case_id, "actor": actor, "role": role, "action": action, "payload": payload}))


async def record(case_id: uuid.UUID | None, actor: str, role: str, action: str, payload: dict, org_id: uuid.UUID | None = None) -> AuditEvent:
    for _ in range(5):  # retry if another writer took the same sequence number
        async with SessionLocal() as s:
            last = (await s.execute(select(AuditEvent).order_by(AuditEvent.seq.desc()).limit(1))).scalar_one_or_none()
            seq = (last.seq + 1) if last else 1
            prev = last.hash if last else GENESIS
            cid = str(case_id) if case_id else None
            ev = AuditEvent(seq=seq, case_id=case_id, org_id=org_id, actor=actor, role=role, action=action, payload=payload, prev_hash=prev,
                            hash=event_hash(prev, seq, cid, actor, role, action, payload))
            s.add(ev)
            try:
                await s.commit()
                return ev
            except IntegrityError:
                await s.rollback()
    raise RuntimeError("could not append audit event")


async def verify_chain() -> dict:
    async with SessionLocal() as s:
        rows = list((await s.execute(select(AuditEvent).order_by(AuditEvent.seq))).scalars())
    prev = GENESIS
    for r in rows:
        expect = event_hash(prev, r.seq, str(r.case_id) if r.case_id else None, r.actor, r.role, r.action, r.payload)
        if r.prev_hash != prev or r.hash != expect:
            return {"valid": False, "events": len(rows), "broken_at_seq": r.seq}
        prev = r.hash
    return {"valid": True, "events": len(rows), "broken_at_seq": None, "head": prev}


def ev_json(e: AuditEvent) -> dict:
    return {"seq": e.seq, "case_id": str(e.case_id) if e.case_id else None, "actor": e.actor, "role": e.role, "action": e.action,
            "payload": e.payload, "hash": e.hash, "prev_hash": e.prev_hash, "created_at": e.created_at.isoformat()}


def decision_state(events: list[AuditEvent]) -> dict:
    """Current decision derived from the case's events (maker recommends, a different checker decides)."""
    pending, final = None, None
    for e in events:
        if e.action in MAKER_ACTIONS:
            pending, final = e, None
        elif e.action == "APPROVE" and pending is not None:
            rec = pending.action
            final = {"status": "APPROVED" if rec == "RECOMMEND_APPROVE" else ("DECLINED" if rec == "RECOMMEND_DECLINE" else "REFERRED"),
                     "maker": pending.actor, "checker": e.actor, "amount_inr": pending.payload.get("amount_inr"), "reason": pending.payload.get("reason")}
            pending = None
        elif e.action == "REJECT_RECOMMENDATION" and pending is not None:
            pending = None
            final = {"status": "RETURNED_TO_MAKER", "checker": e.actor, "reason": e.payload.get("reason")}
    if pending is not None:
        return {"status": "PENDING_CHECKER", "recommendation": pending.action, "maker": pending.actor, "maker_id": pending.payload.get("actor_id"),
                "amount_inr": pending.payload.get("amount_inr"), "reason": pending.payload.get("reason")}
    return final or {"status": "NO_DECISION"}


async def case_events(case_id: uuid.UUID) -> list[AuditEvent]:
    async with SessionLocal() as s:
        return list((await s.execute(select(AuditEvent).where(AuditEvent.case_id == case_id).order_by(AuditEvent.seq))).scalars())


def validate(action: str, user, reason: str, state: dict) -> str | None:
    """Return an error message, or None if the signed-in user may take this action now."""
    if action in MAKER_ACTIONS and user.role not in ("ADMIN", "MAKER"):
        return "Your role cannot make recommendations. Ask a maker or an admin."
    if action in CHECKER_ACTIONS and user.role not in ("ADMIN", "CHECKER"):
        return "Your role cannot confirm decisions. Ask a checker or an admin."
    if action in ("RECOMMEND_DECLINE", "REFER", "REJECT_RECOMMENDATION") and len(reason.strip()) < 10:
        return "Give a reason of at least 10 characters (it goes on the adverse-action record)."
    if action in MAKER_ACTIONS and state["status"] == "PENDING_CHECKER":
        return "A recommendation is already waiting for a checker."
    if action in CHECKER_ACTIONS:
        if state["status"] != "PENDING_CHECKER":
            return "There is no pending recommendation to check."
        if state.get("maker_id") == str(user.id):
            return "You made this recommendation. A different person must check it (four-eyes rule)."
    return None


async def count() -> int:
    async with SessionLocal() as s:
        return (await s.execute(select(func.count()).select_from(AuditEvent))).scalar_one()
