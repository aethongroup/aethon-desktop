#!/usr/bin/env bash
# Every step that asks the download feed must name the feed host.
#
# On 2026-12-19 the desktop publish job's announce step called feed-ask-step.sh without FEED_BASE. The
# instrument refuses to guess which feed it is asking about - correctly - so the step ended with
# "COULD-NOT-RUN: FEED_BASE is not set" AFTER lucid-desktop-v1.10.77 was already public: a shipped release
# reported as a failed publish, for a variable the caller forgot.
#
# The instrument's refusal is right; the caller was wrong. This is the check that a caller cannot be
# wrong quietly: any step in any workflow that runs feed-ask-step.sh or feed-readback-step.sh must have
# FEED_BASE in the same step - in its env block, or on the command line.
#
# SCOPE, said plainly: LUCID's own workflows were fixed (the desktop announce step names the host now).
# The survey also finds four files in other lanes - forge-desktop2, forge-mac-1017, prism-android-1060-gate,
# prism-desk-1061 - with the same latent fault. Those are not mine to edit, so by default this REPORTS and
# exits 0; --strict turns a finding into exit 1 for a lane that wants it enforced on its own files.
#
# usage: bash tools/ci/feed-base-check.sh [dir] [--strict]
# exit: 0 nothing found (or found and not strict), 1 a caller does not name the feed under --strict,
#       2 nothing to check
set -uo pipefail
DIR="${1:-.github/workflows}"; STRICT=false
[ "${2:-}" = "--strict" ] && STRICT=true
[ -d "$DIR" ] || { echo "COULD-NOT-RUN: $DIR is not a directory, so no workflow was read"; exit 2; }
mapfile -t FILES < <(ls "$DIR"/*.yml "$DIR"/*.yaml 2>/dev/null)
[ "${#FILES[@]}" -gt 0 ] || { echo "COULD-NOT-RUN: no workflow files under $DIR"; exit 2; }

FAILS=0; CALLERS=0
# File-level, not step-level: a workflow may set FEED_BASE in a job's env and call the feed from a step,
# and a check that reads only the step would report that as missing. Coarse on purpose - what it catches is
# a workflow that never names the host at all, which is the case that shipped a red publish on 2026-12-19.
for f in "${FILES[@]}"; do
  n=$(grep -c -e "feed-ask-step\.sh" -e "feed-readback-step\.sh" "$f" 2>/dev/null); n=${n:-0}
  [ "$n" -gt 0 ] || continue
  CALLERS=$((CALLERS + n))
  if ! grep -q 'FEED_BASE' "$f"; then
    echo "FAIL: $f runs a feed step ($n call(s)) and never names FEED_BASE"
    FAILS=$((FAILS+1))
  fi
done

if [ "$CALLERS" -eq 0 ]; then echo "COULD-NOT-RUN: no workflow calls the feed steps, so this check measured nothing"; exit 2; fi
if [ "$FAILS" -gt 0 ]; then
  echo "RESULT: $FAILS workflow file(s) call the feed without naming it"
  [ "$STRICT" = true ] && exit 1
  echo "  reported, not enforced (pass --strict to make this an exit 1)"
  exit 0
fi
echo "RESULT: every feed caller names FEED_BASE ($CALLERS call(s) across ${#FILES[@]} workflow file(s))"
