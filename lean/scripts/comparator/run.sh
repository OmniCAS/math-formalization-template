#!/usr/bin/env bash
# Run `comparator` (https://github.com/leanprover/comparator) on one configuration: check that the
# solution module proves exactly the statements of the challenge module, using only the permitted
# axioms, and that the Lean kernel accepts the proofs.
#
# Usage: scripts/comparator/run.sh comparator/<name>.json
#
# Exit status 0 and the final line "Your solution is okay!" mean every listed theorem passes.
# Use scripts/comparator/run-all.sh to run every configuration and record the results for the site.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TOOLS="${COMPARATOR_TOOLS_DIR:-$ROOT/.tools}"
CONFIG="${1:?usage: scripts/comparator/run.sh comparator/<name>.json}"

COMPARATOR_BIN="$TOOLS/comparator/.lake/build/bin/comparator"
export COMPARATOR_LEAN4EXPORT="${COMPARATOR_LEAN4EXPORT:-$TOOLS/lean4export/.lake/build/bin/lean4export}"

if [ ! -x "$COMPARATOR_BIN" ] || [ ! -x "$COMPARATOR_LEAN4EXPORT" ]; then
  echo "comparator tools not built yet; running setup.sh" >&2
  "$ROOT/scripts/comparator/setup.sh"
fi

if [ -z "${COMPARATOR_LANDRUN:-}" ]; then
  if command -v landrun >/dev/null 2>&1; then
    COMPARATOR_LANDRUN="$(command -v landrun)"
  else
    COMPARATOR_LANDRUN="$ROOT/scripts/comparator/landrun-passthrough"
    echo "warning: real \`landrun\` not found; using the pass-through shim (NO sandbox)." >&2
    echo "         Fine for checking this repository's own Solution; do not use on untrusted code." >&2
  fi
fi
export COMPARATOR_LANDRUN

cd "$ROOT"
exec lake env "$COMPARATOR_BIN" "$CONFIG"
