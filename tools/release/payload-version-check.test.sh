#!/usr/bin/env bash
# Every way the payload version check can be asked, including the one that produced a false story on
# 2026-12-24: two unread values compared as if they disagreed.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
CHK="$HERE/payload-version-check.sh"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
run() { "$CHK" "$@" >"$TMP/out" 2>&1; echo $?; }
expect() { # name want_exit args...
  local name=$1 want=$2; shift 2
  local got; got=$(run "$@")
  if [ "$got" = "$want" ]; then echo "PASS: $name (exit $got)"
  else echo "FAIL: $name -> exit $got, wanted $want"; sed 's/^/    /' "$TMP/out"; fails=$((fails+1)); fi
}
expect_word() { # name word args...
  local name=$1 word=$2; shift 2
  local got; got=$(run "$@")
  if grep -q "$word" "$TMP/out"; then echo "PASS: $name (said $word)"
  else echo "FAIL: $name did not say $word"; sed 's/^/    /' "$TMP/out"; fails=$((fails+1)); fi
}

printf '{"product":"prism","version":"1.0.156","build":"v33b5197"}\n' > "$TMP/real.json"
printf '{"product":"prism","version":"unstamped"}\n' > "$TMP/unstamped.json"
printf '{"product":"prism","build":"v33b5197"}\n' > "$TMP/noversion.json"

expect "a tree that carries the claimed version passes" 0 --tree-version-file "$TMP/real.json" --site-version 1.0.156 --want-version 1.0.156
expect_word "the pass names both values" "the site serves 1.0.156" --tree-version-file "$TMP/real.json" --site-version 1.0.156 --want-version 1.0.156
expect "a real disagreement fails" 1 --tree-version-file "$TMP/real.json" --site-version 1.0.156 --want-version 1.0.157
expect_word "the disagreement says both values were read" "Both values were read" --tree-version-file "$TMP/real.json" --site-version 1.0.156 --want-version 1.0.157

# THE CASE THAT MATTERED. An empty site read is a failed read, not a race.
expect "an empty site read is COULD-NOT-RUN" 3 --tree-version-file "$TMP/real.json" --site-version "" --want-version 1.0.156
expect_word "the empty site read is named as a failed read" "this is a failed read, not a disagreement" --tree-version-file "$TMP/real.json" --site-version "" --want-version 1.0.156
expect "an unstamped tree is COULD-NOT-RUN" 3 --tree-version-file "$TMP/unstamped.json" --site-version 1.0.156 --want-version 1.0.156
expect_word "the unstamped tree is named" "says its version is \"unstamped\"" --tree-version-file "$TMP/unstamped.json" --site-version 1.0.156 --want-version 1.0.156
expect "a missing version file is COULD-NOT-RUN" 3 --tree-version-file "$TMP/absent.json" --site-version 1.0.156 --want-version 1.0.156
expect "a file with no version field is COULD-NOT-RUN" 3 --tree-version-file "$TMP/noversion.json" --site-version 1.0.156 --want-version 1.0.156
expect "no claimed version is COULD-NOT-RUN" 3 --tree-version-file "$TMP/real.json" --site-version 1.0.156 --want-version ""

# A COULD-NOT-RUN must never carry the word FAIL: that is the whole defect, a check borrowing a verdict.
run --tree-version-file "$TMP/unstamped.json" --site-version 1.0.156 --want-version 1.0.156 >/dev/null
if grep -q "FAIL" "$TMP/out"; then echo "FAIL: a could-not-run borrowed the word FAIL"; fails=$((fails+1)); else echo "PASS: a could-not-run does not borrow the word FAIL"; fi

if [ "$fails" -eq 0 ]; then echo "PASS payload-version-check: 13 case(s) - a read tree and a read site agree or disagree, and any unread input says could-not-run instead of inventing a cause"; exit 0; fi
echo "FAIL: $fails case(s)"; exit 1
