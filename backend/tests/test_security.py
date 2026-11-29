"""Adversarial tests: tenant isolation on every case endpoint, sessions, roles, four-eyes bypasses, concurrent
decisions, demo-sandbox isolation, upload abuse, and money precision. Every request here is expected to FAIL safely
unless the test says otherwise."""
from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, update

from backend.tests.conftest import _run_demo

CASE_GETS = ["", "/result", "/transactions", "/network", "/anomalies", "/passport", "/passport/data", "/credit-memo", "/trajectory", "/decisions"]


def _reset_limits() -> None:
    from backend.app.services import auth
    auth._hits.clear()


async def _new_client(org: str, email: str, pw: str = "long-enough-pass") -> AsyncClient:
    from backend.app.api.main import app
    _reset_limits()
    c = AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=600)
    r = await c.post("/api/v1/auth/signup", json={"org_name": org, "name": email.split("@")[0], "email": email, "password": pw})
    assert r.status_code == 201, r.text
    return c


async def _anon() -> AsyncClient:
    from backend.app.api.main import app
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=600)


@pytest.mark.asyncio
async def test_every_case_endpoint_is_tenant_scoped(client, other_org_client, cases):
    cid = cases["circular_trading_textile"]
    txn = (await client.get(f"/api/v1/cases/{cid}/transactions")).json()["transactions"][0]["txn_id"]
    paths = [f"/api/v1/cases/{cid}{p}" for p in CASE_GETS] + [f"/api/v1/cases/{cid}/transactions/{txn}/explain", f"/api/v1/cases/{cid}/passport/proof/{txn}"]
    for p in paths:
        assert (await client.get(p)).status_code == 200, p
        assert (await other_org_client.get(p)).status_code == 404, p  # 404, not 403: existence is not confirmed
    posts = [(f"/api/v1/cases/{cid}/stress-test", {"buyer_churn_pct": 10}), (f"/api/v1/cases/{cid}/decisions", {"action": "RECOMMEND_APPROVE"}),
             (f"/api/v1/cases/{cid}/decisions/check", {"action": "RECOMMEND_APPROVE"})]
    for p, body in posts:
        assert (await other_org_client.post(p, json=body)).status_code == 404, p
    # a random UUID behaves exactly like another tenant's case
    assert (await other_org_client.get(f"/api/v1/cases/{uuid.uuid4()}")).status_code == 404
    lst = (await other_org_client.get("/api/v1/cases")).json()
    assert cid not in {c["id"] for c in lst}
    assert all(e.get("case_id") != cid for e in (await other_org_client.get("/api/v1/audit")).json()["events"])


@pytest.mark.asyncio
async def test_unauthenticated_and_forged_sessions_are_rejected(cases):
    cid = cases["healthy_precision_components"]
    anon = await _anon()
    for p in [f"/api/v1/cases/{cid}{x}" for x in CASE_GETS] + ["/api/v1/cases", "/api/v1/portfolio", "/api/v1/audit", "/api/v1/team", "/api/v1/auth/me"]:
        assert (await anon.get(p)).status_code == 401, p
    anon.cookies.set("ks_session", "forged-token-value")
    assert (await anon.get("/api/v1/auth/me")).status_code == 401
    await anon.aclose()


@pytest.mark.asyncio
async def test_logout_revokes_and_expiry_is_enforced():
    from backend.app.db.models import Session
    from backend.app.db.session import SessionLocal
    c = await _new_client("Expiry NBFC", "exp@test.example")
    tok = c.cookies.get("ks_session")
    assert (await c.get("/api/v1/auth/me")).status_code == 200
    # expiry: push this session into the past
    from backend.app.services.auth import token_hash
    async with SessionLocal() as s:
        await s.execute(update(Session).where(Session.token_hash == token_hash(tok)).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
        await s.commit()
    assert (await c.get("/api/v1/auth/me")).status_code == 401
    # revocation: a fresh login, then logout; the old cookie value must stop working
    _reset_limits()
    assert (await c.post("/api/v1/auth/login", json={"email": "exp@test.example", "password": "long-enough-pass"})).status_code == 200
    tok2 = c.cookies.get("ks_session")
    assert (await c.post("/api/v1/auth/logout")).status_code == 200
    replay = await _anon()
    replay.cookies.set("ks_session", tok2)
    assert (await replay.get("/api/v1/auth/me")).status_code == 401
    await replay.aclose()
    await c.aclose()


@pytest.mark.asyncio
async def test_roles_cannot_escalate_and_four_eyes_cannot_be_bypassed():
    admin = await _new_client("Roles NBFC", "admin@roles.example")
    for name, role in (("mk", "MAKER"), ("ck", "CHECKER"), ("ck2", "CHECKER")):
        r = await admin.post("/api/v1/team", json={"name": name, "email": f"{name}@roles.example", "role": role, "password": "long-enough-pass"})
        assert r.status_code == 201, r.text
    cid = await _run_demo(admin, "healthy_precision_components")

    async def login(email: str) -> AsyncClient:
        c = await _anon()
        _reset_limits()
        assert (await c.post("/api/v1/auth/login", json={"email": email, "password": "long-enough-pass"})).status_code == 200
        return c
    mk, ck, ck2 = await login("mk@roles.example"), await login("ck@roles.example"), await login("ck2@roles.example")
    # a maker cannot add people or make themselves admin
    assert (await mk.post("/api/v1/team", json={"name": "x", "email": "x@roles.example", "role": "ADMIN", "password": "long-enough-pass"})).status_code == 403
    # the client cannot choose who it acts as: extra fields are ignored, the actor is the session's user
    r = await ck.post(f"/api/v1/cases/{cid}/decisions", json={"action": "APPROVE", "actor": "mk", "role": "MAKER"})
    assert r.status_code == 422  # nothing pending yet
    # a checker cannot recommend; a maker cannot confirm
    assert (await ck.post(f"/api/v1/cases/{cid}/decisions", json={"action": "RECOMMEND_APPROVE"})).status_code == 422
    assert (await mk.post(f"/api/v1/cases/{cid}/decisions", json={"action": "RECOMMEND_APPROVE", "amount_inr": 1500000})).status_code == 200
    assert (await mk.post(f"/api/v1/cases/{cid}/decisions", json={"action": "APPROVE"})).status_code == 422
    # a second recommendation cannot overwrite the pending one
    assert (await mk.post(f"/api/v1/cases/{cid}/decisions", json={"action": "RECOMMEND_DECLINE", "reason": "changed my mind entirely"})).status_code == 422
    # two checkers confirm at the same moment: exactly one wins
    r1, r2 = await asyncio.gather(ck.post(f"/api/v1/cases/{cid}/decisions", json={"action": "APPROVE"}), ck2.post(f"/api/v1/cases/{cid}/decisions", json={"action": "APPROVE"}))
    assert sorted([r1.status_code, r2.status_code]) == [200, 422], (r1.text, r2.text)
    st = (await admin.get(f"/api/v1/cases/{cid}/decisions")).json()
    assert st["state"]["status"] == "APPROVED"
    assert sum(1 for e in st["events"] if e["action"] == "APPROVE") == 1
    # a decided case cannot be confirmed again
    assert (await ck.post(f"/api/v1/cases/{cid}/decisions", json={"action": "APPROVE"})).status_code == 422
    # an admin who made the recommendation still cannot check it
    cid2 = await _run_demo(admin, "commingled_kirana_distributor")
    assert (await admin.post(f"/api/v1/cases/{cid2}/decisions", json={"action": "RECOMMEND_APPROVE"})).status_code == 200
    r = await admin.post(f"/api/v1/cases/{cid2}/decisions", json={"action": "APPROVE"})
    assert r.status_code == 422 and "four-eyes" in r.text
    for c in (mk, ck, ck2, admin):
        await c.aclose()


@pytest.mark.asyncio
async def test_demo_visitors_get_isolated_sandboxes():
    from backend.app.db.models import Organization
    from backend.app.db.session import SessionLocal
    # build a tiny template: one analyzed case in an org marked as the demo template
    owner = await _new_client("Template Source", "tpl@test.example")
    tcid = await _run_demo(owner, "circular_trading_textile")
    me = (await owner.get("/api/v1/auth/me")).json()
    async with SessionLocal() as s:
        await s.execute(update(Organization).where(Organization.id == uuid.UUID(me["org"]["id"])).values(kind="demo_template"))
        await s.commit()
    # someone signs up with the demo's name: it must not become the public showcase
    imp = await _new_client("Countersign Demo NBFC (synthetic)", "imposter@test.example")
    show = (await (await _anon()).get("/api/v1/showcase")).json()
    assert show["available"] and show["focus"]["key"] == "circular_trading_textile"
    await imp.aclose()

    a, b = await _anon(), await _anon()
    _reset_limits()
    ua = (await a.post("/api/v1/auth/demo")).json()
    ub = (await b.post("/api/v1/auth/demo")).json()
    assert ua["org"]["id"] != ub["org"]["id"] and ua["role"] == "MAKER"
    ca = (await a.get("/api/v1/cases")).json()
    cb = (await b.get("/api/v1/cases")).json()
    assert len(ca) == 1 and len(cb) == 1 and ca[0]["id"] != cb[0]["id"] != tcid
    # A's decision does not touch B's copy or the template
    assert (await a.post(f"/api/v1/cases/{ca[0]['id']}/decisions", json={"action": "RECOMMEND_APPROVE"})).status_code == 200
    assert (await b.get(f"/api/v1/cases/{cb[0]['id']}/decisions")).json()["state"]["status"] == "NO_DECISION"
    assert (await owner.get(f"/api/v1/cases/{tcid}/decisions")).json()["state"]["status"] == "NO_DECISION"
    # A cannot reach B's copy, and the copy's passport still verifies
    assert (await a.get(f"/api/v1/cases/{cb[0]['id']}")).status_code == 404
    pp = (await a.get(f"/api/v1/cases/{ca[0]['id']}/passport")).json()
    data = (await a.get(f"/api/v1/cases/{ca[0]['id']}/passport/data")).json()
    assert (await a.post("/api/v1/verify", json={"passport": pp, **data})).json()["valid"] is True
    # switching to the checker stays inside A's own copy, and four-eyes works there
    uc = (await a.post("/api/v1/auth/demo?role=CHECKER")).json()
    assert uc["org"]["id"] == ua["org"]["id"] and uc["role"] == "CHECKER"
    assert (await a.post(f"/api/v1/cases/{ca[0]['id']}/decisions", json={"action": "APPROVE"})).status_code == 200
    # sandboxes cannot burn compute or add people
    assert (await a.post("/api/v1/cases/demo/healthy_precision_components")).status_code == 403
    assert (await a.post("/api/v1/team", json={"name": "x", "email": "x@x.example", "role": "ADMIN", "password": "long-enough-pass"})).status_code == 403
    async with SessionLocal() as s:
        kinds = {o.kind for o in (await s.execute(select(Organization).where(Organization.id.in_([uuid.UUID(ua["org"]["id"]), uuid.UUID(ub["org"]["id"])])))).scalars()}
    assert kinds == {"demo_sandbox"}
    for c in (a, b, owner):
        await c.aclose()


@pytest.mark.asyncio
async def test_upload_abuse_is_rejected(client):
    from backend.app.api import main
    ok = b'{"gstin": "x"}'
    aa = b'{"Account": {"Transactions": {"Transaction": []}}}'
    def files(bank=aa, g1=ok):
        return {"bank_statement": ("aa.json", bank, "application/json"), "gstr1": ("g1.json", g1, "application/json"),
                "gstr3b": ("g3.json", ok, "application/json"), "gstr2b": ("g2.json", ok, "application/json")}
    r = await client.post("/api/v1/cases/upload", data={"name": "X", "requested_amount_inr": "0"}, files=files())
    assert r.status_code == 422
    r = await client.post("/api/v1/cases/upload", data={"name": "X", "requested_amount_inr": "600000000"}, files=files())
    assert r.status_code == 422
    assert (await client.post("/api/v1/cases/upload", data={"name": "X"}, files=files(bank=b""))).status_code == 422
    assert (await client.post("/api/v1/cases/upload", data={"name": "X"}, files=files(bank=b"<html>not json</html>"))).status_code == 422
    assert (await client.post("/api/v1/cases/upload", data={"name": "X"}, files=files(g1=b"{not json"))).status_code == 422
    big = b"{" + b" " * (main.MAX_UPLOAD_BYTES + 10) + b"}"
    assert (await client.post("/api/v1/cases/upload", data={"name": "X"}, files=files(bank=big))).status_code == 413


@pytest.mark.asyncio
async def test_money_is_exact_to_the_paisa(client, cases):
    tx = (await client.get(f"/api/v1/cases/{cases['circular_trading_textile']}/transactions")).json()["transactions"]
    for t in tx:
        assert round(t["amount"], 2) == t["amount"] and round(t["balance"], 2) == t["balance"]
    # running balance is consistent with amounts to the paisa where the statement is contiguous
    from decimal import Decimal
    bad = 0
    for p, q in zip(tx, tx[1:]):
        exp = Decimal(str(p["balance"])) + (Decimal(str(q["amount"])) if q["type"] == "CREDIT" else -Decimal(str(q["amount"])))
        bad += exp != Decimal(str(q["balance"]))
    assert bad == 0


@pytest.mark.asyncio
async def test_audit_chain_intact_after_attacks(client):
    assert (await client.get("/api/v1/audit")).json()["chain"]["valid"] is True
