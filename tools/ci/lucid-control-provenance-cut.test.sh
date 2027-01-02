#!/usr/bin/env bash
# The control gate publishes ANOTHER run's release object, so the commit it checks against cannot be its own
# head: $GITHUB_SHA there is the dispatch ref, not the tree the APK was built from.
#
# Measured 2027-01-02 on run 53276041562: the object named fa4e53b (the cut), the control run's head was
# ae91174 (the dispatch ref), and the provenance step refused a CORRECT object with "RELEASE OBJECT IS NOT
# THIS BUILD'S". The fix is not to hand the check the object's own target - that makes the comparison true by
# construction and the foreign-object case would never fire again. The cut is carried through the hand-off
# from the run that made the object, and an empty cut refuses instead of falling back to $GITHUB_SHA.
#
# This drives the provenance step's own shell out of the workflow, with a stub for the tool, so the wiring is
# what is measured. It fails on the tree before the fix, which is the point: the negative case below cannot
# pass when nothing declares the cut.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 3
WF=.github/workflows/lucid-control-gate.yml
BUILD=.github/workflows/lucid-build-android.yml
bad=0
ok(){ printf '%s %s\n' "$( [ "$1" = 0 ] && echo ok || echo FAIL )" "$2"; [ "$1" = 0 ] || bad=$((bad+1)); }

# The step's run block, dedented, exactly as the runner would execute it.
BLOCK=$(python3 - "$WF" <<'PY'
import sys,re
lines=open(sys.argv[1],encoding='utf-8').read().split('\n')
start=None
for i,l in enumerate(lines):
    if 'Provenance: the release says which commit built its bytes' in l: start=i
    if start is not None and i>start and re.match(r'^      - name:', l): end=i; break
else: end=len(lines)
if start is None: print('MISSING'); raise SystemExit
body=lines[start:end]
try: ri=next(i for i,l in enumerate(body) if l.strip().startswith('run:'))
except StopIteration: print('NO-RUN'); raise SystemExit
first=body[ri]
inline=first.split('run:',1)[1].strip()
if inline and inline not in ('|','>','|-','>-'): print(inline); raise SystemExit
out=[]
for l in body[ri+1:]:
    if l.strip()=='' : out.append(''); continue
    out.append(l[10:] if l.startswith(' '*10) else l.strip())
txt='\n'.join(out).strip('\n')
txt=txt.replace('${{ inputs.cut_sha }}','${CUT}').replace('${{ inputs.tag }}','${TAG}')
print(txt)
PY
)
case "$BLOCK" in MISSING|NO-RUN) ok 1 "the provenance step exists in $WF"; exit 1;; esac

# A stub tool: it records the arguments it was handed and exits with what the case wants.
STUB=$(mktemp -d)
cat > "$STUB/provenance-step.sh" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" > "$ARGS_FILE"
exit "${STUB_EXIT:-0}"
SH
chmod +x "$STUB/provenance-step.sh"

run_block() { # <cut> <stub-exit> -> stdout, exit code in $RC
  local body="${BLOCK//tools\/release\/provenance-step.sh/$STUB/provenance-step.sh}"
  CUT="$1" TAG=lucid-android-v1.10.189 ARGS_FILE="$STUB/args" STUB_EXIT="$2" \
    GITHUB_SHA=ae91174c1aade914bfcaad128a7491d9dc36e44c bash -c "$body" 2>&1
}

# 1. THE NEGATIVE CASE THAT MATTERS: nothing declares the cut, so it must refuse rather than fall back to
#    $GITHUB_SHA. On the tree before the fix the step runs the tool with no --commit and exits 0 here.
OUT=$(CUT_EMPTY=1 run_block "" 0); RC=$?
ok $([ "$RC" -eq 5 ] && echo 0 || echo 1) "an undeclared cut refuses (exit $RC, wanted 5)"
case "$OUT" in *"REFUSING: no cut commit was declared"*) ok 0 "and says so in a sentence";; *) ok 1 "and says so in a sentence: $OUT";; esac

# 2. THE PASSING CASE: the declared cut reaches the tool as --commit.
run_block "fa4e53b72ba474aef36750567d398fc6ecd8ca03" 0 >/dev/null; RC=$?
ok $([ "$RC" -eq 0 ] && echo 0 || echo 1) "a declared cut runs the check (exit $RC)"
ok $([ "$(cat "$STUB/args" 2>/dev/null)" = "lucid-android-v1.10.189 --commit fa4e53b72ba474aef36750567d398fc6ecd8ca03" ] && echo 0 || echo 1) "and hands the tool the declared cut, not this run head: '$(cat "$STUB/args" 2>/dev/null)'"

# 3. THE FOREIGN OBJECT STILL REFUSES: the tool's own answer is passed through, never swallowed.
OUT=$(run_block "fa4e53b72ba474aef36750567d398fc6ecd8ca03" 5); RC=$?
ok $([ "$RC" -eq 5 ] && echo 0 || echo 1) "a tool that refuses a foreign object still fails the step (exit $RC)"

# 4. THE HAND-OFF CARRIES IT: the build run must declare the cut it made, or the input is never filled.
grep -q 'cut_sha=' "$BUILD" && ok 0 "the build run passes cut_sha to the control gate" || ok 1 "the build run passes cut_sha to the control gate"
grep -q 'CUT: ${{ inputs.source_sha || github.sha }}' "$BUILD" && ok 0 "and takes it from the cut it made, not from the run head" || ok 1 "and takes it from the cut it made, not from the run head"

rm -rf "$STUB"
if [ "$bad" -eq 0 ]; then echo; echo "all cases pass"; else echo; echo "$bad case(s) failed"; fi
exit $([ "$bad" -eq 0 ] && echo 0 || echo 1)
