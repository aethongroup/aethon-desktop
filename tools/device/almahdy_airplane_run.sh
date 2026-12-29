#!/bin/bash
# The two airplane rows, on a phone with no signal.
#
# WHY THIS IS A FILE AND NOT A `script:` BLOCK. The shared android-emu action writes a caller's script input
# to a file and runs it with `sh` (run-gate.sh line 25: `sh "$1" 2>&1 | tee -a "$2"`), so inside such a block
# `set -o pipefail` is inert - dash does not have the option - and the block reads as protected while a
# pipeline's first failure goes unnoticed. tools/ci/lint-empty-verdict.py rule 4 flagged this block at line
# 2079 for exactly that on 2026-12-29. Moved here, the body gets `set -euo pipefail` in a shell that has all
# three options, and the block becomes the one line that calls it.
#
# EACH ROW RECORDS WHAT IT FOUND, AND THE JOB'S VERDICT IS DECIDED FROM THAT RECORD RATHER THAN BY THE FIRST
# NON-ZERO EXIT. Measured 2026-12-28 in run 327: the APK artifact was absent because the android job had failed
# for its own reason, this step printed COULD-NOT-RUN, and the runner turned its exit 3 into "##[error]The
# process '/usr/bin/sh' failed with exit code 3" - so a reader of the run's conclusion could not tell an
# inability to measure from a finding. Now: a row that refuses (rc=1) records FAIL and fails the job; a row
# that cannot be measured (rc=3) records COULD-NOT-RUN and does not.
#
# usage: ALMAHDY_VERSION=<version> bash tools/device/almahdy_airplane_run.sh
set -euo pipefail

VERSION="${ALMAHDY_VERSION:?ALMAHDY_VERSION is empty - the rows are asked for the version the build carries, and there is no default because a default here is a version that expires}"

mkdir -p ev-airplane
: > ev-airplane/verdict.txt
# A MISSING DIRECTORY IS AN ANSWER, NOT A CRASH. This file carries `set -euo pipefail`, and `find` on a directory
# that is not there exits 1 - so with pipefail the assignment below took the whole runner down before the sentence
# it exists to print, leaving an empty verdict and a red step for an inability to measure. That is the exact
# confusion the header above says was measured on 2026-12-28 and fixed; moving the block into this file with a
# stricter shell brought it back. Measured 2026-12-29 in the self-test's absent-artifact case: exit 1, empty
# ev-airplane/verdict.txt. The find is now allowed to say nothing.
APK=$(find apk -name '*.apk' 2>/dev/null | head -1 || true)
if [ -z "$APK" ]; then
  echo "COULD-NOT-RUN: the APK this job reads is not there (no .apk under apk/), so neither airplane row was measured. That is the ARTIFACT being absent, not a number going unmeasured - the opening row's fallback sentence is a different sentence for a different thing." | tee -a ev-airplane/verdict.txt
  echo "row=none rc=3" >> ev-airplane/verdict.txt
  echo "::warning title=COULD-NOT-RUN::the APK artifact is absent, so neither airplane row was measured"
  exit 0
fi

RC=0
for ROW in cached first; do
  r=0
  bash almahdy-android-src/gate/airplane.sh --case "$ROW" --apk "$APK" --version "$VERSION" --out ev-airplane || r=$?
  echo "row=$ROW rc=$r" >> ev-airplane/verdict.txt
  if [ "$r" -eq 1 ]; then RC=1; fi
  if [ "$r" -eq 3 ]; then echo "::warning title=COULD-NOT-RUN::the $ROW row was not measured, and the row's own sentence above says why"; fi
done
exit "$RC"
