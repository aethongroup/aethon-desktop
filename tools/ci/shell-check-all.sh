#!/usr/bin/env bash
# Every .sh under a directory parses, and the one that does not is named with bash's own message.
#
#   shell-check-all.sh [dir]      default: tools/
#
# `bash -n` reads the file and reports syntax errors without running anything, which is the whole check: a
# script that does not parse cannot be run, and nothing else in this gate would notice. The sibling rule
# node-check-all.sh does the same for .mjs and .js; this is the other half, and it exists because the file
# that every push goes through was edited on 2026-12-21 with only a person's memory standing between it and
# main.
set -uo pipefail
DIR=${1:-tools}
[ -d "$DIR" ] || { echo "COULD-NOT-RUN: $DIR is not a directory, so nothing was parsed"; exit 3; }
n=0; bad=0
while IFS= read -r f; do
  n=$((n + 1))
  if ! out=$(bash -n "$f" 2>&1); then
    bad=$((bad + 1))
    printf 'FAIL %s: %s\n' "$f" "$(printf '%s' "$out" | head -3 | tr '\n' ' ')"
  fi
done < <(find "$DIR" -name '*.sh' -type f -not -path '*/node_modules/*' | sort)
if [ "$bad" -gt 0 ]; then
  echo "shell-parses: $bad of $n file(s) under $DIR do not parse"
  exit 1
fi
echo "shell-parses: $n file(s) under $DIR parse"
exit 0
