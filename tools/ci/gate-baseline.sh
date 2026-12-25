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
# WHAT IS RED ON MAIN, AS AN INPUT. The default is the recorded file; a test may point it at its own, because a
# fixture whose verdict depends on what main happens to have recorded is not a fixture - it passes on the day the
# rule is red on main and fails the day it is not, which is how the attribution fixture broke on 2026-12-24 at
# 15:06 after passing at 14:44 with nothing about the rule changed.
BASE=${GATE_BASELINE_FILE:-tools/ci/gate-baseline-main.json}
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
  # ONLY A FULL CHECKOUT MAY RECORD THE BASELINE. A partial clone lists rules that could not run as if they were
  # red on main, and once that is a JSON file nobody can tell the difference. record-fold.yml runs it on a full
  # checkout, which is why the baseline lives there; --allow-partial exists for a deliberate local experiment and
  # says so in the file it writes.
  # ...AND THE RULES THAT CAN NEVER BE MEASURED HERE ARE NOT THE SAME THING AS A CHECKOUT THAT CANNOT SEE.
  #
  # The refusal above exists for a partial clone: it lists rules that could not run as if they were red on main,
  # and once that is a JSON file nobody can tell the difference. A rule in the COULD-NOT-RUN-external bucket is
  # not that. It needs a tree from another repository, so it cannot be measured in this checkout by
  # construction, on any day, however complete the clone - and refusing to record because of it means the
  # baseline can never be recorded at all. Measured 2026-12-21 on run 50918918592: record-fold.yml checks out
  # with fetch-depth: 0, the three external rules were named, and gate-baseline.sh --record exited 3, so the
  # fold's baseline step was red every five minutes and the file it protects could never be written. A gate
  # nobody can pass is one everybody learns to skip.
  #
  # So: an external unmeasured rule is recorded as unmeasured-here, by name, with its count, in the file
  # itself. It is never counted as passing, never counted as red, and the file says which of the three it is.
  # A BUCKET HEADER IS NOT AN UNMEASURED RULE, AND A RAW LINE HAS TO SAY WHICH BUCKET IT IS IN.
  # Measured 2026-12-22 on run 51069386927: the fold's gate output held the header "COULD-NOT-RUN-external (4)"
  # and four raw lines reading "COULD-NOT-RUN  <rule>", so counting lines that start with COULD-NOT-RUN found 5
  # and counting the external spelling found 1 - the header - the two numbers disagreed, and --record refused on
  # a run whose only unmeasured rules were external. The fold's baseline step was red every five minutes and the
  # file it protects could never be refreshed. Both halves are fixed: the runner tags an external raw line
  # COULD-NOT-RUN-external, and this counts raw lines (two spaces after the word) rather than headers (a count
  # in parentheses). A header can never make a run refuse again.
  CNR_NONEXT=$(grep -c '^COULD-NOT-RUN  ' "$FILE" 2>/dev/null || true)
  CNR_EXT=$(grep -c '^COULD-NOT-RUN-external  ' "$FILE" 2>/dev/null || true)
  CNR_ALL=$(( ${CNR_NONEXT:-0} + ${CNR_EXT:-0} ))
  if [ "${CNR_NONEXT:-0}" -gt 0 ] && [ "${ALLOW_PARTIAL:-0}" != "1" ]; then
    echo "COULD-NOT-RUN: this run measured nothing for at least one rule that should have run here, so it is not a picture of main and must not become the baseline. Run it where the rules can see what they need (record-fold.yml records it from a full checkout), or set ALLOW_PARTIAL=1 to record a partial baseline deliberately - it will say so in the file."
    # A REFUSAL THAT NAMES NOTHING SENDS THE NEXT READER TO THE LOG TO GUESS. record-fold.yml prints only the
    # last twelve lines of the gate output, so on 2026-12-21 the fold was red every five minutes and the reason
    # sat above the cut. Every line that made this a refusal is printed here, by name.
    # AND IT PRINTS WHAT IT COUNTED, because on 2026-12-22 the fold refused with this message while the only
    # COULD-NOT-RUN group in its visible output was the external one - and the list below was empty, so the
    # refusal named nothing and sent the reader to a log whose cut hid the reason. The two numbers that decided
    # it are printed here whether or not the list is empty.
    echo "  counts: ${CNR_ALL:-0} unmeasured rule line(s), of which ${CNR_EXT:-0} are external (measured in another repository, not a reason to refuse) and ${CNR_NONEXT:-0} should have run here"
    echo "  the line(s) that made this a refusal:"
    NONEXT=$(grep '^COULD-NOT-RUN  ' "$FILE" 2>/dev/null | head -10)
    if [ -n "$NONEXT" ]; then printf '%s\n' "$NONEXT" | sed 's/^/    /'; else echo "    (none - the counts above disagree with an empty list, which is itself the defect)"; fi
    exit 3
  fi
  # ONE KEY PER RULE, ONE HASH PER FAILING INSTANCE. A rule can fire more than once - i18n-half-strings fires
  # once for prism and once for lucid - and two entries with the same key is not a JSON document, it is a file
  # that keeps whichever came last. Measured on the first recording: prism's line was silently dropped.
  tmp=$(mktemp)
  # THE RECORD SAYS WHICH COMMIT AND WHICH KIND OF CHECKOUT IT CAME FROM. A baseline recorded in a partial clone
  # lists rules that could not run there as if they were red on main, and a later reader has no way to tell the
  # difference once it is a JSON file. So the file carries its own provenance: the commit, and whether any rule
  # reported that it measured nothing.
  SHA=$(git rev-parse HEAD 2>/dev/null || echo unknown)
  # A FULL CHECKOUT WITH EXTERNAL RULES IS STILL A FULL CHECKOUT. The flag says which kind of checkout this
  # recording came from, so it must not read "partial" merely because a rule that needs another repository's
  # tree could not be measured here - that is true of every full checkout on every day. It reads partial only
  # when a rule that should have run here did not.
  if [ "${CNR_NONEXT:-0}" -gt 0 ]; then CHECKOUT=partial; else CHECKOUT=full; fi
  extract "$FILE" | python3 -c '
import sys, hashlib, json, collections
d = collections.defaultdict(set)
for line in sys.stdin:
    name, _, msg = line.rstrip("\n").partition("\t")
    if not name: continue
    d[name].add(hashlib.sha256(msg.encode()).hexdigest()[:12])
unmeasured = [l for l in (sys.argv[3] or "").split("\n") if l.strip()]
doc = {"_commit": sys.argv[1],
       # WRITTEN EVERY TIME, so the sentence survives a re-record. The commit is the tree the baseline
       # was taken on: a measurement, not a key. The rows name rules, and a rule keeps its name when the
       # tree moves under it, so this line may be refreshed and must never be matched on, deleted as a
       # stray, or read as the identity of anything. tools/ci/lint-baseline-keys.py classifies this file.
       "_commit_note": "the tree this baseline was taken on - a measurement, not a key: the rows name rules, and a rule keeps its name when the tree moves under it",
       "_checkout": sys.argv[2],
       "_unmeasured_here": {"count": len(unmeasured), "rules": unmeasured,
                            "why": "these need a tree from another repository, so this checkout cannot measure them; they are not red and they are not passing"},
       "rules": {k: sorted(v) for k, v in sorted(d.items())}}
print(json.dumps(doc, indent=2))' "$SHA" "$CHECKOUT" "$(awk '/^COULD-NOT-RUN-external/{f=1;next} /^[A-Z]/{f=0} f && /^  - /{sub(/^  - /,"");print}' "$FILE" 2>/dev/null)" > "$tmp"
  # THE COUNT IS THE NUMBER OF RED RULES, NOT THE NUMBER OF LINES IN THE JSON. Measured 2026-12-22: this read
  # "recorded 7 red rule(s) on main" while the file it had just written held none - the seven were the document's
  # own keys and the four unmeasured-rule strings, every one of which contains a quote and a colon. A report that
  # overstates what it recorded is the same defect as a check that cannot look.
  red_count() { python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1])).get("rules",{})))' "$1" 2>/dev/null || echo unknown; }
  if [ -r "$BASE" ] && cmp -s "$tmp" "$BASE"; then
    echo "gate baseline: unchanged ($(red_count "$BASE") red rule(s) on main)"
    rm -f "$tmp"; exit 0
  fi
  mv "$tmp" "$BASE"
  echo "gate baseline: recorded $(red_count "$BASE") red rule(s) on main into $BASE"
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

new=0; inherited=0; unmeasured_now=0; inherited_files=0
# THE FILES THIS CHANGE TOUCHES, which is the only thing that can say whose finding a path is. The gate is given
# them by push.sh (CHANGED_PATHS); a caller that runs the gate by hand gets the same answer from git, against
# the upstream tip when there is one and the parent commit otherwise. No network: a gate line may not wait on a
# host.
# WHOSE FILE IS THIS FINDING IN is a different question from WHICH RULES MUST RE-RUN, and push.sh answers the
# second with the base's delta - the files main moved by - because those are the ones whose change can reach a
# rule. Using that same list to attribute a finding charged another lane's file to this push: measured 2026-12-24
# 15:29, `pipe-status` refused a two-commit stack for .github/workflows/redline-win-installer.yml, a file neither
# commit touches. So the attribution reads PUSH_CHANGED_PATHS when push.sh supplies it, and falls back to
# CHANGED_PATHS only for a caller that has one list for both questions.
attrib=$(printf '%s\n' "${PUSH_CHANGED_PATHS:-${CHANGED_PATHS:-}}")
changed=$(printf '%s\n' "${CHANGED_PATHS:-}")
if [ -z "$(printf '%s' "$changed" | tr -d '[:space:]')" ]; then
  _base=$(git merge-base HEAD origin/main 2>/dev/null || true)
  [ -n "$_base" ] || _base=$(git rev-parse HEAD~1 2>/dev/null || true)
  [ -n "$_base" ] && changed=$(git diff --name-only "$_base" HEAD 2>/dev/null || true)
fi
# THE PATHS A FAILING RULE NAMES, from its own indented detail lines. Only tokens that look like a repository
# path (they carry a slash and a dot in the last segment) are taken, so a message that quotes a command cannot
# turn into a filename.
rule_paths() { # <gate output file> <rule name>
python3 - "$1" "$2" <<'PY' 2>/dev/null || true
import re, sys
f, name = sys.argv[1], sys.argv[2]
inside = False
paths = []
for line in open(f, errors='replace'):
    if line.startswith('FAIL  '):
        inside = line[6:].split(':', 1)[0].strip() == name
        continue
    if inside:
        if not line.strip() or line[:1] not in ' \t':
            inside = False
            continue
        for m in re.finditer(r'[A-Za-z0-9_.\-]+(?:/[A-Za-z0-9_.\-]+)+\.[A-Za-z0-9]+', line):
            paths.append(m.group(0))
for p in sorted(set(paths)):
    print(p)
PY
}
while IFS=$'\t' read -r name msg; do
  [ -n "$name" ] || continue
  h=$(printf '%s' "$msg" | sha256sum | cut -c1-12)
  was=$(python3 -c '
import json,sys
d=json.load(open(sys.argv[3])).get("rules", {})
v=d.get(sys.argv[1])
if v is None: print("")
elif isinstance(v,list): print("same" if sys.argv[2] in v else "different")
else: print("same" if v==sys.argv[2] else "different")
' "$name" "$h" "$BASE" 2>/dev/null || true)
  # A RULE THE BASELINE COULD NOT MEASURE IS NOT A RULE THIS CHANGE BROKE. Measured 2026-12-24: the baseline
  # recorded at bc18184 lists `build-id` under _unmeasured_here ("these need a tree from another repository, so
  # this checkout cannot measure them"), and a checkout that does carry cortex's tree measured it and found it
  # red - cortex's sw.js carrying v0fc021e while its own bytes derive vd71b828. Because the rule was absent from
  # `rules`, --compare called it "NEW RED: this change broke it" on three pushes that touch neither cortex nor
  # its stamp. The honest reading is neither inherited nor broken: the baseline has no verdict about this rule
  # on main, so it cannot attribute its redness to anybody. It gets its own bucket, it does not refuse, and it
  # says in the same breath that it is not a pass.
  was_unmeasured=$(python3 -c '
import json,sys
try:
    d=json.load(open(sys.argv[2])).get("_unmeasured_here",{}).get("rules",[])
except Exception:
    d=[]
name=sys.argv[1]
print("1" if any(r.split(":")[0].strip()==name for r in d) else "0")
' "$name" "$BASE" 2>/dev/null || echo 0)
  if [ -z "$was" ] && [ "$was_unmeasured" = "1" ]; then
    echo "UNMEASURED-ON-MAIN: $name - $(owner_of "$name") - the baseline could not measure this rule on main, so its failure here is not evidence about this change, and it is not a pass: $msg"
    unmeasured_now=$((unmeasured_now+1))
  elif [ -z "$was" ]; then
    # WHOSE FILE IS THE FINDING IN? A rule that scans every file can find something another lane put on main, and
    # charging that to whoever pushes next makes the gate the thing every lane has to argue with. Measured
    # 2026-12-24 14:41: this lane's stack touches six files, none of them LUCID's, and `tool-absence` failed on
    # lucid-android-src/gate/device-gate.sh:822 - a file byte-identical to main's - so the push was refused for
    # another lane's line. So a NEW RED whose findings name only files this change does not touch is INHERITED,
    # counted, printed with its file, and never refuses. It is not a pass: the line above says so, and the
    # summary prints how many were inherited this way so the debt stays visible.
    paths=$(rule_paths "$FILE" "$name")
    mine=0; theirs=0; their_list=""
    if [ -n "$paths" ]; then
      while IFS= read -r p; do
        [ -n "$p" ] || continue
        if printf '%s\n' "$attrib" | grep -Fxq -- "$p"; then
          mine=$((mine+1))
        else
          theirs=$((theirs+1)); their_list="$their_list $p"
        fi
      done <<< "$paths"
    fi
    if [ "$mine" -eq 0 ] && [ "$theirs" -gt 0 ]; then
      echo "INHERITED RED: $name - $(owner_of "$name") - every file it names is one this change does not touch ($theirs file(s):$their_list), so it is not this change's to answer for: $msg"
      inherited_files=$((inherited_files+1))
    else
      echo "NEW RED: $name - $(owner_of "$name") - this change broke it: $msg"
      new=$((new+1))
    fi
  elif [ "$was" = "same" ]; then
    echo "INHERITED RED: $name - $(owner_of "$name") - not caused by this change"
    inherited=$((inherited+1))
  else
    echo "CHANGED RED: $name - $(owner_of "$name") - it was red on main and this change fails it differently: $msg"
    new=$((new+1))
  fi
done < <(extract "$FILE")

# A GATE THAT COULD NOT RUN IS A REFUSAL, IN ITS OWN BUCKET. The three buckets are separate everywhere else, and
# they stay separate here: a rule that measured nothing in this checkout has not passed, so this push is refused
# on it - but it is named as COULD-NOT-RUN with the reason the rule itself gave, never as a red.
blind=$(grep -c '^COULD-NOT-RUN (' "$FILE" 2>/dev/null || true)
if [ "${blind:-0}" -gt 0 ]; then
  echo "COULD-NOT-RUN: $blind rule group(s) measured nothing in this checkout, so this push cannot claim them:"
  grep -A3 '^COULD-NOT-RUN (' "$FILE" | sed 's/^/  /'
  echo "gate: refused - a rule that could not run here is not a pass. Supply what each line above names (the workflow checks the owning repository out) or push from a full checkout."
  exit 1
fi
if [ "$new" -gt 0 ]; then
  echo "gate: attribution - $new rule(s) this change broke (mine), $inherited inherited from main by rule, $inherited_files inherited by file (findings in files this change does not touch, named above with their files)"
  echo "gate: $new rule(s) this change broke, $inherited inherited from main and named above. The push is refused."
  exit 1
fi
if [ "$unmeasured_now" -gt 0 ]; then
  echo "gate: $unmeasured_now rule(s) failed here that main's baseline could not measure, so nobody can say whether this change broke them - they are named above with their owner and they are NOT passing."
fi
echo "gate: attribution - 0 rule(s) this change broke (mine), $inherited inherited from main by rule, $inherited_files inherited by file (findings in files this change does not touch, named above with their files)"
echo "gate: every failing rule ($((inherited+inherited_files))) was already red on main or names only files this change does not touch, and is named above with its owner. Nothing this change broke - the push continues."
exit 0
