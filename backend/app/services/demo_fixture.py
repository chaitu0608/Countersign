"""Pre-computed demo workspace. Small hosts load the four analysed demo cases from a fixture instead of running the
models at startup (which needs more memory and CPU than a free instance has). Passports are re-signed on load with
the server's own key, so verification is real on every deployment.
Export:  python -m backend.app.services.demo_fixture export   (from a database where seed_demo has run)"""
from __future__ import annotations

import asyncio
import gzip
import json
import sys
import uuid
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import DateTime, Uuid, select

from backend.app.db.models import (BankTransaction, CryptographicPassport, GstFiling, IngestedDocument, MsmeEntity,
                                   Organization, UnderwritingCase, UnderwritingResult)
from backend.app.db.session import SessionLocal

FIXTURE = Path(__file__).resolve().parents[2] / "demo_fixture" / "demo_template.json.gz"
CHILDREN = (IngestedDocument, BankTransaction, GstFiling, UnderwritingResult, CryptographicPassport)


def _dump(row) -> dict:
    out = {}
    for c in row.__table__.columns:
        v = getattr(row, c.key)
        out[c.key] = v.isoformat() if isinstance(v, (datetime, date)) else str(v) if isinstance(v, uuid.UUID) else v
    return out


def _load(model, d: dict):
    kw = {}
    for c in model.__table__.columns:
        v = d.get(c.key)
        if v is not None and isinstance(c.type, DateTime):
            v = datetime.fromisoformat(v)
        elif v is not None and isinstance(c.type, Uuid):
            v = uuid.UUID(v)
        kw[c.key] = v
    return model(**kw)


async def export() -> None:
    async with SessionLocal() as s:
        org = (await s.execute(select(Organization).where(Organization.kind == "demo_template"))).scalar_one()
        cases = (await s.execute(select(UnderwritingCase).where(UnderwritingCase.org_id == org.id, UnderwritingCase.status == "COMPLETE"))).scalars().all()
        data = {"org_name": org.name, "cases": []}
        for c in cases:
            item = {"entity": _dump(await s.get(MsmeEntity, c.entity_id)), "case": _dump(c), "children": {}}
            for m in CHILDREN:
                item["children"][m.__tablename__] = [_dump(r) for r in (await s.execute(select(m).where(m.case_id == c.id))).scalars()]
            data["cases"].append(item)
    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(FIXTURE, "wt") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"exported {len(data['cases'])} cases to {FIXTURE} ({FIXTURE.stat().st_size // 1024} KB)")


async def load_into(s, org: Organization) -> int:
    """Insert the fixture's cases into the given template org; re-sign each passport with this server's key."""
    from backend.app.services.crypto import canonical, signing_key
    from nacl.encoding import HexEncoder
    with gzip.open(FIXTURE, "rt") as f:
        data = json.load(f)
    sk = signing_key()
    pub = sk.verify_key.encode(encoder=HexEncoder).decode()
    by_name = {m.__tablename__: m for m in CHILDREN}
    for item in data["cases"]:
        s.add(_load(MsmeEntity, item["entity"]))
        case = _load(UnderwritingCase, item["case"])
        case.org_id, case.created_by = org.id, None
        s.add(case)
        await s.flush()
        for name, rows in item["children"].items():
            for d in rows:
                r = _load(by_name[name], d)
                if isinstance(r, CryptographicPassport):
                    sig = sk.sign(canonical(r.passport["payload"])).signature.hex()
                    r.signature, r.public_key = sig, pub
                    r.passport = {**r.passport, "signature": sig, "public_key": pub}
                s.add(r)
    await s.commit()
    return len(data["cases"])


if __name__ == "__main__" and sys.argv[1:] == ["export"]:
    asyncio.run(export())
