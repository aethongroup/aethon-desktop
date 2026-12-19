#!/usr/bin/env bash
# The pipe-status rule, scoped to what this push touches.
#
# lint-pipe-status.py has two modes. --only fails on the findings in the files it is given, which is the
# per-lane run it was written for. The tree-wide run is documented as "a count, not a gate" - and it was
# still exiting 1 on other lanes' NEW findings, so a push that touched one workflow was refused for debt in
# forty others. That is the shape that teaches a lane to bypass the gate.
#
# So the gate asks the question it can answer: of the shell and workflow files this push touches, does any
# pipeline read a filter's status instead of the check's? Files the push does not touch are not this lane's
# to answer for, and the tree-wide count still exists for the workflow that owns it.
set -uo pipefail

LIST=${CHANGED:-}
files=()
if [ -n "$LIST" ] && [ -f "$LIST" ]; then
  while IFS= read -r p; do
    case "$p" in
      *.sh|*.bash|*.yml|*.yaml) [ -f "$p" ] && files+=("$p") ;;
    esac
  done < "$LIST"
fi

if [ ${#files[@]} -eq 0 ]; then
  echo "PASS: this push touches no shell or workflow file, so there is no pipeline here to read"
  exit 0
fi

args=()
for f in "${files[@]}"; do args+=(--only "$f"); done
exec python3 tools/ci/lint-pipe-status.py "${args[@]}"
