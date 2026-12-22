#!/usr/bin/env bash
# assert-asset-url.sh - does the download URL a person is given actually answer?
#
# A release can be public, carry an asset row, pass every count check, and still hand out a dead link: on
# 2026-12-14 Al-Hayat desktop 2.6.20 published with a tag_name of "untagged-e4cf8f8bc68bcfc182c5", so every
# asset URL answered 404 until a lane patched the name by hand. The count was complete the whole time.
#
# Why the classification is a file of its own rather than three lines inside the gate: the first draft of it
# carried `|| echo 000` after curl, so a timeout - where -w already printed 000 and curl exited 28 - produced
# "000000", a code that is not a code, and the classifier called it unclassifiable instead of reading it as no
# answer at all. A fallback that fabricates a value turns one outcome into another, silently, and this gate's
# whole job is telling a broken release from one nobody could read. If you add a default here, add it only for
# the empty case, and add a self-test case that would catch it.
#
# This is the readback, and it has three outcomes rather than two, because "no answer" is not "broken":
#   0  the URL answered with bytes (200 or 206). The file a person would download exists.
#   1  the URL answered with a definite refusal (404 or 410). The release is public and its asset is not there.
#   3  the URL gave no answer, or an answer this tool cannot classify: a timeout, a reset connection, a 5xx, a
#      403, an empty code. Nothing about the asset was measured, so nothing may be concluded - in particular a
#      caller must not treat it as a broken release and hide a public one on the strength of a blip.
#
# The caller decides what a 1 means for the release's public state. This tool only says what it saw.
#
# usage: assert-asset-url.sh <url>
#        assert-asset-url.sh --self-test
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  mkdir -p "$T/bin"
  # A curl that answers whatever the case asks for, so the classification is proved without a network.
  cat > "$T/bin/curl" <<'STUB'
#!/usr/bin/env bash
printf '%s' "${STUB_CODE:-000}"
[ "${STUB_CODE:-000}" = "000" ] && exit 28
exit 0
STUB
  chmod +x "$T/bin/curl"
  fails=0
  want() { # <wanted exit> <code> <label> <must appear>
    local w=$1 code=$2 label=$3 must=$4 out rc
    out=$(PATH="$T/bin:$PATH" STUB_CODE="$code" bash "$0" "https://example.invalid/x.bin" 2>&1); rc=$?
    if [ "$rc" != "$w" ]; then
      printf 'SELF-TEST FAIL: %s wanted exit %s, got %s\n%s\n' "$label" "$w" "$rc" "$out"; fails=$((fails+1)); return
    fi
    case "$out" in *"$must"*) printf 'PASS self-test: %s\n' "$label" ;;
      *) printf 'SELF-TEST FAIL: %s exited %s but never said %s\n%s\n' "$label" "$w" "$must" "$out"; fails=$((fails+1)) ;; esac
  }
  want 0 200 "a URL that answers with bytes passes" "answered 200"
  want 0 206 "a partial-content answer passes" "answered 206"
  want 1 404 "a 404 is a definite refusal" "does not exist"
  want 1 410 "a 410 is a definite refusal" "does not exist"
  want 3 000 "no answer at all is a could-not-run, not a refusal" "could not be read"
  want 3 500 "a server error is unclassifiable, not a missing file" "cannot classify"
  want 3 403 "a forbidden answer is unclassifiable, not a missing file" "cannot classify"
  [ "$fails" = 0 ] && { echo "assert-asset-url: 7 cases"; exit 0; }
  exit 1
fi

URL="${1:-}"
[ -n "$URL" ] || { echo "COULD-NOT-RUN: no URL was given, so there is nothing to read"; exit 3; }

# curl's own exit code is not the answer: a timeout still prints 000 through -w, and appending a fallback to a
# printed code gives "000000", which is not a code at all. Take what it printed, and default only when it
# printed nothing.
CODE=$(curl -s -o /dev/null -L --max-time 30 -w '%{http_code}' "$URL" 2>/dev/null || true)
[ -n "${CODE:-}" ] || CODE=000
case "$CODE" in
  200|206) echo "the asset answered $CODE: $URL"; exit 0 ;;
  404|410) echo "the asset does not exist: $URL answered $CODE"; exit 1 ;;
  000|'') echo "the asset could not be read: $URL gave no HTTP answer (timeout, refused connection or an empty reply). Nothing is known about whether the file is there."; exit 3 ;;
  *) echo "this tool cannot classify the answer $CODE from $URL: it is neither the file nor a definite refusal. Nothing is known about whether the file is there."; exit 3 ;;
esac
