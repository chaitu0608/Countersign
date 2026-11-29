"""The public showcase must expose only the demo workspace, never another lender's cases."""
import pytest


@pytest.mark.asyncio
async def test_showcase_without_demo_org_is_empty(client):
    r = await client.get("/api/v1/showcase")
    assert r.status_code == 200
    assert r.json() == {"available": False}


@pytest.mark.asyncio
async def test_demo_login_needs_seed(client):
    r = await client.post("/api/v1/auth/demo")
    assert r.status_code in (404, 503)
