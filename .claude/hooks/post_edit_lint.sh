#!/usr/bin/env bash
# PostToolUse: lint the file just edited so errors surface immediately.
f=$(python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("tool_input",{}).get("file_path",""))' 2>/dev/null)
root="$(cd "$(dirname "$0")/../.." && pwd)"
case "$f" in
  *.py) "$root/.venv/bin/ruff" check --quiet "$f" || exit 2 ;;
  *.ts|*.tsx) (cd "$root/frontend" && npx --no-install tsc --noEmit -p . 2>&1 | head -30) ;;
esac
exit 0
