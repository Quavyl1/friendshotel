#!/usr/bin/env bash
# Push the current branch to origin/main.
#
# The token is read from the GITHUB_TOKEN environment variable for this run only.
# It is never written to disk, to git config, or to the output. Usage:
#   GITHUB_TOKEN=... bash scripts/push.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${GITHUB_TOKEN:-}" ]; then
  echo "Set GITHUB_TOKEN for this push (it is not stored)." >&2
  exit 1
fi

bash scripts/repo-setup.sh >/dev/null

git fetch -q origin main

if ! git merge-base --is-ancestor origin/main HEAD; then
  echo "origin/main has commits that HEAD does not. Rebase or merge first; refusing to push." >&2
  exit 1
fi

ahead=$(git rev-list --count origin/main..HEAD)
if [ "$ahead" = "0" ]; then
  echo "Nothing to push: HEAD equals origin/main."
  exit 0
fi

AUTH=$(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)
git -c "http.extraheader=Authorization: Basic $AUTH" push -q origin HEAD:refs/heads/main
unset AUTH

echo "pushed $ahead commit(s) to origin/main"
git ls-remote origin refs/heads/main | cut -f1
git rev-parse HEAD
