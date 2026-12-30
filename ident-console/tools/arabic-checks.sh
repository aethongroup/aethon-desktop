#!/usr/bin/env bash
# The three checks that keep the Arabic interface from disagreeing with itself, run as one command.
#
# Why one entry point. Each of these was written after a person found the defect in a picture: a Latin word
# in a sentence (latin-scan), two numeral systems on one screen (numeral-scan), and a noun that took the
# wrong plural because the helper's other three branches had never run (plural-check). They answer different
# questions and all three have to pass before an Arabic screen is ready, so a lane runs this and not three
# commands it might remember two of.
#
# latin-scan and numeral-scan need a built tree and google-chrome; plural-check reads the source and needs
# neither. Every one of them proves itself first - a planted defect it must catch - because a check that has
# only ever been seen to pass is not a check.
#
# usage: tools/arabic-checks.sh [index.html]
# exit:  0 all three pass, 1 one of them found something, 3 one could not run
set -uo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
PAGE=${1:-"$DIR/../../ident-web/index.html"}
fail=0
run() {
  local name="$1"; shift
  echo "== $name"
  "$@"
  local rc=$?
  if [ $rc -ne 0 ]; then
    echo "   ^ $name exited $rc"
    fail=1
    [ $rc -eq 3 ] && exit 3
  fi
}
run "plural forms (source)" node "$DIR/plural-check.mjs"
run "Latin words in Arabic (18 screens)" bash "$DIR/latin-scan.sh" "$PAGE"
run "Latin digits in Arabic (18 screens)" bash "$DIR/numeral-scan.sh" "$PAGE"
echo
[ $fail -eq 0 ] && echo "arabic checks: all three pass" || echo "arabic checks: something above is red"
exit $fail
