#!/usr/bin/env bash
# Restore the git remote and full history after a workspace snapshot.
#
# Why this exists: workspace snapshots exclude .git/config, so the `origin`
# remote and the branch upstream disappear. The clone can also be shallow
# (.git/shallow), which hides older commits and makes the branch look behind.
# Running this script is safe to repeat. It contains no credentials.
set -euo pipefail

cd "$(dirname "$0")/.."

REPO_URL="https://github.com/Quavyl1/friendshotel.git"

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "$REPO_URL"
  echo "added remote origin -> $REPO_URL"
fi

if [ -f .git/shallow ]; then
  git fetch -q --unshallow origin
  echo "unshallowed history"
fi

git fetch -q origin

if git rev-parse --verify -q origin/main >/dev/null; then
  git branch --set-upstream-to=origin/main >/dev/null 2>&1 || true
fi

git status -sb | head -1
