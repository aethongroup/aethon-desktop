#!/usr/bin/env bash
# Read a secret and refuse if it is not there, in one place, for every workflow that touches one.
#
# Why this exists: 156 workflows in this repository reference CF_API_TOKEN, CLOUDFLARE_API_TOKEN or
# RELEASE_TOKEN, and six of them carry any emptiness check at all. A lane that cannot read its token must
# refuse or classify - never report clean - and the failures that opened this were all a green that should
# have been red: a token that was empty for one scheduled run, a mount that vanished after a sandbox restart,
# a weaker token that replaced a verified one and was read as success. Every one of those was caught by a
# person noticing, not by the pipeline.
#
# usage:
#   require-secret.sh <NAME> --why "<what this run needs it for>" [--probe "<command>"] [--min-length N]
#   require-secret.sh --assert-guarded <NAME>...
#   require-secret.sh --self-test
#
# exit: 0 the value is there and the probe passed; 3 it is empty, too short, or the probe failed;
#       1 misuse of this script itself. 3 is COULD-NOT-RUN on purpose: a missing credential is not a verdict
#       about the product, and it is not a pass either.
#
# The value is never printed, never logged and never written anywhere. What it leaves behind is a marker in
# $RUNNER_TEMP/secret-guard/<NAME> holding the name, the time and the length - enough for a later step to
# prove the guard ran, and nothing that would matter if it leaked.
set -uo pipefail

MARKER_DIR="${SECRET_GUARD_DIR:-${RUNNER_TEMP:-/tmp}/secret-guard}"

marker_for() { printf '%s/%s' "$MARKER_DIR" "$1"; }

usage() {
  sed -n '3,26p' "$0" | sed 's/^# \{0,1\}//'
}

self_test() {
  local bad=0
  local st
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; return 3; }

  # 1. an empty value is refused, and the refusal names the secret and why it was needed
  out=$(SECRET_GUARD_DIR="$st" EMPTY_ONE="" bash "$0" EMPTY_ONE --why "the Pages deploy" 2>&1); rc=$?
  [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'EMPTY_ONE' && printf '%s' "$out" | grep -q 'the Pages deploy' \
    && echo "PASS self-test: an empty secret exits 3 and names the secret and the reason" \
    || { bad=$((bad+1)); echo "SELF-TEST FAIL: an empty secret gave rc=$rc and said: $out"; }
  [ -f "$st/EMPTY_ONE" ] && { bad=$((bad+1)); echo "SELF-TEST FAIL: an empty secret still left a marker, so a later step would think the guard passed"; }

  # 2. an unset variable is the same thing, not a crash
  out=$(SECRET_GUARD_DIR="$st" bash -c 'unset UNSET_ONE; bash "'"$0"'" UNSET_ONE --why "x"' 2>&1); rc=$?
  [ "$rc" = 3 ] || { bad=$((bad+1)); echo "SELF-TEST FAIL: an unset secret gave rc=$rc, wanted 3"; }

  # 3. a value that is there passes, leaves a marker, and the marker does not carry the value
  out=$(SECRET_GUARD_DIR="$st" PRESENT_ONE="s3cr3t-value-not-to-be-printed" bash "$0" PRESENT_ONE --why "the Pages deploy" 2>&1); rc=$?
  [ "$rc" = 0 ] || { bad=$((bad+1)); echo "SELF-TEST FAIL: a present secret gave rc=$rc: $out"; }
  printf '%s' "$out" | grep -q 's3cr3t' && { bad=$((bad+1)); echo "SELF-TEST FAIL: the guard printed the secret"; }
  [ -f "$st/PRESENT_ONE" ] || { bad=$((bad+1)); echo "SELF-TEST FAIL: a present secret left no marker"; }
  grep -q 's3cr3t' "$st/PRESENT_ONE" 2>/dev/null && { bad=$((bad+1)); echo "SELF-TEST FAIL: the marker carries the secret"; }

  # 4. a probe that fails refuses, and says which probe - a token that authenticates and then cannot read the
  #    thing it was given for is the shape that read as success on 2026-12-16
  out=$(SECRET_GUARD_DIR="$st" PRESENT_TWO="x" bash "$0" PRESENT_TWO --why "KV" --probe 'false' 2>&1); rc=$?
  [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'probe' \
    && echo "PASS self-test: a failed probe exits 3 and names the probe" \
    || { bad=$((bad+1)); echo "SELF-TEST FAIL: a failed probe gave rc=$rc and said: $out"; }
  [ -f "$st/PRESENT_TWO" ] && { bad=$((bad+1)); echo "SELF-TEST FAIL: a failed probe still left a marker"; }

  # 5. a probe that passes passes
  out=$(SECRET_GUARD_DIR="$st" PRESENT_THREE="x" bash "$0" PRESENT_THREE --why "KV" --probe 'true' 2>&1); rc=$?
  [ "$rc" = 0 ] || { bad=$((bad+1)); echo "SELF-TEST FAIL: a passing probe gave rc=$rc: $out"; }

  # 6. --min-length refuses a value that is there but obviously truncated
  out=$(SECRET_GUARD_DIR="$st" SHORT_ONE="ab" bash "$0" SHORT_ONE --why "x" --min-length 10 2>&1); rc=$?
  [ "$rc" = 3 ] || { bad=$((bad+1)); echo "SELF-TEST FAIL: a too-short secret gave rc=$rc, wanted 3"; }

  # 7. the assertion: a run that never called the guard cannot pass it
  out=$(SECRET_GUARD_DIR="$st" bash "$0" --assert-guarded PRESENT_ONE 2>&1); rc=$?
  [ "$rc" = 0 ] || { bad=$((bad+1)); echo "SELF-TEST FAIL: a guarded secret failed the assertion: $out"; }
  out=$(SECRET_GUARD_DIR="$st" bash "$0" --assert-guarded NEVER_GUARDED 2>&1); rc=$?
  [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'NEVER_GUARDED' \
    && echo "PASS self-test: a secret the guard never read fails the assertion" \
    || { bad=$((bad+1)); echo "SELF-TEST FAIL: an unguarded secret passed the assertion (rc=$rc): $out"; }

  rm -rf "$st"
  if [ "$bad" = 0 ]; then
    echo "SELF-TEST PASS: 7 cases - empty and unset refuse with the name and the reason, a present value passes and leaves a marker that carries no value, a failed probe refuses and a passing one does not, a too-short value refuses, and a secret the guard never read fails --assert-guarded"
    return 0
  fi
  echo "SELF-TEST FAILED: $bad case(s)"
  return 1
}

[ $# -ge 1 ] || { usage >&2; exit 1; }
if [ "$1" = "--self-test" ]; then self_test; exit $?; fi

if [ "$1" = "--assert-guarded" ]; then
  shift
  [ $# -ge 1 ] || { echo "FAIL: --assert-guarded needs at least one secret name" >&2; exit 1; }
  missing=()
  for n in "$@"; do [ -f "$(marker_for "$n")" ] || missing+=("$n"); done
  if [ "${#missing[@]}" -gt 0 ]; then
    echo "COULD-NOT-RUN: this run never read ${missing[*]}, so whatever it produced is not evidence about them. Every secret a run depends on is read through tools/ci/require-secret.sh before the step that needs it, and this assertion is what makes a run that skipped that impossible to report as success." >&2
    exit 3
  fi
  echo "guarded: ${*} - each one was read by require-secret.sh in this run"
  exit 0
fi

NAME="$1"; shift
WHY=""; PROBE=""; MINLEN=1
while [ $# -gt 0 ]; do
  case "$1" in
    --why) WHY="${2:?--why needs a sentence}"; shift 2 ;;
    --probe) PROBE="${2:?--probe needs a command}"; shift 2 ;;
    --min-length) MINLEN="${2:?--min-length needs a number}"; shift 2 ;;
    *) echo "FAIL: unknown argument '$1'" >&2; exit 1 ;;
  esac
done

VALUE="${!NAME-}"
if [ -z "$VALUE" ]; then
  echo "COULD-NOT-RUN: $NAME is empty or unset, and this run needs it for ${WHY:-a step that does not say why}. A lane that cannot read its credential must refuse, not report clean: an empty secret and a credential that was never meant for this run look identical from here, so nothing about the product is concluded." >&2
  exit 3
fi
if [ "${#VALUE}" -lt "$MINLEN" ]; then
  echo "COULD-NOT-RUN: $NAME is ${#VALUE} character(s) and at least $MINLEN are expected, so it is there but it is not the value this run was given. Needed for ${WHY:-a step that does not say why}." >&2
  exit 3
fi
if [ -n "$PROBE" ]; then
  if ! out=$(bash -c "$PROBE" 2>&1); then
    echo "COULD-NOT-RUN: $NAME is set but the probe failed, so the credential cannot do what this run needs it for (${WHY:-no reason given}). A token that authenticates and then refuses a permission is not a missing token and it is not a working one - nothing is concluded about the product. The probe: $PROBE" >&2
    printf '%s\n' "$out" | tail -5 | sed 's/^/  /' >&2
    exit 3
  fi
fi

mkdir -p "$MARKER_DIR"
# The marker carries the name, the time and the length. Never the value, not a hash of it either: a hash of a
# low-entropy string is a dictionary away from the string.
printf 'secret=%s\nread_at=%s\nlength=%d\nwhy=%s\n' "$NAME" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${#VALUE}" "${WHY:-unspecified}" > "$(marker_for "$NAME")"
echo "$NAME is set (${#VALUE} characters) and the guard passed; needed for ${WHY:-a step that did not say why}"
exit 0
