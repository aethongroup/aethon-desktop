#!/bin/bash
# Run a sweep step's body, and make a red say why on the run page.
#
#   tools/ci/gate-step.sh "<step name>" <command...>
#   tools/ci/gate-step.sh "<step name>" <<'BODY'      # a whole body, as the step wrote it
#   ...shell...
#   BODY
#
# WHY THIS EXISTS. Measured 2026-12-30 on the hygiene full run 52639774754: 30 of its 33 failing jobs carried
# no annotation beyond the runner's own "Process completed with exit code N", and two said why. A page where a
# lint that fired and an instrument that could not run look identical reads as one shared cause, and the person
# reading it has nothing to act on but the count. The information existed - every lint prints its finding - but
# it was one click into a log that a receipt does not link.
#
# WHAT IT DOES, IN THIS ORDER. Run the body in a child bash with -e (the shell Actions uses for a `run:` step,
# so the body behaves exactly as it did). Capture its output and pass it through unchanged, so the step's own
# lines still land in the log and in the step summary. Then, and only when the exit was not zero:
#   - one ::error line, titled with the step's own name, carrying the body's last line that is not empty and
#     not an Actions command - the sentence the lint printed;
#   - exit 3 keeps the fleet's meaning: the title says "could not run" and the annotation says so too, because
#     a red and a could-not-run are not the same news;
#   - the exit code is passed through unchanged, so a caller that reads it (a gate, a receipt, this file's own
#     fixture) sees what the body said and not what this wrapper decided.
#
# IT NEVER ADDS A VERDICT. A body that exits 0 gets no annotation even if it printed FAIL: the body's own exit
# is the verdict, and this wrapper is a speaker, not a judge.
set -uo pipefail
name="${1:?usage: tools/ci/gate-step.sh \"<step name>\" <command...>}"
shift

work=$(mktemp -d)
rc=0
if [ "$#" -gt 0 ]; then
  "$@" 2>&1 | tee "$work/out"
  rc=${PIPESTATUS[0]}
else
  cat > "$work/body.sh"
  bash -e "$work/body.sh" 2>&1 | tee "$work/out"
  rc=${PIPESTATUS[0]}
fi

if [ "$rc" != 0 ]; then
  # THE LAST LINE THAT IS A SENTENCE, NOT A COMMAND. A body that ends with a cleanup or a summary line still
  # has its finding earlier; the last line that is not an Actions command and not empty is the best single
  # sentence available, and the log keeps the rest.
  last=$(grep -av '^##\[' "$work/out" | grep -av '^[[:space:]]*$' | tail -1 | cut -c1-400)
  [ -n "$last" ] || last="the step exited $rc and printed nothing, so what it measured was not said here"
  case "$rc" in
    3) title="$name - could not run" ;;
    *) title="$name" ;;
  esac
  echo "::error title=${title}::${last}"
fi
rm -rf "$work"
exit "$rc"
