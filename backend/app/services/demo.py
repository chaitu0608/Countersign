"""Demo workspaces. The seeded template org is never signed into. Each demo visitor gets a private sandbox org:
a copy of the template's analyzed cases (rows copied, nothing re-analyzed) with its own maker and checker, so one
visitor's decisions can never change what another visitor sees. Sandboxes expire after SANDBOX_TTL."""
from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.db.models import (AuditEvent, BankTransaction, CryptographicPassport, GstFiling, IngestedDocument, MsmeEntity,
                                   Organization, Session, UnderwritingCase, UnderwritingResult, User)
from backend.app.services.auth import hash_password

TEMPLATE, SANDBOX = "demo_template", "demo_sandbox"
SANDBOX_TTL = timedelta(hours=24)
CHILDREN = (IngestedDocument, BankTransaction, GstFiling, UnderwritingResult, CryptographicPassport)


def _clone(row, **override):
    cols = {c.key: getattr(row, c.key) for c in row.__table__.columns if c.key != "id"}
    cols.update(override)
    return type(row)(id=uuid.uuid4(), **cols)


async def template_org(s: AsyncSession) -> Organization | None:
    return (await s.execute(select(Organization).where(Organization.kind == TEMPLATE).limit(1))).scalar_one_or_none()


async def create_sandbox(s: AsyncSession) -> tuple[Organization, dict[str, User]]:
    tpl = await template_org(s)
    if tpl is None:
        raise LookupError("demo template missing")
    if not (await s.execute(select(UnderwritingCase.id).where(UnderwritingCase.org_id == tpl.id, UnderwritingCase.status == "COMPLETE").limit(1))).first():
        raise LookupError("demo template has no analyzed cases")
    org = Organization(name="Demo NBFC (synthetic, your private copy)", kind=SANDBOX)
    s.add(org)
    await s.flush()
    tag = secrets.token_hex(4)
    users = {}
    for role, name in (("MAKER", "Demo Maker"), ("CHECKER", "Demo Checker")):
        u = User(org_id=org.id, email=f"{role.lower()}.{tag}@sandbox.countersign.local", name=name, role=role,
                 password_hash=hash_password(secrets.token_urlsafe(24)))  # random: signed in only through /auth/demo
        s.add(u)
        users[role] = u
    await s.flush()
    cases = (await s.execute(select(UnderwritingCase).where(UnderwritingCase.org_id == tpl.id, UnderwritingCase.status == "COMPLETE"))).scalars().all()
    for c in cases:
        ent = await s.get(MsmeEntity, c.entity_id)
        e2 = _clone(ent)
        s.add(e2)
        await s.flush()
        c2 = _clone(c, entity_id=e2.id, org_id=org.id, created_by=users["MAKER"].id)
        s.add(c2)
        await s.flush()
        for model in CHILDREN:
            for r in (await s.execute(select(model).where(model.case_id == c.id))).scalars():
                s.add(_clone(r, case_id=c2.id))
    await s.commit()
    return org, users


async def sandbox_users(s: AsyncSession, org_id: uuid.UUID) -> dict[str, User]:
    rows = (await s.execute(select(User).where(User.org_id == org_id))).scalars()
    return {u.role: u for u in rows}


async def purge_expired(s: AsyncSession) -> int:
    """Delete sandboxes older than SANDBOX_TTL with their cases and entities. Audit events stay (case/org set to NULL),
    so the global hash chain is never broken."""
    cutoff = datetime.now(UTC) - SANDBOX_TTL
    old = (await s.execute(select(Organization.id).where(Organization.kind == SANDBOX, Organization.created_at < cutoff))).scalars().all()
    if not old:
        return 0
    ents = (await s.execute(select(UnderwritingCase.entity_id).where(UnderwritingCase.org_id.in_(old)))).scalars().all()
    cids = (await s.execute(select(UnderwritingCase.id).where(UnderwritingCase.org_id.in_(old)))).scalars().all()
    if cids:
        for model in CHILDREN:
            await s.execute(delete(model).where(model.case_id.in_(cids)))
        await s.execute(AuditEvent.__table__.update().where(AuditEvent.case_id.in_(cids)).values(case_id=None))
        await s.execute(delete(UnderwritingCase).where(UnderwritingCase.id.in_(cids)))
    if ents:
        await s.execute(delete(MsmeEntity).where(MsmeEntity.id.in_(ents)))
    await s.execute(AuditEvent.__table__.update().where(AuditEvent.org_id.in_(old)).values(org_id=None))
    uids = (await s.execute(select(User.id).where(User.org_id.in_(old)))).scalars().all()
    if uids:
        await s.execute(delete(Session).where(Session.user_id.in_(uids)))
    await s.execute(delete(User).where(User.org_id.in_(old)))
    await s.execute(delete(Organization).where(Organization.id.in_(old)))
    await s.commit()
    return len(old)
