#!/usr/bin/env bash
# THE CHAIN'S ANSWERS, ONE AT A TIME, AGAINST A FAKE gh.
#
# The chain exists because a run that concluded success is the client's word. So the fixture plays a leg that
# goes green and does nothing, a dispatch that starts no run, a leg that refuses with a sentence, and a gate
# that reports success while the release is still a draft. Each has to produce its own sentence, and two of
# them are then planted as faults in the chain itself to watch the fixture say no.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
sut="$here/chain-run.sh"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
fake="$work/bin"; mkdir -p "$fake"
pass=0; fail=0

# SCEN picks the world the fake gh reports:
#   green      every leg concludes success and does its work
#   norun      the dispatch returns success and no run appears
#   legfail    the windows leg concludes failure with a step and a sentence
#   noasset    every leg concludes success, and the release carries no windows asset
#   stilldraft the gate concludes success and the release is still a draft
cat > "$fake/gh" <<'FAKE'
#!/usr/bin/env bash
scen="${SCEN:-green}"
args="$*"
case "$args" in
  "workflow run "*)
    exit 0 ;;
  *"/actions/workflows/"*"/runs?event=workflow_dispatch"*)
    # --jq is the caller's filter; the fake answers what that filter would have produced.
    if [ "$scen" = norun ]; then :; else echo "900"; fi
    exit 0 ;;
  *"/actions/runs/900/jobs")
    if [ "$scen" = legfail ]; then
      echo '{"jobs":[{"name":"windows","conclusion":"failure","steps":[{"name":"The release says which web build it packaged","conclusion":"failure"}]}]}'
    else echo '{"jobs":[{"name":"build","conclusion":"success","steps":[]}]}'; fi
    exit 0 ;;
  "run view 900 "*"--json status,conclusion"*)
    if [ "$scen" = legfail ]; then echo "completed failure"; else echo "completed success"; fi
    exit 0 ;;
  "run view 900 "*"--log-failed"*)
    echo "windows\tThe release says which web build it packaged\t2027-01-01T00:00:00Z FAIL: the token in GH_TOKEN is not allowed to read cortex-desktop-v5.162.45"
    exit 0 ;;
  "run view 900 "*)
    echo "completed success"; exit 0 ;;
  "release view cortex-desktop-v5.162.45 --repo owner/repo --json assets --jq .assets[].name")
    echo "build-identity-win.json"
    [ "$scen" = noasset ] || echo "CORTEX-Setup-5.162.45-1.exe"
    echo "CORTEX-5.162.45.deb"; echo "CORTEX-5.162.45.dmg"
    exit 0 ;;
  "release view cortex-desktop-v5.162.45 --repo owner/repo --json isDraft --jq .isDraft")
    if [ "$scen" = stilldraft ]; then echo "true"; else echo "false"; fi
    exit 0 ;;
  "release list "*)
    # SCEN=nopayload is a version whose payload leg has not run: nothing to find by the tag format.
    [ "$scen" = nopayload ] || echo "cortex-payload-v5.162.45-v4f1961160402"
    echo "cortex-desktop-v5.162.45"; exit 0 ;;
  *"/contents/cortex/desk-src/package.json"*)
    echo "eyJ2ZXJzaW9uIjoiNS4xNjIuNDUifQ=="; exit 0 ;;   # {"version":"5.162.45"}
  "release view cortex-payload-v5.162.45-v4f1961160402 "*)
    echo "cortex-payload-v5.162.45-v4f1961160402"; exit 0 ;;
  *) echo "unexpected gh call: $args" >&2; exit 99 ;;
esac
FAKE
chmod +x "$fake/gh"

cat > "$fake/curl" <<'FAKECURL'
#!/usr/bin/env bash
# The chain reads the site's version.json to learn which commit the payload would pack. Anything else is handed to
# the real curl, so the fake cannot quietly answer for a tool it does not model.
case "$*" in
  *version.json*) echo '{"product":"cortex","build":"v1953ca08078d","version":"5.162.45","source_commit":"deadbeefcafe"}'; exit 0 ;;
  *) real=$(PATH=${PATH#*:} command -v curl) || { echo "no real curl behind the fake" >&2; exit 127; }; exec "$real" "$@" ;;
esac
FAKECURL
chmod +x "$fake/curl"


cat > "$fake/node" <<'FAKENODE'
#!/usr/bin/env bash
# The chain's only use of node is tools/release/served-vs-committed.mjs, which measures the live site against
# this tree. Anything else is handed to the real node, so the fake cannot quietly answer for a tool it does
# not model.
case "$*" in
  *served-vs-committed.mjs*)
    if [ "${SCEN:-green}" = drifty ]; then
      echo "cortex          DRIFT         committed v4f1961160402  served 20270101183819"
      exit 1
    fi
    echo "cortex          MATCH         committed v4f1961160402  served v4f1961160402"
    exit 0 ;;
  *)
    real=$(PATH=${PATH#*:} command -v node) || { echo "no real node behind the fake" >&2; exit 127; }
    exec "$real" "$@" ;;
esac
FAKENODE
chmod +x "$fake/node"


run() { # name expected-exit expected-text [scenario] [extra args]
  local name="$1" want="$2" text="$3" scen="${4:-green}"; shift 4 || true
  local out got
  out="$(cd "$work" && SCEN="$scen" CHAIN_START_SECONDS=0 CHAIN_POLL_SECONDS=0 PATH="$fake:$PATH" bash "$sut" --version 5.162.45 --repo owner/repo --publish true --wait-minutes 1 "$@" 2>&1)"; got=$?
  if [ "$got" = "$want" ] && printf '%s' "$out" | grep -qF "$text"; then
    echo "  ok   $name (exit $got)"; pass=$((pass+1))
  else
    echo "  FAIL $name: wanted exit $want containing '$text', got exit $got:"; printf '%s\n' "$out" | sed 's/^/       /'; fail=$((fail+1))
  fi
}

run "every leg does its work" 0 "chain: cortex 5.162.45 done through publish" green --from windows
run "a dispatch that starts nothing" 3 "the dispatch returned success and no run" norun --from windows
run "a leg that refuses names its step and sentence" 1 "LEG windows REFUSED" legfail --from windows
run "a green leg with no asset on the release" 1 "carries no asset matching" noasset --from windows
run "a gate that leaves the release a draft" 1 "is still a draft" stilldraft --from publish
run "a site that does not serve this tree" 1 "does not serve this repository's tree" drifty --from windows
# THE ID AGREES AND THE NUMBER DOES NOT, which is the 2027-01-02 shape: the served tree's desk reads 5.162.45 and
# the cut is 5.162.46, so a payload packed from that tree would ship a .45 desktop under a .46 tag.
run "a served tree whose desk is a version behind the cut" 1 "reads 5.162.45, not 5.162.46" green --from windows --version 5.162.46
# A PLAN DISPATCHES NOTHING, SO IT CANNOT READ AN OUTCOME. This is the case that cost three presses of the chain
# on 2027-01-02: --dry-run skipped the legs on purpose and then asked whether the leg it had just not dispatched
# had done its work, so the plan for a version with no payload yet refused naming the release that leg creates.
run "a plan reads no outcomes" 0 "nothing dispatched, so there is no run to read back" nopayload --from payload --dry-run

# THE FIXTURE MUST BE ABLE TO SAY NO. Two faults, planted in the chain, each of which the suite has to catch.
good="$work/good.sh"; cp "$sut" "$good"
echo "-- planted fault 1: a failed leg read as a success"
python3 - "$sut" <<'PLANT1'
import sys
p=sys.argv[1]; s=open(p).read()
old='    "completed "*) refuse_leg "$leg" "$id" "${concl#completed }" ;;'
new='    "completed "*) say "LEG $leg: run $id concluded success"; return 0 ;;'
assert old in s, "the line this fault plants on has moved; the fixture is not testing what it says"
open(p,'w').write(s.replace(old,new))
PLANT1
out="$(cd "$work" && SCEN=legfail CHAIN_START_SECONDS=0 CHAIN_POLL_SECONDS=0 PATH="$fake:$PATH" bash "$sut" --version 5.162.45 --repo owner/repo --publish true --wait-minutes 1 --from windows 2>&1)"; got=$?
if [ "$got" = 1 ]; then echo "  FAIL fault 1 not caught (a failed leg still passed)"; fail=$((fail+1)); else echo "  ok   fault 1 caught (exit $got)"; pass=$((pass+1)); fi
cp "$good" "$sut"
echo "-- planted fault 2: the outcome never read back, so a green run is taken as the work"
python3 - "$sut" <<'PLANT2'
import sys
p=sys.argv[1]; s=open(p).read()
old='      printf \'%s\\n\' "$names" | grep -qE "$pattern" \\'
new='      true \\'
assert old in s, "the asset check this fault plants on has moved; the fixture is not testing what it says"
open(p,'w').write(s.replace(old,new))
PLANT2
out="$(cd "$work" && SCEN=noasset CHAIN_START_SECONDS=0 CHAIN_POLL_SECONDS=0 PATH="$fake:$PATH" bash "$sut" --version 5.162.45 --repo owner/repo --publish true --wait-minutes 1 --from windows 2>&1)"; got=$?
if [ "$got" = 1 ]; then echo "  FAIL fault 2 not caught (a missing asset still passed)"; fail=$((fail+1)); else echo "  ok   fault 2 caught (exit $got)"; pass=$((pass+1)); fi
cp "$good" "$sut"; chmod +x "$sut"

echo "-- planted fault 3: the served desk version never compared"
python3 - "$sut" <<'PLANT3'
import sys
p = sys.argv[1]; s = open(p).read()
old = '  if [ "$desk" != "$VERSION" ]; then'
assert old in s, "the comparison this fault plants on has moved"
i = s.index(old)
j = s.index('  fi\n', i) + len('  fi\n')
open(p, 'w').write(s[:i] + s[j:])
PLANT3
out="$(cd "$work" && SCEN=green CHAIN_START_SECONDS=0 CHAIN_POLL_SECONDS=0 PATH="$fake:$PATH" bash "$sut" --version 5.162.46 --repo owner/repo --publish true --wait-minutes 1 --from windows 2>&1)"; got=$?
# The fault is caught when the sentence naming both numbers is gone. What happens after it is a different refusal
# (the tree version check), which is why this asserts on the sentence and not on the exit code.
case "$out" in
  *"reads 5.162.45, not 5.162.46"*) echo "  FAIL fault 3 not caught (a .45 desktop under a .46 cut passed the site check)"; fail=$((fail+1)) ;;
  *) echo "  ok   fault 3 caught (the sentence naming both numbers is gone)"; pass=$((pass+1)) ;;
esac
cp "$good" "$sut"; chmod +x "$sut"

echo "$pass passed, $fail failed"
[ "$fail" = 0 ]
