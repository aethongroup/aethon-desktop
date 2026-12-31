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

printf '{"name":"cortex","version":"5.162.45"}\n' > "$TMP/source.json"

# THE WEAKER SOURCE, AND ONLY AFTER THE GENERATOR HAS BEEN TRIED. A product whose carrier is generated has no
# version.json in the packed tree until something builds it; the source number is the fallback, and it must never
# stand in for the shipped bytes without saying so.
expect "the source file passes when the generator ran and the carrier is absent" 0 --tree-version-file "$TMP/absent.json" --source-version-file "$TMP/source.json" --generator-ran 1 --site-version 5.162.45 --want-version 5.162.45
expect_word "the weaker read says it compared the source number, not the shipped bytes" "compares the SOURCE NUMBER and not the bytes" --tree-version-file "$TMP/absent.json" --source-version-file "$TMP/source.json" --generator-ran 1 --site-version 5.162.45 --want-version 5.162.45
expect "the source file is refused when the generator was never run" 3 --tree-version-file "$TMP/absent.json" --source-version-file "$TMP/source.json" --site-version 5.162.45 --want-version 5.162.45
expect_word "the refusal says the generator was not run rather than that a file is missing" "the generator that would write it was not run" --tree-version-file "$TMP/absent.json" --source-version-file "$TMP/source.json" --site-version 5.162.45 --want-version 5.162.45
expect "the source fallback still refuses a real disagreement" 1 --tree-version-file "$TMP/absent.json" --source-version-file "$TMP/source.json" --generator-ran 1 --site-version 5.162.45 --want-version 5.162.46
expect "the packed tree wins over the source file when it has one" 0 --tree-version-file "$TMP/real.json" --source-version-file "$TMP/source.json" --generator-ran 1 --site-version 1.0.156 --want-version 1.0.156
expect_word "the strong read is the one named when the carrier exists" "the version is read from the packed tree" --tree-version-file "$TMP/real.json" --source-version-file "$TMP/source.json" --generator-ran 1 --site-version 1.0.156 --want-version 1.0.156

if [ "$fails" -eq 0 ]; then echo "PASS payload-version-check: 20 case(s) - a read tree and a read site agree or disagree, an unread input says could-not-run instead of inventing a cause, and the source-number fallback fires only after the generator has been tried and says plainly that it is the weaker claim"; exit 0; fi
echo "FAIL: $fails case(s)"; exit 1
