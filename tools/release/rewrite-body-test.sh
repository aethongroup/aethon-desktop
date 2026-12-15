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

# 6. no line to write is a usage error, not a no-op that reports success.
case_ "no --line is refused" 2 "no line to write" --repo o/r --tag t

if [ "$bad" = 0 ]; then
  echo "SELF-TEST PASS: $n cases - another lane's line survives, a re-publish replaces instead of stacking, a line lost by the write is caught by the read-back, an unreadable body is could-not-run, a missing required commit fails, and an empty write is refused"
  exit 0
fi
echo "SELF-TEST FAILED: $bad of $n cases did not behave"
exit 1
