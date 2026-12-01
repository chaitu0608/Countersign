# Free live backend on Render (512 MB): FastAPI with analysis in-process, ONNX MiniLM instead of PyTorch,
# SQLite inside the container (demo data is re-seeded on each start; set DATABASE_URL to a Postgres to keep data).
FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV PYTHONUNBUFFERED=1 HF_HUB_DISABLE_XET=1 HF_HOME=/app/.hf KS_EMBED_BACKEND=onnx KS_ONNX_CACHE=/app/.onnx \
    KS_USE_QUEUE=0 KS_SEED_ON_START=1 KS_SEED_FROM_FIXTURE=1 KS_TRUST_PROXY=1 KS_SECURE_COOKIES=1 MALLOC_ARENA_MAX=2 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
    DATABASE_URL=sqlite+aiosqlite:////app/data/countersign.db KS_SIGNING_KEY_PATH=/app/data/ed25519.key
COPY backend/requirements-serve.txt backend/requirements-serve.txt
RUN pip install --no-cache-dir -r backend/requirements-serve.txt
COPY backend backend
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('sentence-transformers/all-MiniLM-L6-v2', cache_dir='/app/.onnx')" \
 && test -f backend/artifacts/model_version.json && mkdir -p /app/data /app/backend/storage
EXPOSE 10000
CMD ["sh", "backend/scripts/start_server.sh"]
