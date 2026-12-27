#!/usr/bin/env bash
# A release may not be published on an opens gate that did not pass. A rule nobody has seen refuse is a
# sentence, so this drives all four states, including the one that shipped a crash: no verdict at all.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
CHECK="$ROOT/tools/ci/assert-opens-passed.sh"
TMP=$(mktemp -d "${TMPDIR:-/tmp}/opensassert.XXXXXX")
trap 'rm -rf "$TMP"' EXIT
fail() { echo "FAIL: $*"; exit 1; }
[ -f "$CHECK" ] || { echo "COULD-NOT-RUN: $CHECK is not in this tree"; exit 3; }

mkdir -p "$TMP/pass" "$TMP/fail" "$TMP/cnr" "$TMP/none" "$TMP/odd"
printf 'PASS\tthe app opened and drew a first frame\n' > "$TMP/pass/verdict.txt"
printf 'FAIL\tthe app did not draw a frame; the logcat excerpt above names why\n' > "$TMP/fail/verdict.txt"
printf 'COULD-NOT-RUN\tthe app was not measured on this machine, so nothing about the APK was decided\n' > "$TMP/cnr/verdict.txt"
: > "$TMP/none/other.txt"
printf 'PROBABLY\tnobody wrote this\n' > "$TMP/odd/verdict.txt"

out=$(bash "$CHECK" "$TMP/pass"); rc=$?
[ "$rc" = 0 ] || fail "a passing gate was refused (exit $rc): $out"
case "$out" in *'the opens gate passed'*) ;; *) fail "the pass did not say it passed: $out" ;; esac

out=$(bash "$CHECK" "$TMP/fail"); rc=$?
[ "$rc" = 1 ] || fail "a failing gate did not refuse the release (exit $rc): $out"
case "$out" in *'did not draw a frame'*) ;; *) fail "the failure did not carry the gate's reason: $out" ;; esac

out=$(bash "$CHECK" "$TMP/cnr"); rc=$?
[ "$rc" = 1 ] || fail "a gate that measured nothing did not refuse the release (exit $rc): $out"
case "$out" in *'did not measure the app'*) ;; *) fail "the could-not-run did not say what was unknown: $out" ;; esac

out=$(bash "$CHECK" "$TMP/none"); rc=$?
[ "$rc" = 1 ] || fail "a missing verdict did not refuse the release (exit $rc): $out"
case "$out" in *'left no verdict'*) ;; *) fail "a missing verdict was refused without saying so: $out" ;; esac

out=$(bash "$CHECK" "$TMP/odd"); rc=$?
[ "$rc" = 1 ] || fail "an unrecognised verdict did not refuse the release (exit $rc): $out"

out=$(bash "$CHECK" "$TMP/does-not-exist"); rc=$?
[ "$rc" = 3 ] || fail "an unreadable evidence directory was not COULD-NOT-RUN (exit $rc): $out"

echo "PASS: a passing gate publishes, and a failing, unmeasured, missing or unrecognised verdict all refuse the release by name"
