"""Create the demo workspace: one synthetic lender org with a maker and a checker, and the four flagship files analyzed.
Idempotent. Usage: python backend/scripts/seed_demo.py   (needs DATABASE_URL and trained models)"""
from __future__ import annotations

import asyncio
import json
import os
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from sqlalchemy import select  # noqa: E402

from backend.app.db.models import Organization, UnderwritingCase, User  # noqa: E402
from backend.app.db.session import SessionLocal  # noqa: E402
from backend.app.services import analysis  # noqa: E402
from backend.app.services.auth import hash_password  # noqa: E402

DEMO_ORG = "Countersign Demo NBFC (synthetic)"
KEYS = ["healthy_precision_components", "commingled_kirana_distributor", "circular_trading_textile", "invisible_leverage_stressed"]


async def main() -> None:
    from backend.app.api.main import SAMPLES, _create_case
    async with SessionLocal() as s:
        org = (await s.execute(select(Organization).where(Organization.kind == "demo_template"))).scalar_one_or_none()
        if org is None:  # the template is never signed into; visitors get private copies (services/demo.py)
            org = Organization(name=DEMO_ORG, kind="demo_template")
            s.add(org)
            await s.flush()
        users = {}
        for email, name, role in (("maker@demo.countersign.local", "Demo Maker", "MAKER"), ("checker@demo.countersign.local", "Demo Checker", "CHECKER")):
            u = (await s.execute(select(User).where(User.email == email))).scalar_one_or_none()
            if u is None:  # random password: demo users sign in only through /auth/demo
                u = User(org_id=org.id, email=email, name=name, role=role, password_hash=hash_password(secrets.token_urlsafe(24)))
                s.add(u)
            users[role] = u
        await s.commit()
        existing = list((await s.execute(select(UnderwritingCase).where(UnderwritingCase.org_id == org.id))).scalars())
        for c in existing:  # a failed or interrupted analysis is redone, not kept
            if c.status != "COMPLETE":
                await s.delete(c)
        await s.commit()
        have = {c.bundle_key for c in existing if c.status == "COMPLETE"}
        if not have and os.environ.get("KS_SEED_FROM_FIXTURE") == "1":
            # small hosts: load the pre-computed demo instead of running the models (see services/demo_fixture.py)
            from backend.app.services.demo_fixture import FIXTURE, load_into
            if FIXTURE.exists():
                n = await load_into(s, org)
                print(json.dumps({"org": DEMO_ORG, "loaded_from_fixture": n}))
                return
        todo = []
        for k in KEYS:
            if k not in have:
                meta = json.loads((SAMPLES / k / "bundle_meta.json").read_text())
                todo.append((await _create_case(s, meta, SAMPLES / k, None, 2_000_000, k, users["MAKER"])).id)
    for cid in todo:
        await analysis.run_case(cid)
    print(json.dumps({"org": DEMO_ORG, "created_cases": len(todo)}))


if __name__ == "__main__":
    asyncio.run(main())
