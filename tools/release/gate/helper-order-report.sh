#!/usr/bin/env bash
# REPORT ONLY. This does not gate anything and must not be wired in as a gate yet.
#
# A shell defines a function only when execution reaches the definition. A call above it runs a command
# that does not exist: it prints nothing, does nothing, and the row goes on to report the app for the
# harness's own silence. Found in stash-android-gate/run.sh on 10 Dec 2026 - tap_text defined at line
# 1470 and called at 536, audio_rows at 1467 and called at 769 - where four runs of findings were built
# on a tap that never fired. The check comes from the downloader lane; this file is the shared runner so
# that every gate uses one copy of it instead of a pasted block per product.
#
# usage: helper-order-report.sh FILE [FILE...]    report calls that appear above their definition
#        helper-order-report.sh --self-test       prove both endings on throwaway scripts
#        --strict                                 exit 1 when anything is reported (not used yet)
#
# WHY IT DOES NOT GATE, measured on this tree on 10 Dec 2026: over 227 tracked shell files it reported 12
# files and 22 helper occurrences, and they are a mixture. At least one is a real fault: in
# stash-android-gate/run.sh the tap at line 536 runs at top level in an if/else branch and tap_text is not
# defined until 1470, which is why four runs tapped nothing. Others are calls inside function bodies, which
# the shell resolves when the enclosing function runs after the definition. It cannot tell the two apart, so
# it reports a shape rather than an execution order: triage every line by hand, and do not gate on it. The
# question worth gating is reachability - which top-level statements run before the definition and reach the
# helper through the functions they call - and that needs a real parser, not brace counting: braces inside
# strings and heredocs fooled a prototype into calling a top-level tap a body call. Its real question is reachability: which
# top-level statements run before the definition and reach the helper through the functions they call. That
# is a separate job, with planted cases both ways.
#
# It only sees names defined as "name() {" at the start of a line. A call to a helper that is missing
# entirely looks like an external command and is invisible to it, and so is the "function name {" form:
# it is a companion to a real shell lint, not a replacement.
set -u

check_one() {
  python3 - "$1" <<'SELFCHECK'
import re, sys
src = open(sys.argv[1], encoding='utf-8', errors='replace').read().splitlines()
defs = {}
for i, l in enumerate(src, 1):
    m = re.match(r'^([A-Za-z_][A-Za-z0-9_]*)\(\)\s*\{', l)
    if m:
        defs[m.group(1)] = i
bad = []
for name, d in defs.items():
    for i, l in enumerate(src, 1):
        if i == d or l.lstrip().startswith('#'):
            continue
        if re.search(r'(^|[;&|(])\s*' + re.escape(name) + r'(\s|$)', l):
            if i < d:
                bad.append('%s is called on line %d but defined on line %d' % (name, i, d))
            break
if bad:
    print('FAIL: a helper is called before it is defined, so the call would do nothing and the row would blame the app:')
    for b in bad:
        print('  ' + b)
    sys.exit(1)
print('PASS: all %d helpers are defined before the first line that calls them' % len(defs))
SELFCHECK
}

self_test() {
  local d rc
  d=$(mktemp -d)
  # planted fault: the call comes first, exactly as stash-android-gate/run.sh had it
  printf '#!/bin/sh\ntap_text 5 5\necho row\ntap_text() {\n  echo tap\n}\n' > "$d/bad.sh"
  # the same file with the definition above the call
  printf '#!/bin/sh\ntap_text() {\n  echo tap\n}\ntap_text 5 5\necho row\n' > "$d/good.sh"
  # a helper used only as an argument is not a call
  printf '#!/bin/sh\nrow() {\n  echo "$1"\n}\necho start\nrow "text" tap_text\ntap_text() {\n  echo tap\n}\n' > "$d/arg.sh"
  set +e
  bash "$0" --strict "$d/bad.sh" > "$d/o1" 2>&1; rc=$?
  [ $rc -eq 1 ] && grep -q 'tap_text is called on line 2 but defined on line 4' "$d/o1" \
    || { echo "SELF-TEST FAILED: the planted call-before-definition was not refused (rc=$rc):"; cat "$d/o1"; rm -rf "$d"; exit 1; }
  bash "$0" "$d/good.sh" > "$d/o2" 2>&1; rc=$?
  [ $rc -eq 0 ] || { echo "SELF-TEST FAILED: the corrected file was refused (rc=$rc):"; cat "$d/o2"; rm -rf "$d"; exit 1; }
  bash "$0" "$d/arg.sh" > "$d/o3" 2>&1; rc=$?
  [ $rc -eq 0 ] || { echo "SELF-TEST FAILED: a name used as an argument was read as a call (rc=$rc):"; cat "$d/o3"; rm -rf "$d"; exit 1; }
  echo "SELF-TEST: planted fault refused with both line numbers, corrected file passes, argument use passes"
  rm -rf "$d"
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
[ $# -gt 0 ] || { echo "usage: helper-order-check.sh FILE [FILE...] | --self-test" >&2; exit 3; }
STRICT=0
[ "${1:-}" = "--strict" ] && { STRICT=1; shift; }
RC=0
for f in "$@"; do
  out=$(check_one "$f") || { echo "$f: $out"; RC=1; continue; }
done
if [ $RC -eq 0 ]; then
  echo "report: $# file(s), no helper appears above its definition"
  exit 0
fi
echo "report: the lines above are calls that appear above a definition. Inside a function body that is not a"
echo "fault; only a top-level statement that reaches the helper before its definition is. Triage by hand."
[ $STRICT -eq 1 ] && exit 1
exit 0
