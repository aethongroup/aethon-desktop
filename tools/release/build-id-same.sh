#!/usr/bin/env bash
# Is the id a package stamps the same build as the id its site stamps?
#
# One place, because two copies of a comparison drift apart and this one already did: on 2026-12-22 web-drift's
# forge row compared "forge-v82ad551" with "v82ad551" as strings, called the same build a drift, and turned the
# only clean row of the previous run dirty with nothing changed in between. A product prefix and a leading "v"
# are spelling; the id is the build.
#
# usage: build-id-same.sh <product> <packaged-id> <site-id>
#   exit 0  same build   (prints "<norm> == <norm>")
#   exit 1  different    (prints "<norm> != <norm>")
#   exit 3  could not compare - one side is empty
#   --self-test  drives both directions and the empty case
set -uo pipefail

# A BUILD ID IS NOT CASE-SENSITIVE HERE. Every id this repository stamps is a lowercase hex digest, so a
# capital V or a capitalised body is spelling rather than a different build - and a comparison that
# turned on case would report drift for a hand-typed id that names the same bytes.
norm() { printf '%s' "$1" | sed -E "s/^${2}-//I; s/^[vV]//" | tr 'A-Z' 'a-z'; }

if [ "${1:-}" = "--self-test" ]; then
  fails=0
  say() { # say <ok> <message>
    if [ "$1" = 0 ]; then echo "PASS: $2"; else echo "FAIL: $2"; fails=$((fails+1)); fi
  }
  a=$(norm "forge-v82ad551" forge); b=$(norm "v82ad551" forge)
  [ "$a" = "$b" ]; say $? "a product prefix is spelling, not a different build ($a vs $b)"
  a=$(norm "v82ad551" prism); b=$(norm "v82ad552" prism)
  [ "$a" != "$b" ]; say $? "two different ids stay different ($a vs $b)"
  a=$(norm "V82AD551" forge); b=$(norm "v82ad551" forge)
  [ "$a" = "$b" ]; say $? "a capital V is the same id ($a vs $b)"
  a=$(norm "prism-vc7d738d" prism); b=$(norm "vc7d738d" prism)
  [ "$a" = "$b" ]; say $? "another product's prefix is stripped too ($a vs $b)"
  out=$(bash "$0" forge "forge-v82ad551" "v82ad551"); rc=$?
  [ "$rc" = 0 ]; say $? "the tool itself says same ($out, exit $rc)"
  out=$(bash "$0" forge "forge-v82ad551" "v82ad552"); rc=$?
  [ "$rc" = 1 ]; say $? "the tool itself says different ($out, exit $rc)"
  out=$(bash "$0" forge "" "v82ad551"); rc=$?
  [ "$rc" = 3 ]; say $? "an empty id is could-not-compare, not a difference ($out, exit $rc)"
  echo "build-id-same self-test: $((7-fails)) of 7 cases as expected"
  exit $([ "$fails" = 0 ] && echo 0 || echo 1)
fi

product="${1:-}"; a="${2:-}"; b="${3:-}"
[ -n "$product" ] && [ -n "$a" ] && [ -n "$b" ] || { echo "could not compare: product='$product' packaged='$a' site='$b'"; exit 3; }
an=$(norm "$a" "$product"); bn=$(norm "$b" "$product")
if [ "$an" = "$bn" ]; then echo "$an == $bn"; exit 0; fi
echo "$an != $bn"; exit 1
