#!/usr/bin/env bash
# The poison arm's own preconditions, proved three ways: a refused write is COULD-NOT-RUN, a 200 that stored nothing
# is COULD-NOT-RUN, and a snapshot that really carries the marker goes on to be judged. The block is EXTRACTED from
# the workflow as it stands rather than copied here, so a change to the step that drops a guard fails this test.
set -u
W=${1:-}
if [ -z "$W" ]; then
  for c in "$(cd "$(dirname "$0")/../../../.." 2>/dev/null && pwd)/.github/workflows/almahdy-gate-store.yml" \
           "$(cd "$(dirname "$0")/../../.." 2>/dev/null && pwd)/.github/workflows/almahdy-gate-store.yml"; do
    [ -f "$c" ] && { W=$c; break; }
  done
fi
[ -n "${W:-}" ] && [ -f "$W" ] || { echo "FAIL: no almahdy-gate-store.yml found; pass its path"; exit 1; }

block=$(mktemp); stub=$(mktemp -d)
awk '/pcode=\$\(curl/{f=1} f{print} /poison confirmed in KV/{f=0}' "$W" > "$block"
grep -q 'poison confirmed in KV' "$block" || { echo "FAIL: the step has no confirmation that the poison is in KV"; exit 1; }
# AND EVERY REFUSAL MUST STILL BE THERE. The behavioural cases below cannot tell a missing read-back refusal from
# a marker check that happens to catch the same stub - a 500 with an empty body fails the marker grep anyway - so
# deleting that case left the test green. Found by deleting it: the marker-guard deletion reddened, the read-back
# deletion did not. This line is what makes a dropped guard a red test rather than a quiet hole.
grep -q 'the poison could not be read back' "$block" || { echo "FAIL: the step has no refusal for a poison read-back that failed"; exit 1; }
# AND THE SAME FOR THE REFUSED WRITE. Deleting it also left the test green: a 401 falls through to the read-back,
# whose stub answers 000, and that refusal exits 3 as well - the same exit code from a different guard. Each
# precondition gets its own line here, because three cases that share one exit code cannot tell three guards apart.
grep -q 'the poison write was refused' "$block" || { echo "FAIL: the step has no refusal for a poison write that was refused"; exit 1; }

cat > "$stub/curl" <<'CURL'
#!/usr/bin/env bash
n=$(( $(cat "$STUB_COUNT" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STUB_COUNT"
out=""; prev=""
for a in "$@"; do [ "$prev" = "-o" ] && out=$a; prev=$a; done
cv="STUB_CODE_$n"; bv="STUB_BODY_$n"
[ -n "$out" ] && printf '%s' "${!bv:-}" > "$out"
printf '%s' "${!cv:-000}"
CURL
chmod +x "$stub/curl"

run() { # run <label> <want-exit> <codes/body for call 1 and 2>
  local label=$1 want=$2; shift 2
  local dir; dir=$(mktemp -d); : > "$dir/count"
  ( export PATH="$stub:$PATH" STUB_COUNT="$dir/count" TOKEN=t CF_API=https://x CF_ACCOUNT=a KV=k TOK=/dev/null "$@"
    bash "$block" ) > "$dir/out" 2>&1
  local rc=$?
  if [ "$rc" = "$want" ]; then echo "ok   $label (exit $rc)"; rm -rf "$dir"; return 0; fi
  echo "FAIL $label: exit $rc, wanted $want"; sed -n '1,3p' "$dir/out" | sed 's/^/       /'; rm -rf "$dir"; return 1
}

fail=0
run "a refused poison write is could-not-run" 3 STUB_CODE_1=401 STUB_BODY_1='{"error":"no kv write"}' || fail=1
run "a 200 that stored nothing is could-not-run" 3 STUB_CODE_1=200 STUB_BODY_1='{}' STUB_CODE_2=200 STUB_BODY_2='{"v":1,"s":{"marker":"none"}}' || fail=1
run "a read-back that fails is could-not-run" 3 STUB_CODE_1=200 STUB_BODY_1='{}' STUB_CODE_2=500 STUB_BODY_2='' || fail=1
run "a snapshot that really carries the marker goes on" 0 STUB_CODE_1=200 STUB_BODY_1='{}' STUB_CODE_2=200 STUB_BODY_2='{"v":999999999,"t":0,"s":{"marker":"SNAPSHOT-POISON"}}' || fail=1

rm -rf "$stub" "$block"
[ "$fail" = 0 ] && { echo "POISON WRITE: pass"; exit 0; } || { echo "POISON WRITE: failed"; exit 1; }
