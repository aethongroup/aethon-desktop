#!/usr/bin/env bash
# The cases for api-flags.sh. No network, no gh: the translation is asserted, not discovered in a publish.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
S="$HERE/api-flags.sh"
FAILS=0
check() { # label expected-lines... -- args...
  local label="$1"; shift
  local want=(); while [ "$1" != "--" ]; do want+=("$1"); shift; done; shift
  local got; got=$(bash "$S" "$@" 2>/dev/null); local rc=$?
  local w; w=$(printf '%s\n' "${want[@]}" | sed '/^$/d')
  if [ "$got" = "$w" ]; then echo "ok: $label"; else
    echo "FAIL: $label"; echo "  wanted: $(echo "$w" | tr '\n' ' ')"; echo "  got:    $(echo "$got" | tr '\n' ' ')"; FAILS=$((FAILS+1)); fi
}
check "--latest becomes the API's make_latest field" -F make_latest=true -- --latest
check "no flags, nothing added" -- 
check "--notes-file becomes a body field" -F body=@/tmp/x.md -- --notes-file /tmp/x.md
check "--name becomes a name field" -f name=v1.10.77 -- --name v1.10.77
check "a raw field is passed as it was given" -F draft=false -- -F draft=false
# the case that broke the publish: a flag this script does not know must be refused, not forwarded
out=$(bash "$S" --draft=maybe 2>&1); rc=$?
if [ "$rc" = 2 ] && echo "$out" | grep -q REFUSED; then echo "ok: an unknown flag is refused (exit 2)"; else
  echo "FAIL: an unknown flag was not refused (exit $rc): $out"; FAILS=$((FAILS+1)); fi
# and it must refuse even when a known flag comes first
out=$(bash "$S" --latest --draft=maybe 2>&1); rc=$?
[ "$rc" = 2 ] && echo "ok: a known flag followed by an unknown one still refuses" || { echo "FAIL: exit $rc"; FAILS=$((FAILS+1)); }
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS case(s) failed"; exit 1; fi
echo "RESULT: api-flags-test PASS"
