#!/usr/bin/env bash
# A RECORD THAT EXISTS IS NOT A RECORD THAT SAYS SOMETHING.
#
# Measured 2026-12-30 on run 52623306778: no icon_against was named, so the arm in almahdy-android.yml's
# "Take the store's mark and the page the app opens" step truncated ev/icon-layers.txt to zero bytes and
# moved on. The artifact carried a file that exists, is uploaded and says nothing - a reader cannot tell
# "not compared" from "the writer died". After the fix the first line says why it is empty.
#
# THE ARM, IN THE SHELL THE RUNNER USES. The whole step fetches the store and builds the tree page, which
# needs a network; the arm that was wrong is the icon_against branch inside it. So the branch is extracted
# from the workflow's own body - not copied here, where it could drift - and run under bash.
#
#   bash tools/ci/almahdy-icon-record-names-its-reason.test.sh [path-to-almahdy-android.yml]
set -uo pipefail
HERE=$(cd "$(dirname "$0")/../.." && pwd)
WF="${1:-$HERE/.github/workflows/almahdy-android.yml}"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fails=0
say() { printf '%s %s\n' "$1" "$2"; }

python3 -c 'import sys,yaml;d=yaml.safe_load(open(sys.argv[1]));open(sys.argv[2],"w").write(next(s["run"] for j in d["jobs"].values() for s in (j.get("steps") or []) if "ev/icon-layers.txt" in (s.get("run") or "")))' \
  "$WF" "$T/body.sh" || { say FAIL "no step in $WF writes ev/icon-layers.txt"; exit 1; }

awk '
  index($0, "if [ -z \"${ICON_AGAINST:-}\" ]") && !on { on = 1; ind = match($0, /[^ ]/) - 1 }
  on { print; if ($0 ~ /^[[:space:]]*fi[[:space:]]*$/ && (match($0, /[^ ]/) - 1) == ind) exit }
' "$T/body.sh" > "$T/arm.sh"
[ -s "$T/arm.sh" ] || { say FAIL "the icon_against branch was not found in the step body"; exit 1; }

mkdir -p "$T/ws/ev" "$T/tmp"
out=$(cd "$T/ws" && env -u ICON_AGAINST ICON_CHANGE=0 GITHUB_WORKSPACE="$T/ws" \
      GITHUB_STEP_SUMMARY="$T/summary" RUNNER_TEMP="$T/tmp" bash "$T/arm.sh" 2>&1)
rc=$?

if [ "$rc" = 0 ]; then say "ok  " "the arm still exits 0: it is a note about a cut, and the record is what must speak"
else fails=$((fails+1)); say FAIL "the arm exited $rc; it is not meant to change the exit code, only the record"; fi

V="$T/ws/ev/icon-layers.txt"
if [ -s "$V" ]; then say "ok  " "the record is not empty"
else fails=$((fails+1)); say FAIL "ev/icon-layers.txt is empty - a file that exists and says nothing"; fi
first=$(head -1 "$V" 2>/dev/null)
case "$first" in
  "not compared:"*) say "ok  " "the record's first line says why it is empty" ;;
  *) fails=$((fails+1)); say FAIL "the record's first line does not say why it is empty: '${first}'" ;;
esac
if grep -q 'no icon_against was named' <<<"$out"; then say "ok  " "the step's own output still says why nothing was compared"
else fails=$((fails+1)); say FAIL "the step printed no sentence about the missing icon_against"; fi

if [ "$fails" -ne 0 ]; then
  echo "--- the record as it was left:"; cat "$V" 2>/dev/null | head -5
  say FAIL "$fails case(s) above"
  exit 1
fi
say PASS "no icon_against: the record's first line says why it is empty, so a reader can tell 'not compared' from 'the writer died'"
