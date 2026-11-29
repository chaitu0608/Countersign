"""End-to-end through the API on the four flagship bundles."""
import pytest
from httpx import ASGITransport, AsyncClient

pytestmark = pytest.mark.asyncio(loop_scope="session")


async def _result(client, cid):
    r = await client.get(f"/api/v1/cases/{cid}/result")
    assert r.status_code == 200, r.text
    return r.json()


async def test_all_routes_return_200(client, cases):
    cid = cases["healthy_precision_components"]
    for path in ("", "/result", "/transactions", "/network", "/anomalies", "/passport", "/passport/data", "/credit-memo"):
        r = await client.get(f"/api/v1/cases/{cid}{path}")
        assert r.status_code == 200, (path, r.text[:200])
    md = await client.get(f"/api/v1/cases/{cid}/credit-memo?format=md")
    assert md.status_code == 200 and md.text.startswith("# Co-Lending Credit Appraisal Memo")
    assert (await client.get("/api/v1/models/benchmarks")).status_code == 200
    assert (await client.get("/api/v1/cases/00000000-0000-0000-0000-000000000000")).status_code == 404


async def test_pdf_integrity_via_api(client, cases):
    t = await _result(client, cases["invisible_leverage_stressed"])
    c = await _result(client, cases["healthy_precision_components"])
    assert t["metrics"]["document_integrity_score"] < 60
    assert c["metrics"]["document_integrity_score"] >= 90


async def test_gst_reconciliation(client, cases):
    h = (await _result(client, cases["healthy_precision_components"]))["reconciliation"]
    tx = (await _result(client, cases["circular_trading_textile"]))["reconciliation"]
    st = (await _result(client, cases["invisible_leverage_stressed"]))["reconciliation"]
    assert h["invoice_match_rate"] > 0.85 and abs(h["itc_mismatch_pct"]) < 1
    assert tx["itc_mismatch_pct"] > 20  # GSTR-3B ITC claimed well above GSTR-2B
    assert tx["invoice_match_rate"] < h["invoice_match_rate"]  # inflated invoices are not paid by genuine credits
    assert st["receivables_gt_45d_inr"] >= 1_800_000  # Rs 18 lakh trapped beyond 45 days


async def test_circular_loop_detection(client, cases):
    tx = (await client.get(f"/api/v1/cases/{cases['circular_trading_textile']}/network")).json()
    h = (await client.get(f"/api/v1/cases/{cases['healthy_precision_components']}/network")).json()
    kinds = {c["kind"] for c in tx["cycles"]}
    assert tx["cycle_count"] > 0 and {"A-B-A", "A-B-C-A"} <= kinds
    assert all(c["legs"] and max(x["hours"] for x in c["legs"]) <= 72 for c in tx["cycles"])
    assert h["cycle_count"] == 0


async def test_shap_additivity(client, cases):
    for cid in cases.values():
        s = (await _result(client, cid))["shap"]
        total = s["base_points"] + sum(a["points"] for a in s["attributions"])
        assert abs(total - s["score_unclipped"]) < 1e-2


async def test_flagship_profiles(client, cases):
    k = await _result(client, cases["commingled_kirana_distributor"])
    assert k["metrics"]["personal_drawings_monthly_inr"] > 100_000
    st = await _result(client, cases["invisible_leverage_stressed"])
    assert st["metrics"]["detected_emi_monthly_inr"] > 0 and st["metrics"]["nach_bounces"] >= 2
    net = (await client.get(f"/api/v1/cases/{cases['invisible_leverage_stressed']}/network")).json()
    assert net["buyer_concentration"]["top1_share"] > 0.55
    assert st["ews_band"] == "HIGH_STRESS"
    h = await _result(client, cases["healthy_precision_components"])
    assert h["score"] > st["score"]


async def test_stress_test_is_monotone(client, cases):
    cid = cases["healthy_precision_components"]
    base = (await client.post(f"/api/v1/cases/{cid}/stress-test", json={})).json()
    hard = (await client.post(f"/api/v1/cases/{cid}/stress-test", json={"buyer_churn_pct": 60, "receivable_delay_days": 60, "rate_shock_bps": 300})).json()
    assert hard["stressed_dscr_p50"] < base["stressed_dscr_p50"]
    assert hard["safe_sanction_limit_inr"] <= base["safe_sanction_limit_inr"]
    assert hard["cash_breach_probability"] >= base["cash_breach_probability"]
    bad = await client.post(f"/api/v1/cases/{cid}/stress-test", json={"buyer_churn_pct": 150})
    assert bad.status_code == 422


async def test_merkle_proof_and_rupee_tamper_via_api(client, cases):
    cid = cases["circular_trading_textile"]
    data = (await client.get(f"/api/v1/cases/{cid}/passport/data")).json()
    passport = (await client.get(f"/api/v1/cases/{cid}/passport")).json()
    txn = data["transactions"][5]["txn_id"]
    proof = (await client.get(f"/api/v1/cases/{cid}/passport/proof/{txn}")).json()
    assert proof["verified"] is True
    ok = (await client.post("/api/v1/verify", json={"passport": passport, **data})).json()
    assert ok["valid"] is True
    data["transactions"][42]["balance"] += 1  # Rs 1 balance tamper
    bad = (await client.post("/api/v1/verify", json={"passport": passport, **data})).json()
    assert bad["valid"] is False and bad["tampered"][0]["ref"] == data["transactions"][42]["txn_id"]
    data["transactions"][42]["balance"] -= 1
    data["transactions"][10]["ts"] = data["transactions"][10]["ts"].replace("2026-", "2025-", 1)  # one date altered
    bad2 = (await client.post("/api/v1/verify", json={"passport": passport, **data})).json()
    assert bad2["tampered"][0]["ref"] == data["transactions"][10]["txn_id"]


async def test_passport_data_order_is_deterministic(client, cases):
    """Leaf order must not depend on database row order (Postgres returns unordered rows)."""
    from backend.app.services.analysis import gst_summaries
    cid = cases["healthy_precision_components"]
    data = (await client.get(f"/api/v1/cases/{cid}/passport/data")).json()
    g = data["gst_summaries"]
    shuffled = list(reversed([s for s in g]))
    assert [x["period"] for x in g if x["return_type"] == "GSTR3B"] == sorted(
        [x["period"] for x in shuffled if x["return_type"] == "GSTR3B"], key=lambda p: (p[2:], p[:2]))
    assert gst_summaries([], [], []) == []


async def test_agent_trajectory(client, cases):
    tr = (await client.get(f"/api/v1/cases/{cases['healthy_precision_components']}/trajectory")).json()
    names = [s["agent"] for s in tr["steps"]]
    assert names[0] == "Intake Agent" and names[-1] == "Seal Agent" and "Risk Agent" in names and "GST Agent" in names
    assert all(s["duration_ms"] >= 0 and s["output"] for s in tr["steps"])


async def test_maker_checker_and_audit_chain(client, cases):
    from backend.app.api.main import app
    cid = cases["commingled_kirana_distributor"]
    url = f"/api/v1/cases/{cid}/decisions"
    assert (await client.post(url, json={"action": "APPROVE"})).status_code == 422  # nothing pending
    r = await client.post(url, json={"action": "RECOMMEND_APPROVE", "amount_inr": 1500000, "reason": "Strong DSCR"})
    assert r.json()["state"]["status"] == "PENDING_CHECKER" and r.json()["state"]["maker"] == "Asha Admin"
    chk = (await client.post(url + "/check", json={"action": "APPROVE"})).json()
    assert chk["allowed"] is False and "different person" in chk["error"]  # four-eyes, enforced by user id
    assert (await client.post(url, json={"action": "APPROVE"})).status_code == 422
    # add a checker colleague and confirm as them
    inv = await client.post("/api/v1/team", json={"name": "Ravi Checker", "email": "ravi@test.example", "role": "CHECKER", "password": "checker-pass-3"})
    assert inv.status_code == 201, inv.text
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=60) as ravi:
        assert (await ravi.post("/api/v1/auth/login", json={"email": "ravi@test.example", "password": "checker-pass-3"})).status_code == 200
        bad_role = await ravi.post(url, json={"action": "RECOMMEND_APPROVE", "reason": "trying as checker"})
        assert bad_role.status_code == 422 and "role" in bad_role.json()["detail"]
        ok = await ravi.post(url, json={"action": "APPROVE"})
        assert ok.json()["state"]["status"] == "APPROVED" and ok.json()["state"]["checker"] == "Ravi Checker"
        assert (await ravi.post("/api/v1/team", json={"name": "X", "email": "x@test.example", "role": "ADMIN", "password": "xxxxxxxxxx"})).status_code == 403
    short = await client.post(url, json={"action": "RECOMMEND_DECLINE", "reason": "no"})
    assert short.status_code == 422  # decline needs a reason
    chain = (await client.get("/api/v1/audit")).json()["chain"]
    assert chain["valid"] is True and chain["events"] >= 6


async def test_tenant_isolation_and_auth(client, other_org_client, cases):
    from backend.app.api.main import app
    cid = cases["healthy_precision_components"]
    for path in ("", "/result", "/transactions", "/network", "/passport", "/passport/data", "/decisions", "/credit-memo"):
        assert (await other_org_client.get(f"/api/v1/cases/{cid}{path}")).status_code == 404, path
    assert (await other_org_client.post(f"/api/v1/cases/{cid}/stress-test", json={})).status_code == 404
    assert (await other_org_client.get("/api/v1/cases")).json() == []
    assert (await other_org_client.get("/api/v1/portfolio")).json()["count"] == 0
    assert all(e["case_id"] != cid for e in (await other_org_client.get("/api/v1/audit")).json()["events"])
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=60) as anon:
        assert (await anon.get(f"/api/v1/cases/{cid}")).status_code == 401
        assert (await anon.get("/api/v1/cases")).status_code == 401
        assert (await anon.post("/api/v1/cases/demo/healthy_precision_components")).status_code == 401
        assert (await anon.post("/api/v1/auth/login", json={"email": "asha@test.example", "password": "wrong"})).status_code == 401
        assert (await anon.get("/api/v1/health")).status_code == 200  # public


async def test_login_rate_limited():
    from backend.app.api.main import app
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=60) as c:
        codes = [(await c.post("/api/v1/auth/login", json={"email": "victim@x.example", "password": "guess"})).status_code for _ in range(12)]
    assert codes[:10] == [401] * 10 and codes[-1] == 429


async def test_portfolio_and_readiness(client, cases):
    p = (await client.get("/api/v1/portfolio")).json()
    assert p["count"] >= 4 and p["borrowers"][0]["ews_band"] == "HIGH_STRESS"
    assert p["exposure_at_risk_inr"] <= p["requested_exposure_inr"]
    r = (await client.get("/api/v1/readiness")).json()
    assert r["counts"]["MISSING"] > 0 and any(i["item"] == "Real borrower data" for i in r["items"])
