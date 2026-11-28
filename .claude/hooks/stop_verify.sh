#!/usr/bin/env bash
# Stop: block stopping while verify_all.sh fails. Capped at 5 consecutive blocks to avoid an endless loop.
root="$(cd "$(dirname "$0")/../.." && pwd)"
cnt="$root/.claude/.stop_attempts"; n=$(cat "$cnt" 2>/dev/null || echo 0)
if "$root/scripts/verify_all.sh" > "$root/.claude/last_verify.log" 2>&1; then echo 0 > "$cnt"; exit 0; fi
n=$((n+1)); echo $n > "$cnt"
if [ "$n" -gt 5 ]; then echo "verify_all.sh still failing after 5 attempts; see .claude/last_verify.log" >&2; exit 0; fi
tail -40 "$root/.claude/last_verify.log" >&2; exit 2
