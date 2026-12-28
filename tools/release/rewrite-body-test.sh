#!/usr/bin/env bash
# The self-test for tools/release/rewrite-body.sh, kept beside it rather than inside it: the script is a
# publish path, and the test needs a stub gh on PATH to exercise the read, the write and the read-back.
#
#   bash tools/release/rewrite-body-test.sh
#
# Every case is a plant: the body is set up so the wrong behaviour is the easy one, then the script's exit
# code and output are read. The stub gh answers `release view --json body` from a file and `release edit
# --notes-file` by copying the file, and can be told to lose a line on the way in - which is the defect
# the script exists for, so it has to be provable that the script catches it.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
SUT="$HERE/rewrite-body.sh"
[ -f "$SUT" ] || { echo "COULD-NOT-RUN: $SUT is not there, so nothing was tested"; exit 3; }

T=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin"
cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
# gh release view TAG --repo R --json body --jq .body   -> prints $STUB_BODY
# gh release edit TAG --repo R --notes-file F           -> copies F to $STUB_BODY
case "$*" in
  *"release view"*) [ -f "$STUB_BODY" ] || { echo "gh: Not Found (HTTP 404)" >&2; exit 1; }; cat "$STUB_BODY" ;;
  *"release edit"*)
    f=""; prev=""
    for a in "$@"; do [ "$prev" = "--notes-file" ] && f="$a"; prev="$a"; done
    [ -n "$f" ] && [ -f "$f" ] || { echo "gh: no --notes-file" >&2; exit 1; }
    if [ -n "${STUB_LOSE:-}" ]; then grep -vF -- "$STUB_LOSE" "$f" > "$STUB_BODY"; else cp "$f" "$STUB_BODY"; fi ;;
  *) echo "stub: unhandled: $*" >&2; exit 9 ;;
esac
STUB
chmod +x "$T/bin/gh"
export PATH="$T/bin:$PATH"
export STUB_BODY="$T/body.md"

n=0 bad=0
case_() { # <name> <want rc> <must contain> <lines...>
  local name=$1 want=$2 must=$3; shift 3
  local out rc
  out=$(bash "$SUT" "$@" 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" != "$want" ]; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want"; printf '%s\n' "$out" | sed 's/^/    /'
  elif ! printf '%s' "$out" | grep -qF -- "$must"; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: does not say '$must'"; printf '%s\n' "$out" | sed 's/^/    /'
  else echo "PASS self-test: $name -> exit $rc: $(printf '%s' "$out" | tail -1 | cut -c1-100)"; fi
}

# 1. another lane's measured line survives this lane's write. This is the FERRY 0.1.13 case: the Android
#    install line was there and the desktop write removed it.
printf 'installed: this publish installed these bytes on an Android emulator and read versionName 0.1.13 back.\nFERRY desktop 0.1.12, built from the shell v7393a06.\n' > "$STUB_BODY"
case_ "another lane's line survives the write" 0 "kept: all 2 line(s)" \
  --repo o/r --tag ferry-v0.1.13 --line 'desktop: FERRY desktop 0.1.13, built from the shell v7393a06.'
grep -qF 'installed: this publish installed these bytes' "$STUB_BODY" \
  && echo "PASS self-test: the install line is still in the body after the write" \
  || { bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: the install line was removed by the write"; }

# 2. a re-publish replaces this lane's line instead of stacking a second one.
case_ "a re-publish replaces the line, it does not stack" 0 "1 line(s) starting desktop:" \
  --repo o/r --tag ferry-v0.1.13 --line 'desktop: FERRY desktop 0.1.13, built from the shell v7393a06.'
k=$(grep -cF 'desktop: FERRY desktop' "$STUB_BODY" || true)
if [ "$k" = 1 ]; then echo "PASS self-test: one desktop line after two writes"; else bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: $k desktop lines after two writes"; fi
n=$((n+1))

# 3. the defect this script exists for: a writer that loses a line it did not own. The stub drops it on the
#    way in, so only the read-back can notice.
printf 'installed: this publish installed these bytes.\nold: something else entirely.\n' > "$STUB_BODY"
STUB_LOSE='old: something else entirely.' case_ "a line lost by the write is caught by the read-back" 1 "are gone from it now" \
  --repo o/r --tag t --line 'desktop: FERRY desktop 0.1.13.'

# 4. a body that cannot be read is could-not-run, never a fresh body that silently drops everything.
rm -f "$STUB_BODY"
case_ "an unreadable body is could-not-run" 3 "COULD NOT MEASURE" \
  --repo o/r --tag t --line 'desktop: x'

# 5. --require names the commit the bytes came from, and its absence from the body is a failure.
printf 'installed: something.\n' > "$STUB_BODY"
case_ "a body that does not name the required commit fails" 1 "does not name" \
  --repo o/r --tag t --require 30e013db0946 --line 'desktop: FERRY desktop 0.1.13.'

# 5b. A LINE THAT NAMES A BUILD IS NEVER DROPPED QUIETLY. Measured 2026-12-28 on run 52277080334: the note
#     writer emitted "built from the shell v4d866811df04 that <site> was serving ..." without an evidence
#     token, the evidence rule dropped it as "names no evidence", and the check one step later reported "the
#     body names no shell build" about a body this script had just emptied. The run learned it two steps
#     downstream, in a message about the wrong thing. It must fail here instead, naming the line.
printf 'FERRY desktop 0.1.13, built from the shell v7393a06 that https://ferry.example was serving.\n' > "$STUB_BODY"
case_ "a shell sentence with no evidence is refused, not dropped" 4 "REFUSING" \
  --repo o/r --tag ferry-v0.1.13 --require-evidence --line 'desktop: FERRY desktop 0.1.13.'
n=$((n+1))
grep -qF 'built from the shell v7393a06' "$STUB_BODY" \
  && echo "PASS self-test: the refused body was left exactly as it was" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL: the refused body was written anyway"; }

# 6. no line to write is a usage error, not a no-op that reports success.
case_ "no --line is refused" 2 "no line to write" --repo o/r --tag t

# 7. the evidence rule, opt-in: an inherited line with no evidence is dropped and named, and a line that
#    carries its own run survives. This is the FERRY gap - the 0.1.12 sentence and the Android line both lived
#    in one body, and only one of them was measured for this release.
printf 'installed: these bytes were installed on an emulator. evidence=run:49488542318\nsomebody typed this sentence by hand.\n' > "$STUB_BODY"
case_ "the evidence rule drops an inherited line that names no run" 0 "dropped: names no evidence" \
  --repo o/r --tag ferry-v0.1.13 --require-evidence --line 'desktop: FERRY desktop 0.1.13.'
grep -qF 'evidence=run:49488542318' "$STUB_BODY" \
  && echo "PASS self-test: the line that carries its own run survived" \
  || { bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: the evidenced line was dropped too"; }
n=$((n+1))
grep -qF 'somebody typed this sentence by hand' "$STUB_BODY" \
  && { bad=$((bad+1)); echo "SELF-TEST FAIL: a hand-typed sentence was kept under the evidence rule"; } \
  || echo "PASS self-test: the hand-typed sentence with no run is gone"

# 8. the evidence rule does not keep a line that names another release even when it carries evidence.
printf 'installed: for 0.1.12 only. evidence=run:49488542318\n' > "$STUB_BODY"
case_ "a line naming another release is dropped even with evidence" 0 "names another release" \
  --repo o/r --tag ferry-v0.1.13 --require-evidence --line 'desktop: FERRY desktop 0.1.13.'

# 9. without the flag, today's behaviour is unchanged: an unmarked line is still kept. That is what makes the
#    rule a migration rather than a change to every lane at once.
printf 'FERRY desktop 0.1.12, built from the shell v7393a06.\n' > "$STUB_BODY"
case_ "without the flag an unmarked line is still kept" 0 "kept: all 1 line(s)" \
  --repo o/r --tag ferry-v0.1.13 --line 'desktop: FERRY desktop 0.1.13.'

if [ "$bad" = 0 ]; then
  echo "SELF-TEST PASS: $n cases - another lane's line survives, a re-publish replaces instead of stacking, a line lost by the write is caught by the read-back, an unreadable body is could-not-run, a missing required commit fails, an empty write is refused, and the opt-in evidence rule keeps only lines that carry their own run for this release"
  exit 0
fi
echo "SELF-TEST FAILED: $bad of $n cases did not behave"
exit 1
