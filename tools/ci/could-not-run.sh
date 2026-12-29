# could_not_run "<sentence>" ["<step id whose exit this reports>"]
#
# COULD-NOT-RUN means the measurement did not happen. A run whose measurement did
# not happen has not concluded anything, so it may not conclude success - it must
# fail, with the sentence that says what it could not measure.
#
# Why a function and not another hand-written branch: on 2026-12-26
# alhayat-room-files-column-frame.yml printed "COULD-NOT-RUN: the tree could not be
# read: syntax error", photographed the sign-in screen, wrote the frame, and
# concluded SUCCESS. The harness knew, said so, and the verdict did not carry it.
# There are 565 branches in this repo's workflows that print COULD-NOT-RUN; 55 of
# them end in `exit 0` and 181 reach no non-zero exit at all (tools/ci/
# could-not-run-exits.py, 2026-12-29). Hand-writing the same four lines 565 times
# is how one of them came to say `exit 0`.
#
# THE SECOND ARGUMENT IS A STEP ID, NOT A PATH. A verdict step that reports a
# conclusion it did not itself measure must name the step whose exit it is
# reporting (e.g. "steps.measure.outcome"), because a file can be written by any
# of three steps and a reader cannot tell which. The shape to copy is
# alhayat-glass.yml: it reads GLASS_EXIT and has a separate arm for "the run's own
# exit code was not read".
#
# Usage, sourced by a workflow step:
#   source tools/ci/could-not-run.sh
#   [ -s "$f" ] || could_not_run "the proof ended without writing a verdict" steps.proof
#
# Exit status is always 3, so a caller can distinguish could-not-run (3) from a
# real finding (1) in a step that checks both.
could_not_run() {
  local sentence="${1:-}" source="${2:-}"
  if [ -z "$sentence" ]; then
    sentence="a step called could_not_run with no sentence, so it cannot say what it could not measure"
  fi
  if [ -n "$source" ]; then
    printf 'COULD-NOT-RUN: %s (reported from step: %s)\n' "$sentence" "$source"
  else
    printf 'COULD-NOT-RUN: %s\n' "$sentence"
  fi
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    {
      printf '### COULD-NOT-RUN\n\n%s\n\n' "$sentence"
      if [ -n "$source" ]; then
        printf 'Reported from step `%s`. ' "$source"
      fi
      printf 'This run measured nothing here, so it has concluded nothing about the thing this step exists to check.\n'
    } >> "$GITHUB_STEP_SUMMARY"
  fi
  exit 3
}

# could_not_run_soft: the same sentence, for a step whose job is to collect
# evidence rather than to decide (logcat, a server log). It records the absence in
# the job summary and returns non-zero to the caller, which decides. Never use it
# where the absence would change a verdict - that is what could_not_run is for.
could_not_run_soft() {
  local sentence="${1:-}" source="${2:-}"
  printf 'COULD-NOT-RUN: %s%s\n' "$sentence" "${source:+ (reported from step: $source)}"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    printf '### COULD-NOT-RUN (evidence only)\n\n%s\n' "$sentence" >> "$GITHUB_STEP_SUMMARY"
  fi
  return 3
}
