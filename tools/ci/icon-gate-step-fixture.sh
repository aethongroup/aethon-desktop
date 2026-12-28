#!/usr/bin/env bash
# Proves the ten launcher-icon steps behave as gates, in the shape they are actually written.
#
# Three things are checked against each workflow's own step body, not against a copy:
#   1. the body is valid shell - the first version of this step carried a stray "} | tee" and never ran;
#   2. a measured difference (tool exit 1) FAILS the step;
#   3. a could-not-run (tool exit 3) exits 0 and prints COULD-NOT-RUN, and an equal report (exit 0)
#      exits 0 and prints PASS.
#
# Measured 2026-12-28: runs 52350342736 and 52354892239 went red with "COULD-NOT-RUN" over a report that
# said verdict=equal, because the tool's exit code was set inside a brace group piped to tee. A fixture
# that only reads the YAML text would have passed that step. This one runs it.
set -u
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root" || exit 1
fail=0
n=0
say() { printf '%s\n' "$*"; }

extract() { # $1 = workflow file; prints the icon step's run body, dedented by 10 spaces
  python3 - "$1" <<'PY'
import sys
lines = open(sys.argv[1]).read().splitlines()
start = None
for i, l in enumerate(lines):
    if l.strip().startswith('- name: The launcher icon inside the built APK'):
        start = i
        break
if start is None:
    sys.exit('no launcher-icon step in %s' % sys.argv[1])
b = None
for j in range(start, len(lines)):
    if lines[j].strip() == 'run: |':
        b = j + 1
        break
if b is None:
    sys.exit('the launcher-icon step in %s has no run: |' % sys.argv[1])
end = len(lines)
for j in range(b, len(lines)):
    if lines[j].startswith('      - name:'):
        end = j
        break
print('\n'.join(l[10:] if l.startswith(' ' * 10) else l.lstrip() for l in lines[b:end]))
PY
}

stubdir=$(mktemp -d); work=$(mktemp -d)
cat > "$stubdir/python3" <<'PY'
#!/usr/bin/env bash
case "$*" in
  *--self-test*) echo "self-test: all cases behaved"; exit 0 ;;
esac
echo "icon entry: mipmap/ic_launcher"
echo "summary: tree=$STUB_TREE layers compared=10 not compared=1 verdict=$STUB_VERDICT"
exit "${STUB_RC:?}"
PY
chmod +x "$stubdir/python3"

for wf in .github/workflows/*.yml; do
  grep -q 'launcher icon inside the built APK' "$wf" || continue
  n=$((n + 1))
  body="$work/step.sh"
  extract "$wf" > "$body" || { say "FAIL $wf: the step body could not be extracted"; fail=1; continue; }

  if ! bash -n "$body"; then
    say "FAIL $wf: the step body is not valid shell"; fail=1; continue
  fi

  tree_rel=$(sed -n 's/^tree="\$GITHUB_WORKSPACE\/\(.*\)"$/\1/p' "$body" | head -1)
  apk_rel=$(sed -n 's/^apk="\$GITHUB_WORKSPACE"\/\(.*\)$/\1/p' "$body" | head -1)
  if [ -z "$tree_rel" ] || [ -z "$apk_rel" ]; then
    say "FAIL $wf: the step no longer names its own tree and APK in the shape this fixture reads"; fail=1; continue
  fi

  run_case() { # $1 = tool exit, $2 = verdict word, $3 = expected step exit, $4 = a word the summary must hold
    rm -rf "$work/ws"; mkdir -p "$work/ws/$tree_rel" "$(dirname "$work/ws/$apk_rel")" "$work/tmp"
    : > "$work/ws/$apk_rel"
    : > "$work/summary"
    ( cd "$work/ws" && env PATH="$stubdir:$PATH" GITHUB_WORKSPACE="$work/ws" GITHUB_STEP_SUMMARY="$work/summary" \
        RUNNER_TEMP="$work/tmp" STUB_RC="$1" STUB_VERDICT="$2" STUB_TREE="$work/ws/$tree_rel" \
        bash "$body" > "$work/out" 2>&1 )
    rc=$?
    if [ "$rc" != "$3" ]; then
      say "FAIL $wf (tool exit $1): the step exited $rc, not $3"; sed -n '1,6p' "$work/out"; return 1
    fi
    if ! grep -q "$4" "$work/summary"; then
      say "FAIL $wf (tool exit $1): the summary does not carry '$4'"; say "--- summary"; cat "$work/summary"; return 1
    fi
    return 0
  }

  run_case 0 equal 0 PASS || { fail=1; continue; }
  run_case 1 different 1 'FAIL: the launcher icon' || { fail=1; continue; }
  run_case 3 could-not-run 0 'COULD-NOT-RUN' || { fail=1; continue; }
  say "ok $wf: equal passes, a difference fails, a could-not-run does not"
done

if [ "$n" != 10 ]; then
  say "FAIL: $n launcher-icon steps were found, not 10 - the fleet's ten products each have one"
  fail=1
fi
rm -rf "$stubdir" "$work"
[ "$fail" = 0 ] && say "icon gate fixture: all $n steps behave - a difference fails, a cut that could not measure does not"
exit "$fail"
