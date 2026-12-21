#!/usr/bin/env bash
# The gate refuses what THIS change broke, and reports the rest.
#
#   pre-push-consistency.sh ... > out.txt; gate-baseline.sh --record out.txt    # refresh main's baseline
#   gate-baseline.sh --compare out.txt                                          # classify a run against it
#
# WHY. On 2026-12-21 main carried seven failing rules from four other lanes' trees. Every lane that ran the gate
# saw seven failures that were not its own, and the only sane-looking move was to bypass - which is how a real
# break hides behind an old one. A gate that cannot be green while main is red is a gate everybody learns to
# skip; a gate that names what this change broke and reports the rest keeps both properties.
#
# THE RULES, in order:
#   - a rule red on main and red the same way here is INHERITED: printed with its owner, never refuses.
#   - a rule green on main and red here is THIS CHANGE: refused, with the rule's own message.
#   - a rule red on main and red DIFFERENTLY here is THIS CHANGE: a changed message is a changed failure, and
#     the difference is what a lane would use to slip a new break in behind an old name.
#   - a rule red here that the baseline does not mention at all is THIS CHANGE, because the baseline was
#     recorded on main and a rule that is red on main is in it.
set -uo pipefail
BASE=tools/ci/gate-baseline-main.json
OWNERS=tools/ci/gate-rule-owners.json
MODE=${1:?usage: gate-baseline.sh --record|--compare <file>}
FILE=${2:?usage: gate-baseline.sh --record|--compare <file>}
[ -r "$FILE" ] || { echo "COULD-NOT-RUN: $FILE is not readable"; exit 3; }

# One record per failing rule: the rule's name and a short hash of the message it failed with, so "red the same
# way" is a fact and not a guess.
extract() {
  awk '
    /^FAIL  / { line=substr($0,7); i=index(line,":"); if (i>0) { name=substr(line,1,i-1); msg=substr(line,i+1) } else { name=line; msg="" }
                gsub(/^[ \t]+|[ \t]+$/,"",name); print name "\t" msg }
  ' "$1"
}

if [ "$MODE" = '--record' ]; then
  # ONE KEY PER RULE, ONE HASH PER FAILING INSTANCE. A rule can fire more than once - i18n-half-strings fires
  # once for prism and once for lucid - and two entries with the same key is not a JSON document, it is a file
  # that keeps whichever came last. Measured on the first recording: prism's line was silently dropped.
  tmp=$(mktemp)
  extract "$FILE" | python3 -c '
import sys, hashlib, json, collections
d = collections.defaultdict(set)
for line in sys.stdin:
    name, _, msg = line.rstrip("\n").partition("\t")
    if not name: continue
    d[name].add(hashlib.sha256(msg.encode()).hexdigest()[:12])
print(json.dumps({k: sorted(v) for k, v in sorted(d.items())}, indent=2))' > "$tmp"
  if [ -r "$BASE" ] && cmp -s "$tmp" "$BASE"; then
    echo "gate baseline: unchanged ($(grep -c '":' "$BASE" 2>/dev/null || echo 0) red rule(s) on main)"
    rm -f "$tmp"; exit 0
  fi
  mv "$tmp" "$BASE"
  echo "gate baseline: recorded $(grep -c '":' "$BASE") red rule(s) on main into $BASE"
  exit 0
fi

if [ "$MODE" != '--compare' ]; then echo "FAIL: unknown mode $MODE"; exit 2; fi
[ -r "$BASE" ] || { echo "COULD-NOT-RUN: $BASE does not exist, so what was already red on main is unknown"; exit 3; }

owner_of() {
  python3 - "$1" <<'PY' 2>/dev/null || echo "unassigned"
import json,sys
try:
    d=json.load(open('tools/ci/gate-rule-owners.json'))
except Exception:
    print('unassigned'); raise SystemExit
print(d.get(sys.argv[1], 'unassigned'))
PY
}

new=0; inherited=0
while IFS=$'\t' read -r name msg; do
  [ -n "$name" ] || continue
  h=$(printf '%s' "$msg" | sha256sum | cut -c1-12)
  was=$(python3 -c '
import json,sys
d=json.load(open("tools/ci/gate-baseline-main.json"))
v=d.get(sys.argv[1])
if v is None: print("")
elif isinstance(v,list): print("same" if sys.argv[2] in v else "different")
else: print("same" if v==sys.argv[2] else "different")
' "$name" "$h" 2>/dev/null || true)
  if [ -z "$was" ]; then
    echo "NEW RED: $name - $(owner_of "$name") - this change broke it: $msg"
    new=$((new+1))
  elif [ "$was" = "same" ]; then
    echo "INHERITED RED: $name - $(owner_of "$name") - not caused by this change"
    inherited=$((inherited+1))
  else
    echo "CHANGED RED: $name - $(owner_of "$name") - it was red on main and this change fails it differently: $msg"
    new=$((new+1))
  fi
done < <(extract "$FILE")

if [ "$new" -gt 0 ]; then
  echo "gate: $new rule(s) this change broke, $inherited inherited from main and named above. The push is refused."
  exit 1
fi
echo "gate: every failing rule ($inherited) was already red on main and is named above with its owner. Nothing this change broke - the push continues."
exit 0
