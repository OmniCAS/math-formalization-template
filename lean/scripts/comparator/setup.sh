#!/usr/bin/env bash
# Fetch and build the tools needed to run `comparator` on this project:
#   * leanprover/comparator   (the judge)
#   * leanprover/lean4export  (kernel-term exporter used by comparator)
# Both are checked out at the tag matching this project's Lean toolchain and built into
# $COMPARATOR_TOOLS_DIR (default: <repo>/.tools, git-ignored).
# Re-runnable: existing checkouts are kept (moved to the toolchain's tag if needed) and rebuilt.
# Network steps are retried: SETUP_ATTEMPTS (default 4) times, SETUP_PAUSE (default 15) seconds apart.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TOOLS="${COMPARATOR_TOOLS_DIR:-$ROOT/.tools}"
TAG="$(sed -e 's/^.*://' -e 's/[[:space:]]*$//' "$ROOT/lean-toolchain")"

command -v lake >/dev/null || { echo "error: lake not found on PATH (install elan)" >&2; exit 1; }

# GitHub is flaky from some servers: try each network step a few times, with a pause.
ATTEMPTS="${SETUP_ATTEMPTS:-4}"
PAUSE="${SETUP_PAUSE:-15}"
retry() {
  local attempt=1
  until "$@"; do
    if [ "$attempt" -ge "$ATTEMPTS" ]; then
      echo "error: failed after $ATTEMPTS attempts: $*" >&2
      return 1
    fi
    echo "   attempt $attempt failed; retrying in ${PAUSE}s: $*" >&2
    sleep "$PAUSE"
    attempt=$((attempt + 1))
  done
}

mkdir -p "$TOOLS"
for repo in comparator lean4export; do
  dir="$TOOLS/$repo"
  if [ -d "$dir/.git" ] && [ -n "$(git -C "$dir" rev-parse -q --verify HEAD 2>/dev/null)" ]; then
    # Re-run: make sure the checkout is at the tag of the current toolchain.
    if [ "$(git -C "$dir" describe --tags --exact-match 2>/dev/null || true)" != "$TAG" ]; then
      retry git -C "$dir" fetch --depth 1 origin "refs/tags/$TAG:refs/tags/$TAG"
      git -C "$dir" checkout -q "refs/tags/$TAG"
    fi
  else
    # A clone interrupted half way leaves a broken directory: start again from scratch.
    rm -rf "$dir"
    retry sh -c 'rm -rf "$2" && git clone --depth 1 --branch "$1" "https://github.com/leanprover/$3" "$2"' sh "$TAG" "$dir" "$repo"
  fi
  echo "== $repo @ $(git -C "$dir" rev-parse --short HEAD) (toolchain $(cat "$dir/lean-toolchain"))"
  (cd "$dir" && retry lake build)
done
echo "comparator tools ready in $TOOLS"
