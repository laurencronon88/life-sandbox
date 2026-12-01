#!/usr/bin/env bash
# Visit data lives on its own branch so the main branch history stays clean.
#   data-branch.sh open <remote-url> <dir>   check the branch out (or start it)
#   data-branch.sh save <dir>                commit and push if anything changed
set -euo pipefail
BRANCH=litter-watch-data

case "$1" in
  open)
    if ! git clone --quiet --depth 1 --single-branch --branch "$BRANCH" "$2" "$3" 2>/dev/null; then
      git init --quiet --initial-branch "$BRANCH" "$3"
      git -C "$3" remote add origin "$2"
    fi
    ;;
  save)
    cd "$2"
    git add visits.json
    if git diff --cached --quiet; then
      echo "No new visits."
    else
      git -c user.name="litter-watch" -c user.email="litter-watch@users.noreply.github.com" \
        commit --quiet -m "Update visits"
      git push --quiet origin "$BRANCH"
      echo "Published."
    fi
    ;;
esac
