#!/usr/bin/env bash
# Fetch and build the tools needed to run `comparator` on this project:
#   * leanprover/comparator   (the judge)
#   * leanprover/lean4export  (kernel-term exporter used by comparator)
# Both are checked out at the tag matching this project's Lean toolchain and built into
# $COMPARATOR_TOOLS_DIR (default: <repo>/.tools, git-ignored).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TOOLS="${COMPARATOR_TOOLS_DIR:-$ROOT/.tools}"
TAG="$(sed -e 's/^.*://' -e 's/[[:space:]]*$//' "$ROOT/lean-toolchain")"

command -v lake >/dev/null || { echo "error: lake not found on PATH (install elan)" >&2; exit 1; }

mkdir -p "$TOOLS"
for repo in comparator lean4export; do
  if [ ! -d "$TOOLS/$repo/.git" ]; then
    git clone --depth 1 --branch "$TAG" "https://github.com/leanprover/$repo" "$TOOLS/$repo"
  fi
  echo "== $repo @ $(git -C "$TOOLS/$repo" rev-parse --short HEAD) (toolchain $(cat "$TOOLS/$repo/lean-toolchain"))"
  (cd "$TOOLS/$repo" && lake build)
done
echo "comparator tools ready in $TOOLS"
