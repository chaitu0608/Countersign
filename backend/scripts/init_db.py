"""Prepare the database: Alembic migrations for Postgres, create_all for SQLite (single-container demo)."""
from __future__ import annotations

import asyncio
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.app.config import DATABASE_URL  # noqa: E402


async def _create_all() -> None:
    from backend.app.db.models import Base
    from backend.app.db.session import engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


if __name__ == "__main__":
    if DATABASE_URL.startswith("sqlite"):
        asyncio.run(_create_all())
    else:
        subprocess.run(["alembic", "upgrade", "head"], cwd=ROOT / "backend", check=True)
    print("database ready")
