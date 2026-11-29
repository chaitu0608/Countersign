#!/usr/bin/env bash
# Every gate must pass; the first failure exits non-zero with its log.
#   1. corpus + training (Macro-F1 >= 0.88, CIRCULAR_SELF_TRANSFER recall >= 0.85)
#   2. pytest (100% pass, no skips)
#   3. TypeScript + Next.js production build
#   4. Playwright E2E against the live stack (0 console errors, 0 HTTP 5xx)
# Set KS_SKIP_RETRAIN=1 to reuse existing corpus and artifacts for gate 1 (the benchmark file is still checked).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
. .venv/bin/activate
export HF_HUB_DISABLE_XET=1 HF_HOME="$ROOT/.hf" NEXT_TELEMETRY_DISABLED=1
step() { printf '\n==== %s ====\n' "$1"; }

step "1/5 data factory + model training"
if [ "${KS_SKIP_RETRAIN:-0}" != "1" ]; then
  python backend/scripts/generate_msme_corpus.py
  python backend/scripts/train_all_models.py
else
  python -c "import json,sys;g=json.load(open('backend/artifacts/model_benchmarks.json'))['gate'];print(g);sys.exit(0 if g['passed'] else 1)"
fi

step "2/5 lint + pytest"
ruff check backend
if grep -rnE "pytest\.mark\.(skip|xfail)|pytest\.skip\(" backend/tests; then echo "skipped tests are not allowed"; exit 1; fi
pytest backend/tests -v -p no:cacheprovider

step "3/5 frontend typecheck + build"
(cd frontend && if grep -rnE ":\s*any\b|as any\b|<any>" app components lib e2e; then echo "TypeScript any is not allowed"; exit 1; fi)
(cd frontend && npx tsc --noEmit && npx tsc --noEmit -p tsconfig.e2e.json && npm run build)

step "4/5 Playwright E2E on live stack"
scripts/run_stack.sh start
trap 'scripts/run_stack.sh stop' EXIT
python -m backend.scripts.seed_demo
(cd frontend && npx playwright test --trace off)

step "5/5 all gates green"
python - <<'PY'
import json
b = json.load(open("backend/artifacts/model_benchmarks.json"))
print(json.dumps({"gate": b["gate"], "model_version": b["model_version"]}, indent=1))
PY
echo "ALL GATES PASSED"
