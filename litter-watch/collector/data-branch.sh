#!/usr/bin/env bash
# Collected data lives on its own branch, as a single commit that is replaced
# on every run, so neither branch accumulates thousands of data commits.
#   data-branch.sh open <remote-url> <dir>   fetch the current data, if any
#   data-branch.sh save <remote-url> <dir>   publish the updated data
set -euo pipefail
BRANCH=litter-watch-data

case "$1" in
  open)
    git clone --quiet --depth 1 --single-branch --branch "$BRANCH" "$2" "$3" 2>/dev/null || mkdir -p "$3"
    ;;
  save)
    cd "$3"
    rm -rf .git
    git init --quiet --initial-branch "$BRANCH"
    git add visits.json
    git -c user.name="litter-watch" -c user.email="litter-watch@users.noreply.github.com" \
      commit --quiet -m "Latest data"
    git push --quiet --force "$2" "$BRANCH"
    echo "Published."
    ;;
esac
