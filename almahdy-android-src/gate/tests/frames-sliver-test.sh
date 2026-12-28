#!/usr/bin/env bash
# The torn-frame rule, proved both ways: it drops the sliver that failed run 52173015985, it keeps real marks,
# and the test itself can fail - a rule that drops everything is caught here rather than in a gate run.
set -u
G=${1:-$(cd "$(dirname "$0")/.." && pwd)}
F="$G/frames.py"
[ -f "$F" ] || { echo "FAIL: no frames.py at $F"; exit 1; }
fail=0
say() { printf '%s %s\n' "$1" "$2"; }

# 1. the file's own self-test, which carries the five sliver cases
out=$(python3 "$F" --self-test 2>&1); rc=$?
case "$out" in *"SELF-TEST PASS"*) say ok "frames.py --self-test passes";; *) say FAIL "frames.py --self-test did not pass (rc=$rc)"; echo "$out" | tail -3; fail=1;; esac

# 2. the rule's behaviour, read out of the file that ships rather than restated here
probe() { # probe <path> ; prints the five verdicts
  python3 - "$1" <<'PY'
import os, re, sys
src = open(sys.argv[1], encoding='utf-8').read()
i = src.find('def is_torn_sliver')
if i < 0:
    print('MISSING'); raise SystemExit
j = src.find('\ndef ', i + 1)
fn = src[i:j if j > 0 else len(src)]
ns = {'os': os, 'DENSITY': 3.0}
exec(fn, ns)
f = ns['is_torn_sliver']
print(' '.join(str(bool(f(w, h, 3.0))) for w, h in [(8, 1150), (168, 165), (145, 145), (8, 40), (120, 1400)]))
PY
}
got=$(probe "$F")
want="True False False False False"
if [ "$got" = "$want" ]; then say ok "the rule drops the 8x1150 sliver and keeps the four real shapes"; else say FAIL "the rule reads '$got', expected '$want'"; fail=1; fi

# 3. the test can go red: a rule that drops every frame must be caught by exactly this check
tmp=$(mktemp); sed 's|return (long_side / float(short_side)) >= ratio and (short_side / density) < min_dp|return True|' "$F" > "$tmp"
got2=$(probe "$tmp"); rm -f "$tmp"
if [ "$got2" = "MISSING" ]; then say FAIL "the rule could not be read, so nothing here proves the check can go red"; fail=1
elif [ "$got2" = "$want" ]; then say FAIL "a rule that drops every frame passed - the check cannot go red"; fail=1
else say ok "a rule that drops every frame is caught ($got2)"; fi

# 3b. RUN 52262395774's exact trio: 8x1150 between two 168x165 frames. Only the middle one may be dropped.
trio=$(python3 - "$F" <<'Q7XK'
import os, sys
src = open(sys.argv[1], encoding='utf-8').read()
i = src.find('def is_torn_sliver')
if i < 0:
    print('MISSING'); raise SystemExit
j = src.find('\ndef ', i + 1)
ns = {'os': os, 'DENSITY': 3.0}
exec(src[i:j if j > 0 else len(src)], ns)
f = ns['is_torn_sliver']
print(' '.join(str(bool(f(w, h, 3.0))) for w, h in [(168, 165), (8, 1150), (145, 145)]))
Q7XK
)
if [ "$trio" = "False True False" ]; then say ok "the 8x1150 frame that beat the rule is the only one dropped from its trio"
else say FAIL "the trio reads '$trio', expected 'False True False'"; fail=1; fi

# 3c. AND IT HAS TO BE DROPPED WHERE THE JUDGEMENT HAPPENS, not in one loop downstream. Run 52262395774 proved
# that: the rule existed, the frame was torn, and the centring check still read it as a mark 356 px off centre.
drop_at=$(grep -n 'marks = _kept' "$F" | head -1 | cut -d: -f1)
judge_at=$(grep -n 'the launch mark is off centre' "$F" | head -1 | cut -d: -f1)
if [ -n "$drop_at" ] && [ -n "$judge_at" ] && [ "$drop_at" -lt "$judge_at" ]; then
  say ok "a torn frame is dropped before the launch mark is judged for centring (line $drop_at before $judge_at)"
else say FAIL "the drop is at '${drop_at:-nowhere}' and the centring judgement at '${judge_at:-nowhere}' - a torn frame is judged as a mark"; fail=1; fi

# 4. and the log has to say a frame was dropped, with its name
if grep -q 'MARK FRAME DROPPED' "$F"; then say ok "a dropped frame is named in the log"; else say FAIL "nothing prints MARK FRAME DROPPED"; fail=1; fi

[ "$fail" = 0 ] && { echo "FRAMES SLIVER: pass"; exit 0; } || { echo "FRAMES SLIVER: failed"; exit 1; }
