#!/usr/bin/env bash
# Run comparator on every configuration comparator/*.json and record the results for the site in
# comparator/results.json (via scripts/record-comparator.mjs at the repository root).
#
# Usage (in lean/): scripts/comparator/run-all.sh
#
# A configuration passes only if run.sh exits with status 0 AND prints "Your solution is okay!".
# The output of each run is kept in .lake/comparator-logs/<name>.log. Afterwards run
# `npm run lean:status` so that the site picks the results up.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPO="$(cd "$ROOT/.." && pwd)"
LOGS="$ROOT/.lake/comparator-logs"
mkdir -p "$LOGS"

command -v node >/dev/null || { echo "error: node not found on PATH" >&2; exit 1; }

# The sandbox that run.sh will use (same rule as run.sh).
if [ -n "${COMPARATOR_LANDRUN:-}" ]; then
  case "$(basename "$COMPARATOR_LANDRUN")" in landrun-passthrough) SANDBOX=passthrough ;; *) SANDBOX=landrun ;; esac
elif command -v landrun >/dev/null 2>&1; then
  SANDBOX=landrun
else
  SANDBOX=passthrough
fi

cd "$ROOT"
VERDICTS=()
FAILED=0
shopt -s nullglob
for config in comparator/*.json; do
  name="$(basename "$config" .json)"
  [ "$name" = "results" ] && continue
  echo "== comparator $config"
  log="$LOGS/$name.log"
  "$ROOT/scripts/comparator/run.sh" "$config" >"$log" 2>&1
  status=$?
  tail -n 3 "$log" | sed 's/^/   /'
  if [ "$status" -eq 0 ] && grep -q "Your solution is okay!" "$log"; then
    echo "   -> ok"
    VERDICTS+=("$name=ok")
  else
    echo "   -> FAILED (exit $status; full output in $log)"
    VERDICTS+=("$name=fail")
    FAILED=1
  fi
done

node "$REPO/scripts/record-comparator.mjs" "$ROOT" "$SANDBOX" ${VERDICTS[@]+"${VERDICTS[@]}"} || exit 1
echo "Next: npm run lean:status (at the repository root)."
exit "$FAILED"
