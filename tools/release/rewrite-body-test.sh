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

# EVERY CASE THAT EXPECTS A WRITE NOW PASSES --commit, because the script refuses to write a body that names no
# commit. AND THE FIXTURE OWNS THE TAG AND THE COMMIT IT NAMES. It used to use ferry-v0.1.13 - a tag another lane
# controls - against the checkout's HEAD, which moves whenever main moves. Once HEAD left that tag's history, every
# case that expects a write got exit 5, and this file sat red on main from 13:28Z until it was read: eight cases
# failing for a reason that had nothing to do with the script. A tag the fixture creates, on a commit the fixture
# creates, cannot drift when somebody re-tags, force-pushes or lands on main. Its name keeps the '-v0.1.13'
# shape the cases below talk about, because the writer reads the version out of the tag to decide whether a
# line names another release.
FIXREPO="$T/fixrepo"; FIXTAG='fixture-v0.1.13'
mkdir -p "$FIXREPO"
# TWO COMMITS BEFORE THE TAG, because a case below writes twice with two different commits and both have to be
# reachable from the tag or the writer refuses for the wrong reason.
( cd "$FIXREPO" && git init -q && git config user.email t@t && git config user.name t \
    && printf 'a\n' > f && git add f && git commit -qm one \
    && printf 'b\n' > f && git add f && git commit -qm two && git tag "$FIXTAG" ) >/dev/null 2>&1
HEAD=$(cd "$FIXREPO" && git rev-parse HEAD 2>/dev/null || true)
HEAD1=$(cd "$FIXREPO" && git rev-parse HEAD~1 2>/dev/null || true)
[ -n "$HEAD" ] || { echo "COULD-NOT-RUN: the fixture repository could not be created, so no commit to name could be produced"; exit 3; }

n=0 bad=0; FAILED=()
case_() { # <name> <want rc> <must contain> <lines...>
  local name=$1 want=$2 must=$3; shift 3
  local out rc
  out=$(cd "$FIXREPO" && bash "$SUT" "$@" 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" != "$want" ]; then bad=$((bad+1)); FAILED+=("$name (exit $rc, wanted $want)"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want"; printf '%s\n' "$out" | sed 's/^/    /'
  elif ! printf '%s' "$out" | grep -qF -- "$must"; then bad=$((bad+1)); FAILED+=("$name (does not say '$must')"); echo "SELF-TEST FAIL $name: does not say '$must'"; printf '%s\n' "$out" | sed 's/^/    /'
  else echo "PASS self-test: $name -> exit $rc: $(printf '%s' "$out" | tail -1 | cut -c1-100)"; fi
}

# 1. another lane's measured line survives this lane's write. This is the FERRY 0.1.13 case: the Android
#    install line was there and the desktop write removed it.
printf 'installed: this publish installed these bytes on an Android emulator and read versionName 0.1.13 back.\nFERRY desktop 0.1.12, built from the shell v7393a06.\n' > "$STUB_BODY"
case_ "another lane's line survives the write" 0 "kept: all 2 line(s)" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --line 'desktop: FERRY desktop 0.1.13, built from the shell v7393a06.'
grep -qF 'installed: this publish installed these bytes' "$STUB_BODY" \
  && echo "PASS self-test: the install line is still in the body after the write" \
  || { bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: the install line was removed by the write"; }

# 2. a re-publish replaces this lane's line instead of stacking a second one.
case_ "a re-publish replaces the line, it does not stack" 0 "1 line(s) starting desktop:" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --line 'desktop: FERRY desktop 0.1.13, built from the shell v7393a06.'
k=$(grep -cF 'desktop: FERRY desktop' "$STUB_BODY" || true)
if [ "$k" = 1 ]; then echo "PASS self-test: one desktop line after two writes"; else bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: $k desktop lines after two writes"; fi
n=$((n+1))

# 3. the defect this script exists for: a writer that loses a line it did not own. The stub drops it on the
#    way in, so only the read-back can notice.
printf 'installed: this publish installed these bytes.\nold: something else entirely.\n' > "$STUB_BODY"
STUB_LOSE='old: something else entirely.' case_ "a line lost by the write is caught by the read-back" 1 "are gone from it now" \
  --commit "$HEAD" --repo o/r --tag t --line 'desktop: FERRY desktop 0.1.13.'

# 4. a body that cannot be read is could-not-run, never a fresh body that silently drops everything.
rm -f "$STUB_BODY"
case_ "an unreadable body is could-not-run" 3 "COULD NOT MEASURE" \
  --commit "$HEAD" --repo o/r --tag t --line 'desktop: x'

# 5. --require names the commit the bytes came from, and its absence from the body is a failure.
printf 'installed: something.\n' > "$STUB_BODY"
case_ "a body that does not name the required commit fails" 1 "does not name" \
  --commit "$HEAD" --repo o/r --tag t --require 30e013db0946 --line 'desktop: FERRY desktop 0.1.13.'

# 5b. A LINE THAT NAMES A BUILD IS NEVER DROPPED QUIETLY. Measured 2026-12-28 on run 52277080334: the note
#     writer emitted "built from the shell v4d866811df04 that <site> was serving ..." without an evidence
#     token, the evidence rule dropped it as "names no evidence", and the check one step later reported "the
#     body names no shell build" about a body this script had just emptied. The run learned it two steps
#     downstream, in a message about the wrong thing. It must fail here instead, naming the line.
printf 'FERRY desktop 0.1.13, built from the shell v7393a06 that https://ferry.example was serving.\n' > "$STUB_BODY"
case_ "a shell sentence with no evidence is refused, not dropped" 4 "REFUSING" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --require-evidence --line 'desktop: FERRY desktop 0.1.13.'
n=$((n+1))
grep -qF 'built from the shell v7393a06' "$STUB_BODY" \
  && echo "PASS self-test: the refused body was left exactly as it was" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL: the refused body was written anyway"; }

# 5b. THE OTHER HALF OF THAT RULE, because a refusal nobody can satisfy is a wall. The same sentence, with the
# token the writer now emits - evidence=commit:<the sha the body was built at> - is kept, not dropped and not
# refused. Measured 2027-01-01: release-body.mjs wrote the build line bare, so every desktop release reached
# this rule and died here; the token is the fix and this case is what says the fix is enough.
printf 'Built from 0123456789abcdef0123456789abcdef01234567 (evidence=commit:0123456789abcdef0123456789abcdef01234567), audited before publication: nothing recorded, which is itself a finding.\n' > "$STUB_BODY"
case_ "a build-naming line carrying evidence=commit is kept, not refused" 0 "kept: all 1 line(s)" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --require-evidence --line 'desktop: FERRY desktop 0.1.13.'
n=$((n+1))
grep -qF 'evidence=commit:0123456789abcdef0123456789abcdef01234567' "$STUB_BODY" \
  && echo "PASS self-test: the evidenced build line survived the rewrite" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL: the evidenced build line was dropped"; }

# 6. no line to write is a usage error, not a no-op that reports success.
# A CALL WITH A COMMIT AND NO --line STILL WRITES SOMETHING TRUE: the provenance sentence is itself a line this
# script owns, so "no line to write" is no longer a refusal - the refusal is the one below, a call with no commit.
case_ "a call with a commit and no --line writes the provenance line" 0 "1 line(s) starting provenance:" \
  --commit "$HEAD" --repo o/r --tag t

# 7. the evidence rule, opt-in: an inherited line with no evidence is dropped and named, and a line that
#    carries its own run survives. This is the FERRY gap - the 0.1.12 sentence and the Android line both lived
#    in one body, and only one of them was measured for this release.
printf 'installed: these bytes were installed on an emulator. evidence=run:49488542318\nsomebody typed this sentence by hand.\n' > "$STUB_BODY"
case_ "the evidence rule drops an inherited line that names no run" 0 "dropped: names no evidence" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --require-evidence --line 'desktop: FERRY desktop 0.1.13.'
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
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --require-evidence --line 'desktop: FERRY desktop 0.1.13.'

# 9. without the flag, today's behaviour is unchanged: an unmarked line is still kept. That is what makes the
#    rule a migration rather than a change to every lane at once.
printf 'FERRY desktop 0.1.12, built from the shell v7393a06.\n' > "$STUB_BODY"
# 8. A WRITER THAT CAN WRITE A BODY NAMING NO COMMIT IS THE HOLE THE WHOLE RULE LEAKS THROUGH. The flag is
#    required now, so this asks the script to do the thing it used to do happily and expects a refusal.
printf 'installed: x\n' > "$STUB_BODY"
case_ "no --commit is refused: a body that names no commit is not written" 2 "would write a body that names no commit" \
  --repo o/r --tag "$FIXTAG" --line 'desktop: FERRY desktop 0.1.13.'
grep -qF 'provenance:' "$STUB_BODY" && { bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: a provenance line was written by a call that gave no commit"; } \
  || echo "PASS self-test: the refused call left the body exactly as it was, with no provenance line"

# 8a. A CALLER'S OWN provenance: LINE IS THE ONLY ONE. Measured 2026-12-31 on lucid-desktop-v1.10.188: the win step
#     writes "provenance: LUCID for Windows ..." itself and also passes --commit, so the writer added its automatic
#     "provenance: Built from ..." beside it and the body carried two. The step's own read-back refused it, which is
#     the check working - the writer was the defect.
printf 'installed: x\n' > "$STUB_BODY"
case_ "a caller's own provenance line is the only provenance line" 0 "1 line(s) starting provenance:" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --line "provenance: LUCID for Windows 1.10.188, built at commit $HEAD on a runner" --line 'installed: twenty installs.'
k3=$(grep -c '^provenance:' "$STUB_BODY" || true)
if [ "$k3" = 1 ]; then echo "PASS self-test: exactly one provenance line when the caller writes one"
else bad=$((bad+1)); FAILED+=("exactly one provenance line when the caller writes one (found $k3)"); echo "SELF-TEST FAIL exactly one provenance line when the caller writes one: found $k3"; fi
grep -q '^provenance: LUCID for Windows 1.10.188' "$STUB_BODY" \
  && echo "PASS self-test: and it is the caller's sentence, not the automatic one" \
  || { bad=$((bad+1)); FAILED+=("the caller's provenance sentence survived"); echo "SELF-TEST FAIL the caller's provenance sentence did not survive"; }

# 8b. TWO WRITES, ONE PROVENANCE LINE. Measured 2026-12-31 on lucid-desktop-v1.10.188: the linux leg wrote the
#     provenance sentence and the win leg appended a second one, so the win step's own read-back refused the body -
#     a shared writer costing a three-leg release at midnight. The line this writer generates itself is a line it
#     owns, so a later write replaces it rather than adding another.
printf 'installed: x\n' > "$STUB_BODY"
( cd "$FIXREPO" && bash "$SUT" --commit "$HEAD1" --repo o/r --tag "$FIXTAG" --line 'desktop: first leg.' ) >/dev/null 2>&1
( cd "$FIXREPO" && bash "$SUT" --commit "$HEAD"  --repo o/r --tag "$FIXTAG" --line 'desktop: second leg.' ) >/dev/null 2>&1
n=$((n+1)); k=$(grep -c '^provenance:' "$STUB_BODY" || true)
if [ "$k" = 1 ]; then echo "PASS self-test: two writes leave exactly one provenance line"
else bad=$((bad+1)); FAILED+=("two writes leave exactly one provenance line (found $k)"); echo "SELF-TEST FAIL two writes leave exactly one provenance line: found $k"; fi
k2=$(grep -c "^provenance:.*$HEAD\b" "$STUB_BODY" || true)
if [ "$k2" = 1 ]; then echo "PASS self-test: and it is the second write's sentence"
else bad=$((bad+1)); FAILED+=("the surviving provenance line is the second write's ($k2)"); echo "SELF-TEST FAIL the surviving provenance line is the second write's: found $k2"; fi

# 9. A COMMIT THE TAG CANNOT REACH IS A CLAIM THE RELEASE REFUTES, and the writer is where it can be caught before
#    anyone reads it. Two commits in a throwaway repository, the tag on the first, the second offered as the
#    build's commit: the body must not be written.
TAG_UNDER_TEST='ferry-v0.1.13'
GITDIR=$(mktemp -d)
(
  cd "$GITDIR" && git init -q && git config user.email t@t && git config user.name t \
    && printf 'a\n' > f && git add f && git commit -qm one \
    && git tag "$TAG_UNDER_TEST" \
    && printf 'b\n' > f && git add f && git commit -qm two
) >/dev/null 2>&1
LATER=$(cd "$GITDIR" && git rev-parse HEAD)
printf 'installed: x\n' > "$STUB_BODY"
out=$(cd "$GITDIR" && bash "$SUT" --repo o/r --tag "$TAG_UNDER_TEST" --commit "$LATER" --line 'desktop: FERRY desktop 0.1.13.' 2>&1) && rc=0 || rc=$?
n=$((n+1))
if [ "$rc" = "5" ] && printf '%s' "$out" | grep -qF 'its history does not contain'; then
  echo "PASS self-test: a commit the tag cannot reach is refused -> exit 5: $(printf '%s' "$out" | head -1 | cut -c1-90)"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL a commit the tag cannot reach: exit $rc, wanted 5"; printf '%s\n' "$out" | sed 's/^/    /'
fi
grep -qF 'provenance:' "$STUB_BODY" && { bad=$((bad+1)); n=$((n+1)); echo "SELF-TEST FAIL: a provenance line was written for a commit the tag cannot reach"; } \
  || echo "PASS self-test: the refused body was left exactly as it was"
rm -rf "$GITDIR"

case_ "without the flag an unmarked line is still kept" 0 "kept: all 1 line(s)" \
  --commit "$HEAD" --repo o/r --tag "$FIXTAG" --line 'desktop: FERRY desktop 0.1.13.'

if [ "$bad" = 0 ]; then
  echo "SELF-TEST PASS: $n cases - another lane's line survives, a re-publish replaces instead of stacking, a line lost by the write is caught by the read-back, an unreadable body is could-not-run, a missing required commit fails, an empty write is refused, and the opt-in evidence rule keeps only lines that carry their own run for this release"
  exit 0
fi
# A COUNT IS NOT A DIAGNOSIS. "8 of 16" is the sentence that made this file invisible for four hours: it tells a
# reader a number and nothing they can act on. The failing cases are named, with the expectation each missed.
echo "SELF-TEST FAILED: $bad of $n cases did not behave:"
for f in "${FAILED[@]}"; do echo "  - $f"; done
exit 1
