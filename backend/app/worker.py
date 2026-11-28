"""ARQ worker: `arq backend.app.worker.WorkerSettings`."""
from __future__ import annotations

from arq.connections import RedisSettings

from backend.app.config import REDIS_URL
from backend.app.services.analysis import run_case


async def analyze_case(ctx, case_id: str) -> str:
    await run_case(case_id)
    return case_id


class WorkerSettings:
    functions = [analyze_case]
    redis_settings = RedisSettings.from_dsn(REDIS_URL)
    max_jobs = 2
    job_timeout = 900
