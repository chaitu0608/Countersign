#!/bin/sh
# Start the API in one container: prepare the database, seed the synthetic demo, serve on $PORT (Render sets it).
set -e
python -m backend.scripts.init_db
# the demo is seeded by the API itself on startup (KS_SEED_ON_START=1)
exec uvicorn backend.app.api.main:app --host 0.0.0.0 --port "${PORT:-7860}" --proxy-headers --forwarded-allow-ips="*"
