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

# AND THE IDENTITY OF WHAT FAILED, WHICH IS NOT THE RULE'S NAME. Measured 2026-12-24: rule-fixtures failed because
# a fixture it had just been given was failing, and the gate inherited that red from main and issued a receipt -
# the receipt said the tree was measured. The message half of the key above cannot see it: pre-push-consistency.sh
# prints the rule's DESCRIPTION after the colon, which is the same text on every run of every tree. So the runner
# now prints a FAIL-AT line carrying the fixture path and the failing case, and this reads it.
extract_ident() {
  awk '
    /^FAIL-AT  / { line=substr($0,10); i=index(line,"  "); if (i>0) { name=substr(line,1,i-1); ident=substr(line,i+2) } else { name=line; ident="" }
                   gsub(/^[ \t]+|[ \t]+$/,"",name); gsub(/^[ \t]+|[ \t]+$/,"",ident)
                   if (name != "" && ident != "") print name "\t" ident }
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
  IDENTS=$(mktemp)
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
  extract_ident "$FILE" > "$IDENTS"
  extract "$FILE" | python3 -c '
import sys, hashlib, json, collections
d = collections.defaultdict(set)
for line in sys.stdin:
    name, _, msg = line.rstrip("\n").partition("\t")
    if not name: continue
    d[name].add(hashlib.sha256(msg.encode()).hexdigest()[:12])
unmeasured = [l for l in (sys.argv[3] or "").split("\n") if l.strip()]

# THE IDENTITY OF A FAILURE IS WHAT FAILED, NOT WHERE THE RUN HAPPENED TO PUT IT. Measured 2026-12-24: feed-rows-agree
# prints the path of the temp file it compared, so every run of it produces a different identity and every later
# failure reads as NEW RED - a rule that can never be inherited is a rule that reds every lane on every push.
# The gate refusing to inherit what it cannot match is right; the identity was wrong. So the run-varying tokens
# are normalised out before the comparison, on both sides, and the RAW text is kept: the gate output keeps every
# line the rule printed, and push.sh keeps the last 400 of them beside the receipt.
def normalise(ident):
    import re as _re
    i = ident
    i = _re.sub(r"/tmp/[^\s:;)\]]+", "<tmp>", i)
    i = _re.sub(r"\bpid [0-9]+\b", "pid <n>", i)
    i = _re.sub(r"\b[0-9a-f]{7,40}\b", "<sha>", i)
    i = _re.sub(r"\b[0-9]{4,}\b", "<n>", i)
    return i
idents = collections.defaultdict(set)
for line in open(sys.argv[4]):
    name, _, ident = line.rstrip("\n").partition("\t")
    if name and ident: idents[name].add(normalise(ident))
doc = {"_commit": sys.argv[1], "_checkout": sys.argv[2],
       "_unmeasured_here": {"count": len(unmeasured), "rules": unmeasured,
                            "why": "these need a tree from another repository, so this checkout cannot measure them; they are not red and they are not passing"},
       "rules": {k: sorted(v) for k, v in sorted(d.items())},
       "_identities": {k: sorted(v) for k, v in sorted(idents.items())}}
print(json.dumps(doc, indent=2))' "$SHA" "$CHECKOUT" "$(awk '/^COULD-NOT-RUN-external/{f=1;next} /^[A-Z]/{f=0} f && /^  - /{sub(/^  - /,"");print}' "$FILE" 2>/dev/null)" "$IDENTS" > "$tmp"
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

# ONE VERDICT PER FAILING RULE, AND THE VERDICT IS ABOUT WHAT FAILED INSIDE IT.
# The message hash alone could not do this: the FAIL line carries the rule's description, so the hash is the same
# on every run of every tree and "red the same way" degenerated into "red at all". Measured 2026-12-24, a fixture
# added to a tree under a rule already red on main rode through as inherited and the gate wrote a receipt.
# So the comparison uses the identity pre-push-consistency.sh now prints on a FAIL-AT line - the fixture path and
# the failing case - and three things are this change and never inherited:
#   - an identity the baseline has never seen;
#   - an identity whose path is not in the baseline's own commit, because a fixture that did not exist at the base
#     cannot have been failing there;
#   - a rule whose message hash differs while its identities match, which means the rule itself changed.
VERDICTS=$(python3 - "$FILE" "$BASE" "$(command -v git >/dev/null 2>&1 && echo yes || echo no)" <<'GATEIDENT'
import json, subprocess, sys, hashlib

# THE IDENTITY OF A FAILURE IS WHAT FAILED, NOT WHERE THE RUN HAPPENED TO PUT IT. Measured 2026-12-24: feed-rows-agree
# prints the path of the temp file it compared, so every run of it produces a different identity and every later
# failure reads as NEW RED - a rule that can never be inherited is a rule that reds every lane on every push.
# The gate refusing to inherit what it cannot match is right; the identity was wrong. So the run-varying tokens
# are normalised out before the comparison, on both sides, and the RAW text is kept: the gate output keeps every
# line the rule printed, and push.sh keeps the last 400 of them beside the receipt.
def normalise(ident):
    import re as _re
    i = ident
    i = _re.sub(r"/tmp/[^\s:;)\]]+", "<tmp>", i)
    i = _re.sub(r"\bpid [0-9]+\b", "pid <n>", i)
    i = _re.sub(r"\b[0-9a-f]{7,40}\b", "<sha>", i)
    i = _re.sub(r"\b[0-9]{4,}\b", "<n>", i)
    return i

out_path, base_path, have_git = sys.argv[1], sys.argv[2], sys.argv[3] == "yes"
fails = []
for line in open(out_path, errors="replace").read().split("\n"):
    if line.startswith("FAIL  "):
        rest = line[6:]
        name, _, msg = rest.partition(":")
        # msg is kept EXACTLY as it stands, because the baseline was recorded from the same text: trimming it
        # here made every rule read as changed, which is the same defect wearing the opposite mask.
        fails.append([name.strip(), msg, []])
    elif line.startswith("FAIL-AT  ") and fails:
        rest = line[9:]
        name, _, ident = rest.partition("  ")
        if name.strip() == fails[-1][0] and ident.strip():
            fails[-1][2].append(ident.strip())

base = json.load(open(base_path))
rules = base.get("rules", {})
base_idents = base.get("_identities", {}) or {}
commit = base.get("_commit", "")

def path_of(ident):
    return ident.split(" :: ", 1)[0].strip()

def in_base_tree(path):
    if not (have_git and commit and path):
        return True
    try:
        return subprocess.run(["git", "cat-file", "-e", commit + ":" + path],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    except Exception:
        return True

new = inherited = 0
for name, msg, idents in fails:
    h = hashlib.sha256(msg.encode()).hexdigest()[:12]
    was = rules.get(name)
    known = None if base_idents.get(name) is None else {normalise(i) for i in base_idents.get(name)}
    if was is None:
        print("NEW RED: %s - this change broke it: %s" % (name, msg))
        new += 1
        continue
    hashes = was if isinstance(was, list) else [was]
    if idents and known is not None:
        idents = [normalise(i) for i in idents]
        unseen = [i for i in idents if i not in known]
        absent = [i for i in idents if not in_base_tree(path_of(i))]
        if unseen or absent:
            why = []
            if unseen: why.append("a failure the baseline never saw: " + "; ".join(unseen))
            if absent: why.append("a path that does not exist at the baseline's commit " + (commit or "(unknown)") + ": " + "; ".join(path_of(i) for i in absent))
            print("CHANGED RED: %s - it was red on main and this change adds to it: %s" % (name, " / ".join(why)))
            new += 1
            continue
        if h in hashes:
            print("INHERITED RED: %s - not caused by this change (same %d failure(s): %s)" % (name, len(idents), "; ".join(idents)))
            inherited += 1
        else:
            print("CHANGED RED: %s - it was red on main, on the same fixtures, and this change fails it differently: %s" % (name, msg))
            new += 1
        continue
    if h in hashes:
        print("INHERITED RED: %s - not caused by this change" % name)
        inherited += 1
    else:
        print("CHANGED RED: %s - it was red on main and this change fails it differently: %s" % (name, msg))
        new += 1
print("#COUNTS %d %d" % (new, inherited))
GATEIDENT
)
printf '%s\n' "$VERDICTS" | grep -v '^#COUNTS ' | while IFS= read -r l; do
  [ -n "$l" ] || continue
  case $l in
    "NEW RED: "*)     n=${l#NEW RED: }; n=${n%% - *}; echo "NEW RED: $n - $(owner_of "$n") - this change broke it: ${l#*this change broke it: }" ;;
    "INHERITED RED: "*) echo "$l" ;;
    "CHANGED RED: "*) n=${l#CHANGED RED: }; n=${n%% - *}; echo "CHANGED RED: $n - $(owner_of "$n") - ${l#* - }" ;;
    *) echo "$l" ;;
  esac
done
new=$(printf '%s\n' "$VERDICTS" | sed -n 's/^#COUNTS \([0-9]*\) .*/\1/p')
inherited=$(printf '%s\n' "$VERDICTS" | sed -n 's/^#COUNTS [0-9]* \([0-9]*\)$/\1/p')
new=${new:-0}; inherited=${inherited:-0}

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
  echo "gate: $new rule(s) this change broke, $inherited inherited from main and named above. The push is refused."
  exit 1
fi
echo "gate: every failing rule ($inherited) was already red on main and is named above with its owner. Nothing this change broke - the push continues."
exit 0
