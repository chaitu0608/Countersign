from __future__ import annotations

import os

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql+asyncpg://ks:ks@localhost:5432/countersign")
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
USE_QUEUE = os.environ.get("KS_USE_QUEUE", "1") == "1"
CORS_ORIGINS = os.environ.get("KS_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
