#!/usr/bin/env bash
# Fail if packages/d3 differs from every version of it on the d3 branch.
#
# D3 changes land on the d3 branch first and are then copied to main. Being a
# few commits behind is fine; editing packages/d3 on main is not.
set -euo pipefail

if ! git rev-parse --verify --quiet origin/d3 >/dev/null; then
  echo "No origin/d3 branch found, so there is nothing to compare."
  exit 0
fi

current=$(git rev-parse HEAD:packages/d3)
for commit in $(git rev-list origin/d3 -- packages/d3); do
  if [ "$(git rev-parse --verify --quiet "$commit:packages/d3" || true)" = "$current" ]; then
    echo "packages/d3 matches the d3 branch at ${commit:0:7}."
    exit 0
  fi
done

echo "packages/d3 does not match any version on the d3 branch." >&2
echo "Make D3 changes on the d3 branch, then copy them here:" >&2
echo "  git fetch origin d3 && git restore --source=origin/d3 --staged --worktree packages/d3" >&2
exit 1
