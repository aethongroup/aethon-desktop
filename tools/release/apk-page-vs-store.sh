#!/usr/bin/env bash
# Does the APK still wrap the page the store serves now?
#
#   tools/release/apk-page-vs-store.sh --apk <file> --site <url>
#   tools/release/apk-page-vs-store.sh --self-test
#
# Why this exists. On 2026-12-16 run 49812488984 built an APK against page v9d6997b, a sibling lane
# republished the store while the emulator rows were running, and the end-of-run page check went red
# with the right words ("the store now serves 8ef92109..."). The publish job shipped that APK anyway,
# because what decides a ship is the gate's verdict file and the page check sits outside it. An APK
# whose assets name one page while the store serves another opens a page nobody checked, whatever the
# build measured on the way.
#
# So the comparison is made where the ship happens, from two facts read at that moment: the page id
# inside the APK (assets/version.json, which the build writes from the store's own version.json) and
# the page id the store serves now. Two ids, one answer, no inherited expectation.
#
# Exit 0: the APK wraps the page the store serves. Exit 1: it does not - re-cut, do not retry.
# Exit 3: one of the two facts could not be read. That is a fact about this machine or the host's
# availability, never about the app, and it is not a red against the APK.
set -uo pipefail

declare_refusal() { printf '  %-22s %s\n' "$1" "$2" >&2; }

usage() {
  sed -n '2,4p' "$0" | sed 's/^# \{0,1\}//'
}

carried_id() { # <apk> -> the page id the APK says it wraps, or empty
  # The self-test plants both sides; nothing else sets these.
  if [ -n "${APK_PAGE_STUB_CARRIED:-}" ]; then printf '%s' "$APK_PAGE_STUB_CARRIED"; return 0; fi
  unzip -p "$1" assets/version.json 2>/dev/null | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    print("")
    sys.exit(0)
print(d.get("id") or "")'
}

live_id() { # <site> -> the page id the store serves now, or empty
  if [ -n "${APK_PAGE_STUB_LIVE:-}" ]; then printf '%s' "$APK_PAGE_STUB_LIVE"; return 0; fi
  curl -fsS -m 20 "$1/version.json" 2>/dev/null | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    print("")
    sys.exit(0)
print(d.get("id") or "")'
}

run() { # <apk> <site>
  local apk="$1" site="$2" carried live
  if [ ! -f "$apk" ]; then
    echo "COULD-NOT-RUN: $apk is not a file, so the page inside it was not read"
    return 3
  fi
  carried=$(carried_id "$apk")
  if [ -z "$carried" ]; then
    echo "FAIL: the APK carries no page id in assets/version.json, so there is nothing to hold the store to. An APK that cannot say which page it wraps is not shippable."
    return 1
  fi
  live=$(live_id "$site")
  if [ -z "$live" ]; then
    echo "COULD-NOT-RUN: the store did not answer $site/version.json with a page id, so whether this APK still wraps what the store serves was not measured. That is a fact about this machine's network or the host, not about the APK."
    return 3
  fi
  if [ "$live" = "$carried" ]; then
    echo "PASS: the APK wraps page $carried and the store serves $carried"
    return 0
  fi
  echo "FAIL: this APK was built against page $carried and the store serves $live now. A sibling lane published while this run was going, so the app would open a page nobody checked in this build. Re-cut against the page the store serves now - a retry of this run ships the same APK and the same mismatch."
  return 1
}

self_test() {
  local st bad=0 out rc
  st=$(mktemp -d)
  trap 'rm -rf "$st"' RETURN

  case_run() { # <name> <expected rc> <expected text> <carried> <live> [<real apk>]
    local name="$1" want_rc="$2" want_txt="$3" c="$4" l="$5" apk="${6:-$st/present.apk}"
    [ -f "$apk" ] || : > "$apk"
    rc=0
    out=$(APK_PAGE_STUB_CARRIED="$c" APK_PAGE_STUB_LIVE="$l" run "$apk" "https://store.example" 2>&1) || rc=$?
    if [ "$rc" -ne "$want_rc" ]; then
      bad=$((bad + 1)); printf 'SELF-TEST FAIL %s: exit %s, wanted %s\n%s\n' "$name" "$rc" "$want_rc" "$out"
    elif ! printf '%s' "$out" | grep -qF "$want_txt"; then
      bad=$((bad + 1)); printf 'SELF-TEST FAIL %s: no "%s" in the answer\n%s\n' "$name" "$want_txt" "$out"
    else
      printf 'PASS self-test: %s\n' "$name"
    fi
  }

  # The case that would have caught 49812488984: the store moved under the build, so the publisher
  # refuses by name and tells the reader to re-cut rather than to retry.
  case_run store-moved 1 "Re-cut against the page the store serves now" v9d6997b v836a098
  case_run store-moved-names-retry 1 "a retry of this run ships the same APK" v9d6997b v836a098
  # The quiet case: one page on both sides.
  case_run same-page 0 "PASS: the APK wraps page v836a098 and the store serves v836a098" v836a098 v836a098
  # A store that did not answer is not a red against the APK.
  case_run store-unreadable 3 "COULD-NOT-RUN" v836a098 ""
  # An APK with no identity is the app's own defect and stops the ship.
  case_run apk-carries-nothing 1 "carries no page id" "" v836a098
  # A missing file is a machine fact.
  rc=0
  out=$(run "$st/not-here.apk" "https://store.example" 2>&1) || rc=$?
  if [ "$rc" -eq 3 ] && printf '%s' "$out" | grep -qF "is not a file"; then
    printf 'PASS self-test: %s\n' missing-apk
  else
    bad=$((bad + 1)); printf 'SELF-TEST FAIL missing-apk: exit %s\n%s\n' "$rc" "$out"
  fi
  # And the reader itself: an id out of a real archive, not a stub. A check that only passes with its
  # own stubs proves the stubs.
  python3 - "$st/real.apk" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "w") as z:
    z.writestr("assets/version.json", '{"b": "t273-insets", "id": "v836a098", "build": "v836a098"}')
PY
  rc=0
  out=$(APK_PAGE_STUB_LIVE="v836a098" run "$st/real.apk" "https://store.example" 2>&1) || rc=$?
  if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -qF "the APK wraps page v836a098"; then
    printf 'PASS self-test: %s\n' reads-a-real-apk
  else
    bad=$((bad + 1)); printf 'SELF-TEST FAIL reads-a-real-apk: exit %s\n%s\n' "$rc" "$out"
  fi

  if [ "$bad" -gt 0 ]; then
    echo "SELF-TEST: $bad case(s) failed"
    return 1
  fi
  echo "SELF-TEST: every case behaved as declared"
}

apk=""; site=""
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) apk="${2:-}"; shift 2 ;;
    --site) site="${2:-}"; shift 2 ;;
    --self-test) self_test; exit $? ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done
[ -n "$apk" ] && [ -n "$site" ] || { usage >&2; exit 2; }
run "$apk" "$site"
