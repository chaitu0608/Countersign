"""Tests run the real pipeline against a fresh SQLite database (aiosqlite fallback) with in-process execution."""
from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
TEST_DB = ROOT / "backend" / ".pytest_ks.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{TEST_DB}"
os.environ["KS_USE_QUEUE"] = "0"
os.environ.setdefault("KS_SIGNING_KEY_PATH", str(ROOT / "backend" / ".pytest_ed25519.key"))

import asyncio  # noqa: E402

import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def client():
    if TEST_DB.exists():
        TEST_DB.unlink()
    from backend.app.api.main import app
    from backend.app.db.models import Base
    from backend.app.db.session import engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=600) as c:
        r = await c.post("/api/v1/auth/signup", json={"org_name": "Test NBFC", "name": "Asha Admin", "email": "asha@test.example", "password": "correct-horse-1"})
        assert r.status_code == 201, r.text
        yield c
    await engine.dispose()


async def _run_demo(client: AsyncClient, key: str) -> str:
    r = await client.post(f"/api/v1/cases/demo/{key}")
    assert r.status_code == 202, r.text
    cid = r.json()["id"]
    for _ in range(600):
        s = (await client.get(f"/api/v1/cases/{cid}")).json()
        if s["status"] in ("COMPLETE", "FAILED"):
            break
        await asyncio.sleep(0.5)
    assert s["status"] == "COMPLETE", s
    return cid


@pytest_asyncio.fixture(scope="session")
async def cases(client) -> dict[str, str]:
    keys = ["healthy_precision_components", "commingled_kirana_distributor", "circular_trading_textile", "invisible_leverage_stressed"]
    return {k: await _run_demo(client, k) for k in keys}


@pytest_asyncio.fixture(scope="session")
async def other_org_client(client):
    """A second lender, used to prove one tenant cannot see another's cases."""
    from backend.app.api.main import app
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=600) as c:
        r = await c.post("/api/v1/auth/signup", json={"org_name": "Other Bank", "name": "Omar", "email": "omar@other.example", "password": "another-pass-2"})
        assert r.status_code == 201, r.text
        yield c
