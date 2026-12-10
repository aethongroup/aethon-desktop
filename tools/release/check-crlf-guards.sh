#!/usr/bin/env bash
# check-crlf-guards.sh - a check that compares a value read out of a file must not carry CRLF.
#
# Twice on 10 December a guard reported a defect that was in the guard: /tmp/app.log was written by Git
# Bash and read by Node as D:\tmp\app.log, and a manifest key read with `jq -r` carried a carriage return
# so 260 files looked missing from a tarball that held every one. Both looked like findings and neither
# was. This is the lint that keeps the second one from coming back one call site at a time.
#
# 0 nothing to fix, 1 a bare `jq -r` in a build script (route it through jqr), 3 nothing could be checked.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
command -v grep >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no grep here, so nothing was checked"; exit 3; }
files=$(ls "$HERE"/build-lucid-desktop-*.sh 2>/dev/null)
[ -n "$files" ] || { echo "COULD-NOT-RUN: no build scripts found beside $0, so nothing was checked"; exit 3; }
bad=0
for f in $files; do
  # A bare `jq -r` produces CRLF on a Windows runner; jqr() strips it, and an explicit tr -d '\r' is fine.
  hits=$(grep -n 'jq -r ' "$f" | grep -v 'jqr()' | grep -v "tr -d" || true)
  if [ -n "$hits" ]; then
    echo "FAIL: $f reads JSON with a bare jq -r, which ends the value with CRLF on Windows:"
    printf '%s\n' "$hits"
    bad=1
  fi
done
if [ $bad -eq 0 ]; then echo "PASS: every jq -r in the desktop build scripts goes through jqr() or strips CR"; exit 0; fi
exit 1
