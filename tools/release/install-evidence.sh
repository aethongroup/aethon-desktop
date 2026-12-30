#!/usr/bin/env bash
# install-evidence.sh - a published APK's body says whether anything ever opened it, or it does not publish.
#
# WHY THIS EXISTS. Measured 2026-12-29 over 437 published android releases (tag list from git refs, each
# release read by tag): 16 said the bytes were installed on a device or emulator with the version named, 67
# said plainly that they were not measured, and 354 said neither. A person downloading one of those 354 gets an
# APK nobody has ever opened, and the body does not tell them that. Rewriting history is a different debt; this
# is the rule for the NEXT publish, in one place, so the thirteenth publish path inherits it.
#
# TWO ACCEPTABLE OUTCOMES, AND SILENCE IS NOT ONE OF THEM:
#   --proof FILE     a device or emulator step wrote this, and it names the device and the version it installed.
#                    The body gets "Installed on <device> at <version> ..." built from that file, not typed.
#   --not-measured   nothing ran these bytes. The body gets ONE sentence, the same words everywhere.
# Neither given, or both given, is a refusal: a publish that cannot say which it is must not go out.
#
# USAGE
#   install-evidence.sh --body FILE --version V (--proof FILE | --not-measured)
#   install-evidence.sh --self-test
#
# The body file is appended to, never rewritten: whatever the publish already says stays.
# EXIT: 0 the sentence was added; 1 refused (neither or both, or a proof that does not match the version);
#       2 the invocation itself is wrong.
set -uo pipefail

SENTENCE='Not measured: no device or emulator ran these bytes; nothing was measured on a device for this build.'

usage() { echo "usage: install-evidence.sh --body FILE --version V (--proof FILE | --not-measured) | --self-test" >&2; exit 2; }

run() {
  local body='' version='' proof='' apk='' notmeasured=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --body) body="${2:-}"; shift 2 ;;
      --version) version="${2:-}"; shift 2 ;;
      --proof) proof="${2:-}"; shift 2 ;;
      --apk) apk="${2:-}"; shift 2 ;;
      --not-measured) notmeasured=1; shift ;;
      *) echo "FAIL: unknown argument '$1'" >&2; usage ;;
    esac
  done
  [ -n "$body" ] || { echo "FAIL: --body is required, because the sentence goes in the body"; exit 2; }
  [ -f "$body" ] || { echo "FAIL: the body file '$body' does not exist, so nothing could be appended to it"; exit 2; }
  [ -n "$version" ] || { echo "FAIL: --version is required, so the sentence can name what was measured"; exit 2; }
  if [ "$notmeasured" = "1" ] && [ -n "$proof" ]; then
    echo "FAIL: both --proof and --not-measured were given. A publish measured the install or it did not; it cannot be both, and this step will not guess which."
    exit 1
  fi
  if [ "$notmeasured" != "1" ] && [ -z "$proof" ]; then
    echo "FAIL: neither --proof nor --not-measured was given, so this publish would go out saying nothing about whether anything opened these bytes. That silence is the defect this step exists to end: give the proof the device step wrote, or say plainly that nothing was measured."
    exit 1
  fi
  # IDEMPOTENT, BECAUSE TWO PLACES NOW WRITE IT. The create path and the annotate-platforms step both call this,
  # and a body that says it twice reads as a template that ran twice. A sentence already there is left alone.
  if grep -qF "$SENTENCE" "$body" 2>/dev/null; then
    echo "install evidence: the body already says it was not measured; nothing added"
    return 0
  fi
  if [ "$notmeasured" = "1" ]; then
    printf '\n%s\n' "$SENTENCE" >> "$body"
    # THE COUNT IS WRITTEN WHERE A SURVEY CAN READ IT, NOT INFERRED FROM EIGHT DEFAULTS. Until 2026-12-30
    # eight publishing workflows carried an if/else on $INSTALL_PROOF, a name nothing in the repository
    # writes, so every run took the else branch and nobody could tell "this product chose not to measure"
    # from "the measurement was never wired". The branches are gone; this line is the record, one per run,
    # in the run's own summary, and the same words everywhere.
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
      printf 'install evidence: NOT MEASURED for %s - no device or emulator ran these bytes.\n' "$version" >> "$GITHUB_STEP_SUMMARY"
    fi
    echo "install evidence: the body now says it was not measured"
    return 0
  fi
  [ -f "$proof" ] || { echo "FAIL: the proof file '$proof' does not exist. An absent record is not a measurement: say --not-measured instead if nothing ran."; exit 1; }
  local device pversion
  device=$(python3 - "$proof" <<'PY'
import json,sys
try: d=json.load(open(sys.argv[1]))
except Exception: print(''); raise SystemExit(0)
for k in ('device','emulator','avd','runner','api','deviceName'):
    if d.get(k): print(str(d[k])); break
else: print('')
PY
)
  pversion=$(python3 - "$proof" <<'PY'
import json,sys
try: d=json.load(open(sys.argv[1]))
except Exception: print(''); raise SystemExit(0)
for k in ('version','versionName','version_name'):
    if d.get(k): print(str(d[k])); break
else: print('')
PY
)
  [ -n "$device" ] || { echo "FAIL: the proof file '$proof' names no device or emulator, so it is not evidence that these bytes were installed anywhere"; exit 1; }
  [ -n "$pversion" ] || { echo "FAIL: the proof file '$proof' names no version, so it cannot say what was installed"; exit 1; }
  if [ "$pversion" != "$version" ]; then
    echo "FAIL: the proof says version $pversion and this publish is $version. A measurement of a different build is not a measurement of this one."
    exit 1
  fi
  # THE DIGEST IS THE LINK BETWEEN THE PROOF AND THE BYTES. Without it a proof of "version 1.5.329 on
  # emulator-5554" could be about a different build of the same version - which is exactly the confusion
  # this whole step exists to end. Given --apk, the proof must name the digest of that file.
  if [ -n "$apk" ]; then
    [ -f "$apk" ] || { echo "FAIL: the apk '$apk' is not there, so the proof cannot be tied to the bytes being published"; exit 1; }
    local psha asha
    psha=$(python3 - "$proof" <<'PY2'
import json,sys
try: d=json.load(open(sys.argv[1]))
except Exception: print(''); raise SystemExit(0)
print(d.get('sha256') or '')
PY2
)
    asha=$(sha256sum "$apk" | cut -d' ' -f1)
    [ -n "$psha" ] || { echo "FAIL: the proof '$proof' names no sha256, so it is not tied to any bytes"; exit 1; }
    if [ "$psha" != "$asha" ]; then
      echo "FAIL: the proof says the installed bytes were sha256 $psha and the file being published is $asha. A device that installed a different build is not a measurement of this one."
      exit 1
    fi
  fi
  printf '\nInstalled on %s at version %s before this release, by the step that ran these bytes.\n' "$device" "$version" >> "$body"
  echo "install evidence: the body now names $device at $version"
}

self_test() {
  local bad=0 d f cases=0
  d=$(mktemp -d)
  ok() { cases=$((cases+1)); if [ "$1" = "$2" ]; then printf 'ok   %s\n' "$3"; else printf 'FAIL self-test: %s (got %s, wanted %s)\n' "$3" "$1" "$2"; bad=$((bad+1)); fi; }
  # 1. neither given: refused, and nothing appended
  f="$d/b1"; printf 'body\n' > "$f"
  "$0" --body "$f" --version 1.0.0 >/dev/null 2>&1; ok "$?" 1 'a publish that says neither is refused'
  ok "$(wc -l < "$f")" 1 'a refused publish appends nothing'
  # 2. not-measured: the one sentence, appended
  f="$d/b2"; printf 'body\n' > "$f"
  "$0" --body "$f" --version 1.0.0 --not-measured >/dev/null 2>&1; ok "$?" 0 'not-measured is accepted'
  grep -q '^Not measured: no device or emulator ran these bytes' "$f"; ok "$?" 0 'not-measured writes the one sentence'
  # 3. both: refused
  f="$d/b3"; printf 'body\n' > "$f"; printf '{"device":"emulator-5554","version":"1.0.0"}\n' > "$d/p3.json"
  "$0" --body "$f" --version 1.0.0 --proof "$d/p3.json" --not-measured >/dev/null 2>&1; ok "$?" 1 'both is refused rather than resolved'
  # 4. a good proof: the body names the device and version
  f="$d/b4"; printf 'body\n' > "$f"
  "$0" --body "$f" --version 1.0.0 --proof "$d/p3.json" >/dev/null 2>&1; ok "$?" 0 'a proof with a device and the right version is accepted'
  grep -q 'Installed on emulator-5554 at version 1.0.0' "$f"; ok "$?" 0 'the body names the device and the version'
  # 5. a proof for another version: refused
  f="$d/b5"; printf 'body\n' > "$f"
  "$0" --body "$f" --version 2.0.0 --proof "$d/p3.json" >/dev/null 2>&1; ok "$?" 1 'a proof of a different version is refused'
  # 6. a proof that names no device: refused
  f="$d/b6"; printf 'body\n' > "$f"; printf '{"version":"1.0.0"}\n' > "$d/p6.json"
  "$0" --body "$f" --version 1.0.0 --proof "$d/p6.json" >/dev/null 2>&1; ok "$?" 1 'a proof naming no device is refused'
  # 7. a proof file that does not exist: refused, and the message says an absent record is not a measurement
  f="$d/b7"; printf 'body\n' > "$f"
  out=$("$0" --body "$f" --version 1.0.0 --proof "$d/missing.json" 2>&1); ok "$?" 1 'a missing proof file is refused'
  case "$out" in *'absent record is not a measurement'*) ok yes yes 'the refusal says an absent record is not a measurement';; *) ok no yes 'the refusal says an absent record is not a measurement';; esac
  # 8. a body file that does not exist: the invocation is wrong, not the publish
  "$0" --body "$d/nope" --version 1.0.0 --not-measured >/dev/null 2>&1; ok "$?" 2 'a missing body file is an invocation error'
  # 9a. a proof whose digest is the published file's is accepted, and the body says so
  f="$d/b9a"; printf 'body\n' > "$f"; printf 'bytes here\n' > "$d/apk9a"
  _sha=$(sha256sum "$d/apk9a" | cut -d' ' -f1)
  printf '{"device":"emulator-5554","version":"1.0.0","sha256":"%s"}\n' "$_sha" > "$d/p9a.json"
  "$0" --body "$f" --version 1.0.0 --proof "$d/p9a.json" --apk "$d/apk9a" >/dev/null 2>&1; ok "$?" 0 'a proof whose digest is the published file is accepted'
  # 9b. a proof of the same version but another build is refused
  f="$d/b9b"; printf 'body\n' > "$f"; printf 'different bytes\n' > "$d/apk9b"
  out=$("$0" --body "$f" --version 1.0.0 --proof "$d/p9a.json" --apk "$d/apk9b" 2>&1); ok "$?" 1 'a proof of another build of the same version is refused'
  case "$out" in *'not a measurement of this one'*) ok yes yes 'the refusal says a different build is not a measurement of this one';; *) ok no yes 'the refusal says a different build is not a measurement of this one';; esac
  # 9c. a proof that names no digest is refused when --apk is given
  f="$d/b9c"; printf 'body\n' > "$f"
  "$0" --body "$f" --version 1.0.0 --proof "$d/p3.json" --apk "$d/apk9a" >/dev/null 2>&1; ok "$?" 1 'a proof naming no digest is refused when the bytes are named'
  # 10. the not-measured count reaches the run summary, once, and names the version
  f="$d/b10"; printf 'body\n' > "$f"; SUM="$d/sum10"; : > "$SUM"
  GITHUB_STEP_SUMMARY="$SUM" "$0" --body "$f" --version 3.4.5 --not-measured >/dev/null 2>&1
  ok "$(grep -c 'install evidence: NOT MEASURED for 3.4.5' "$SUM")" 1 'the run summary carries the not-measured line'
  GITHUB_STEP_SUMMARY="$SUM" "$0" --body "$f" --version 3.4.5 --not-measured >/dev/null 2>&1
  ok "$(grep -c 'install evidence: NOT MEASURED' "$SUM")" 1 'a second call does not add a second line to the summary'
  # 8b. run twice, the sentence appears once: the create path and the annotate step both call this
  f="$d/b8b"; printf 'body\n' > "$f"
  "$0" --body "$f" --version 1.0.0 --not-measured >/dev/null 2>&1
  "$0" --body "$f" --version 1.0.0 --not-measured >/dev/null 2>&1
  ok "$(grep -cF 'Not measured: no device or emulator ran these bytes' "$f")" 1 'a second call adds nothing: the sentence appears once'
  # 9. the existing body is kept, never rewritten
  f="$d/b9"; printf 'line one\nline two\n' > "$f"
  "$0" --body "$f" --version 1.0.0 --not-measured >/dev/null 2>&1
  head -2 "$f" | grep -q 'line one' && head -2 "$f" | grep -q 'line two'; ok "$?" 0 'what the publish already said is kept'
  rm -rf "$d"
  if [ "$bad" -ne 0 ]; then echo "FAIL self-test: $bad case(s)"; return 1; fi
  echo "self-test: all $cases cases behaved - neither refused, not-measured accepted and worded, both refused, a good proof named in the body, another version refused, no device refused, a missing proof refused with its own sentence, a missing body an invocation error, a proof whose digest is the published file accepted, another build of the same version refused, a proof naming no digest refused, and the existing body kept"
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
run "$@"
