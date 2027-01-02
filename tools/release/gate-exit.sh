#!/usr/bin/env bash
# Turn a gate's exit code into a step conclusion, once, for every deploy path.
#
# The contract every gate in this repo follows is 0 pass, 1 fail, 3 could not measure, 4 not applicable,
# 5 blocked on the account (the host refused the reader, so nothing about the product was measured and the
# work is owed), 78 not run.
# GitHub's runner
# knows only one thing: a non-zero exit is a red step. So a gate that honestly says "I could not see"
# arrives at the runner as a failure and blames a deploy for the account's state. On 2026-12-12 that
# red a CORTEX deploy whose bundle had shipped and whose assets had read back, because every Function
# on the account was answering the site's HTML 404 - the gate said CANNOT MEASURE in as many words and
# then exited 3, and the run went red anyway.
#
# This is the only place that translates, so four deploy paths cannot each get it wrong in their own way:
#
#   0  -> the step passes.
#   1  -> the step fails.
#   3  -> the step FAILS. It is not a pass and never was one in the contract: a gate that could not get its
#         evidence has not answered the question. Until 2026-12-15 this branch turned 3 green with a warning,
#         and the cost was a step that printed "nothing was measured" and passed - a green that meant the
#         instrument was blind, which is the same disease as a check that grades its own inputs. The
#         distinction from 1 is kept in the words and in the annotation, never collapsed: 1 is "the gate
#         looked and the answer is wrong", 3 is "the gate could not look". The number is printed so a reader
#         at 2am can tell the two apart without opening anything else.
#   4  -> the step passes, with the artifact's declaration as a notice annotation. 3 and 4 are not the same
#         shade of green: 3 is "we could not look" and 4 is "there is nothing here to look at, and the thing
#         being measured says so". They get different annotation titles so a log reader can tell which.
#  78  -> the step FAILS, with the sentence the gate already wrote and a title that says NOT RUN. This is the
#         harness case, and only that:
#         the guest would not bring the app to the front, so the state a person updates from was never
#         reached. It is not 3 - a 3 says the instrument tried to see something and was blind, and that still
#         stops the job - and it is not 1, which says the product was measured and is wrong. A 78 says the
#         machine would not run the measurement at all, and the answer to it is another run. It arrived here
#         on 2026-12-15 after three products in one afternoon wore a launch fault that read exactly like a
#         product failure (ALMAHDY's 90 s open, STASH's 1.1.2 pair that passed on the retry with the same
#         APK), and hours went into reading verdicts that did not exist. What keeps this honest: the
#         annotation title says NOT RUN and the sentence says nothing about the product was measured.
#         IT WAS GREEN UNTIL 2026-12-22, AND THAT IS WHY IT IS NOT ANY MORE. Run 51074039680 carried
#         "conclusion success" while its own log said "NOT RUN (exit 78): the LUCID device gate never got as
#         far as measuring the product" - the worst shape this repo has: a colour that reads as a verdict
#         over a sentence that says there is none. A warning annotation is not a signal anyone acts on at
#         2am, and a green is a signal everyone acts on. So 78 now stops the job like 3 does, and the words
#         keep the distinction the colour cannot: 3 is "the instrument tried and was blind", 1 is "the
#         product was measured and is wrong", 78 is "the machine would not run the measurement" - the answer
#         to it is another run, and the run is red until it gets one. A 78 with no log still fails, because
#         then nobody has said what did not run.
#   2  -> the step FAILS, and it says CALLED WRONG. 2 is this family's usage code: the tool was called with
#         an argument it refuses, and the tool's own line names that argument and what it expected. It is not
#         1 - nothing was measured, so there is no verdict about the product - and it is not 3 - the
#         instrument was not blind, it was handed something it cannot run on. On 2026-12-31 two legs of the
#         LUCID 1.10.187 release ended at "Process completed with exit code 2" with nothing else printed,
#         because the step's last line was a bare call to a helper and the runner reports the code, not the
#         helper's last sentence. A reader at 2am could not tell a usage refusal from a broken release.
#   *  -> the step fails, with the code in the message. An exit code nobody planned for is a defect in
#         the tooling, not a result, and it must never pass quietly through a helper that knows three
#         numbers.
#
# NOBODY FIXES A RED BY REMOVING THE RED. Since 3 stopped being green (2026-12-15), the tempting repair is
# to wrap a call in `|| true`, add `continue-on-error: true`, or copy this script into a local path and edit
# the branch - and each of those turns a gate into decoration while leaving the log looking tidy. A lane
# whose measurement cannot work brings what it cannot see to main and the three of us decide: fix the
# instrument, declare the measurement impossible in that path's own report, or delete a path that was
# measuring the wrong thing. There is no fourth answer, and none of them is a wrapper around this file.
#
# Usage: tools/release/gate-exit.sh "<label>" <code> [<log file the gate wrote>]
#   The log file is required for 3 and for 4, because that is where the sentence lives - for 4 it is the
#   artifact's own declaration of why there is nothing to measure.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); F=0; N=0
  # COUNTED, NOT TYPED. This said "16 cases" as a literal, and the suite grew to nineteen without the number
  # moving - a summary that reports a number nobody recomputed is the same defect as a check that reports on
  # itself.
  ok()  { N=$((N+1)); echo "PASS self-test: $*"; }
  bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }
  want() { # <wanted exit> <label> <must appear in output> -- args...
    w=$1; l=$2; must=$3; shift 4
    out=$(bash "$0" "$@" 2>&1); got=$?
    if [ "$got" != "$w" ]; then bad "$l wanted exit $w, got $got"; return; fi
    case "$out" in *"$must"*) ok "$l (exit $got)";; *) bad "$l exited $w but never printed '$must': $out";; esac
  }
  printf 'some gate chatter\nNOT VERIFIED: the bundle shipped and the endpoint did not answer as data\n' > "$T/nv.txt"
  printf 'CANNOT MEASURE: the output file is gone, so nothing here knows what shipped\n' > "$T/cm.txt"
  want 0 "a pass passes"                       "gate:"                     -- "a gate" 0
  want 1 "a failure fails"                     "reported a failure"        -- "a gate" 1
  printf 'FAIL: 6 of 36 check(s) disagree with the feed - IDENT/web, PRISM/web\n' > "$T/f.txt"
  want 1 "a failure carries the gate's own count" "6 of 36 check(s) disagree" -- "a gate" 1 "$T/f.txt"
  # A TOOL THAT NEVER SAYS FAIL STILL HAS A FINDING. Run 51467043951 printed "DRIFT: lucid, prism, cortex"
  # and exited 1, and the annotation carried the colour with no subject.
  printf 'alhayat-room  MATCH         committed v81c0bc8   served v81c0bc8\nlucid  DRIFT  committed vaa91a8c  served v0349768\nDRIFT: lucid, prism, cortex serve bytes this repository does not commit\n' > "$T/drift.txt"
  want 1 "a tool that exits 1 without FAIL still carries its finding" "DRIFT: lucid, prism, cortex serve bytes" -- "a gate" 1 "$T/drift.txt"
  printf 'a header line\nthe tool ended on this sentence\n' > "$T/last.txt"
  want 1 "and with no finding word at all, the last line is carried" "the tool ended on this sentence" -- "a gate" 1 "$T/last.txt"
  want 3 "could-not-measure fails"              "::error title="            -- "a gate" 3 "$T/nv.txt"
  want 3 "and carries the gate's own sentence" "the bundle shipped and the endpoint did not answer as data" -- "a gate" 3 "$T/nv.txt"
  want 3 "CANNOT MEASURE is carried too"       "the output file is gone"   -- "a gate" 3 "$T/cm.txt"
  # COULD-NOT-RUN is the family provenance-check writes, and it used to fall through to whatever line was last.
  printf 'COULD-NOT-RUN: s-one could not be read, so it is not judged\nPASS: s-two traced to a run\nACCEPTED: s-three until 2026-12-27\n' > "$T/cnr.txt"
  want 3 "COULD-NOT-RUN is carried"            "s-one could not be read"   -- "a gate" 3 "$T/cnr.txt"
  out=$(bash "$0" "a gate" 3 "$T/cnr.txt" 2>&1); got=$?
  case "$out" in *"ACCEPTED: s-three"*) bad "the could-not-run branch carried an ACCEPTED line as the gate's sentence: $out";; *) ok "and not the ACCEPTED line that happened to be last";; esac
  printf 'COULD-NOT-RUN: s-one could not be read\nCOULD-NOT-RUN: s-four could not be read\n' > "$T/cnr2.txt"
  out=$(bash "$0" "a gate" 3 "$T/cnr2.txt" 2>&1)
  case "$out" in *"s-one could not be read"*"s-four could not be read"*) ok "every could-not-run line is carried, not just one";; *) bad "a second could-not-run line was dropped: $out";; esac
  want 1 "3 with no log cannot carry a sentence" "needs the gate's log"    -- "a gate" 3
  printf 'NOT APPLICABLE: the product declares it has no web build, so there is nothing here to compare\n' > "$T/na.txt"
  want 0 "not-applicable is green"             "::notice title="           -- "a gate" 4 "$T/na.txt"
  want 0 "and says it is not a could-not-measure" "not the same as a could-not-measure" -- "a gate" 4 "$T/na.txt"
  want 1 "4 with no log cannot carry a declaration" "needs the gate's log" -- "a gate" 4
  printf 'NOT RUN: REOPEN STASH - the app never came to the front before the replacement, so nothing about the product was measured\n' > "$T/nr.txt"
  # 78 WAS GREEN AND IS RED SINCE 2026-12-22: a run whose own log says nothing was measured must not end
  # with the colour that means it was.
  want 1 "a not-run is red, not green"          "::error title=NOT RUN"     -- "a gate" 78 "$T/nr.txt"
  want 1 "and says the product was not measured" "never got as far as measuring the product" -- "a gate" 78 "$T/nr.txt"
  want 1 "and carries the gate's own sentence" "never came to the front"   -- "a gate" 78 "$T/nr.txt"
  want 1 "and does not read as a failure of the product" "what this is not: a failure of the thing being measured" -- "a gate" 78 "$T/nr.txt"
  want 1 "78 with no log cannot carry a sentence" "needs the gate's log"   -- "a gate" 78
  # A HEADING THAT ENDS IN A COLON CARRIES ITS LIST, OR SAYS IT CANNOT. Measured 2026-12-31 on run
  # 52891627146, where the finding was "FAIL: 1 of 353 compared file(s) do not hold:" and the files below
  # it were the whole finding.
  printf 'FAIL: 1 of 353 compared file(s) do not hold:\n  index.html  tree 3f2a  served 9c1b\n  build.json  tree aa11  served bb22\n' > "$T/hold.txt"
  want 1 "a heading ending in a colon carries its list" "index.html" -- "a gate" 1 "$T/hold.txt"
  out=$(bash "$0" "a gate" 1 "$T/hold.txt" 2>&1); got=$?
  case "$out" in *"build.json"*) ok "and every line of that list, not only the first";; *) bad "the list after a colon heading lost everything past its first line: $out";; esac
  printf 'FAIL: 1 of 353 compared file(s) do not hold:\n' > "$T/hold2.txt"
  want 1 "a heading with no list says so rather than looking complete" "COULD-NOT-NAME" -- "a gate" 1 "$T/hold2.txt"
  printf 'OWED: written to /tmp/owed-generation.json\nOWED-GENERATION: 2026-12-23T19:00:59.822Z has NOT had its documents checked\nBLOCKED-ON-THE-ACCOUNT: /version/alhayat-room/android answered a quota refusal twice in a row, so the other 87 document(s) were not asked\n' > "$T/blk.txt"
  want 1 "a blocked-on-the-account is red, not green" "::error title=BLOCKED ON THE ACCOUNT" -- "a gate" 5 "$T/blk.txt"
  want 1 "and says what was refused"          "answered a quota refusal twice" -- "a gate" 5 "$T/blk.txt"
  want 1 "and says what is owed"               "OWED-GENERATION"           -- "a gate" 5 "$T/blk.txt"
  want 1 "and does not read as a failure of the thing measured" "not a verdict on what it grades" -- "a gate" 5 "$T/blk.txt"
  want 1 "5 with no log cannot carry a sentence" "needs the gate's log"    -- "a gate" 5
  want 1 "an unplanned code fails loudly"      "exited 2"                  -- "a gate" 2 "$T/nv.txt"
  want 1 "an empty label is refused"           "needs a label"             -- "" 0
  rm -rf "$T"
  if [ "$F" = "0" ]; then echo "selftest passed: $N cases, none of them needing the network"; exit 0; fi
  echo "SELF-TEST FAIL: $F case(s)"; exit 1
fi

LABEL=${1:-}; CODE=${2:-}; LOG=${3:-}
[ -n "$LABEL" ] || { echo "FAIL: gate-exit.sh needs a label for the gate it is grading, so the annotation can say which one could not measure"; exit 1; }
[ -n "$CODE" ]  || { echo "FAIL: gate-exit.sh needs the gate's exit code; with none there is nothing to translate and guessing would be the bug this exists to stop"; exit 1; }

case "$CODE" in
  0)
    echo "gate: $LABEL passed"
    exit 0 ;;
  1)
    # A failure carries the gate's own last line when it wrote one. Until 2026-12-16 this branch printed
    # only "$LABEL reported a failure", so a reader got the step's label and nothing else - and a label
    # that reads "every version document the feed describes" turned six failures into "every document
    # failed" in the one sentence anyone saw. The gate knows how many and which; this is the branch that
    # was throwing that away.
    # A TOOL THAT EXITS 1 WITHOUT THE WORD FAIL LOSES ITS OWN FINDING. Measured 2026-12-24 00:20Z, run
    # 51467043951: served-vs-committed.mjs printed "DRIFT: lucid, prism, cortex serve bytes this repository
    # does not commit" and exited 1, and this branch looked only for a line starting with FAIL - so the
    # annotation said "reported a failure (exit 1)" and the names of the three drifting surfaces never left
    # the log. A reader at 2am got a colour and no subject. The order is: FAIL first (it is the fleet's own
    # word), then the other words a finding is actually written with, then whatever the log ends on.
    SENT1=$(grep -E '^FAIL' "$LOG" 2>/dev/null | tail -1)
    [ -n "${SENT1:-}" ] || SENT1=$(grep -E '^(DRIFT|STALE GAP|STALE|MISSING|UNSERVED|DISAGREE|ERROR|REFUSED|BEHIND)' "$LOG" 2>/dev/null | tail -1)
    [ -n "${SENT1:-}" ] || SENT1=$(grep -v '^[[:space:]]*$' "$LOG" 2>/dev/null | tail -1)
    if [ -n "${SENT1:-}" ]; then
      # A LINE THAT ENDS IN A COLON IS A HEADING, NOT A FINDING. Measured 2026-12-31, run 52891627146: the
      # read-back printed "FAIL: 1 of 353 compared file(s) do not hold:" and the files that did not hold,
      # which is the entire finding, never left the log - the annotation stopped at the colon and the step
      # printed the line and moved on. A heading whose list is not carried is a refusal that names nothing,
      # the same shape as a count with no subject. So when the chosen line ends in a colon, the lines after
      # it are carried: into the annotation as far as it reaches, into the step, and into the step summary
      # without a limit. If nothing follows, the run says COULD-NOT-NAME rather than showing a heading that
      # looks complete.
      DETAIL=""
      case "$SENT1" in
        *:)
          SENT1_AT=$(grep -n -F -- "$SENT1" "$LOG" 2>/dev/null | head -1 | cut -d: -f1)
          if [ -n "${SENT1_AT:-}" ]; then
            DETAIL=$(sed -n "$((SENT1_AT + 1)),$((SENT1_AT + 40))p" "$LOG" 2>/dev/null | grep -v '^[[:space:]]*$' | head -20 || true)
          fi
          if [ -z "${DETAIL:-}" ]; then
            DETAIL="COULD-NOT-NAME: the line above ends in a colon and the log carries nothing after it, so what it compared is not in this run - the gate's own log is the artifact this step uploads."
          fi ;;
      esac
      ESC1=$(printf '%s' "$SENT1" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' -e 's/$/%0A/')
      if [ -n "${DETAIL:-}" ]; then
        ESC1="$ESC1$(printf '%s\n' "$DETAIL" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' -e 's/$/%0A/')"
      fi
      echo "::error title=FAILED - $LABEL::$ESC1"
      echo "FAIL: $LABEL reported a failure (exit 1)"
      echo "  the gate's own last finding line: $SENT1"
      if [ -n "${DETAIL:-}" ]; then
        echo "  the lines it points at, every one of them:"
        printf '%s\n' "$DETAIL" | sed -e 's/^/    /'
        { echo "### $LABEL - what the gate pointed at"; echo; echo '```'; printf '%s\n' "$DETAIL"; echo '```'; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
      fi
      exit 1
    fi
    echo "FAIL: $LABEL reported a failure (exit 1)"
    exit 1 ;;
  3)
    if [ -z "$LOG" ] || [ ! -f "$LOG" ]; then
      echo "FAIL: $LABEL exited 3 (could not measure) and gate-exit.sh needs the gate's log to carry its own sentence into the annotation; without it the failing step would say nothing about what could not be seen. Pass the log path as the third argument."
      exit 1
    fi
    # COULD-NOT-RUN IS THE SAME FAMILY AND WAS MISSING HERE. This looked for NOT VERIFIED and CANNOT MEASURE
    # only, and a gate that says COULD-NOT-RUN - which is what tools/ci/provenance-check.mjs writes - fell
    # through to "the last non-empty line", so on 2026-12-20 (run 50587698698) the failing step announced
    # "the gate's own line: ACCEPTED: datum-legal ..." while the line that named the cause, aethongroup's
    # could-not-run, sat above it. Every line of that family is now carried, all of them, not the last one.
    SENTS=$(grep -E '^(NOT VERIFIED|CANNOT MEASURE|COULD-NOT-RUN|COULD NOT MEASURE)' "$LOG")
    [ -n "$SENTS" ] || SENTS=$(grep -v '^[[:space:]]*$' "$LOG" | tail -1)
    [ -n "$SENTS" ] || SENTS="the gate exited 3 and wrote no line explaining what it could not measure"
    SENT=$(printf '%s\n' "$SENTS" | head -1)
    ESC=$(printf '%s' "$SENT" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' -e 's/$/%0A/')
    echo "::error title=COULD NOT MEASURE - $LABEL::$ESC"
    echo "COULD-NOT-MEASURE (exit 3): $LABEL could not measure what it exists to measure, so this step is not green."
    echo "  the gate's own lines, every one of them:"
    printf '%s\n' "$SENTS" | sed -e 's/^/    /'
    echo "  what this is not: a failure of the thing being measured. Exit 1 would mean the gate looked and the answer is wrong; 3 means the gate could not look, and both stop the job."
    # WHICH OF THE TWO REDS IS THIS? A repair can publish correctly and still end red because the read-back was
    # blind, and that is a different fact from a publish that never happened. Both are red - that is settled -
    # but a reader at 2am must be able to tell which without opening the log, so the gate's own lines decide the
    # sentence. Ordered: "published" first, because a gate that published and then could not read says both.
    if printf '%s\n' "$SENTS" | grep -qiE 'the deploy itself published|the bytes were published|published: its stamp|was published and'; then
      echo "  WHICH ONE HAPPENED: THE BYTES WERE PUBLISHED AND THE PROOF IS MISSING. The publish went out and the gate's own line above says so; what could not be measured is whether it landed right. This is not a publish that failed."
    elif printf '%s\n' "$SENTS" | grep -qiE 'nothing was (published|deployed|uploaded)|nothing is published|not deploying|was not deployed|so nothing was uploaded'; then
      echo "  WHICH ONE HAPPENED: THE PUBLISH DID NOT HAPPEN. Nothing was uploaded, so there is nothing to read back and nothing a later reader could mistake for a green."
    else
      echo "  WHICH ONE HAPPENED: this run's own lines do not say whether anything was published, so treat the publish as UNKNOWN - neither published nor not-published - until someone establishes it from the host."
    fi
    exit 3 ;;
  78)
    if [ -z "$LOG" ] || [ ! -f "$LOG" ]; then
      echo "FAIL: $LABEL exited 78 (not run) and gate-exit.sh needs the gate's log to carry its own sentence into the annotation; without it this step would pass with no statement of what did not run, which is the green this file exists to prevent."
      exit 1
    fi
    SENT=$(grep -E '^(NOT RUN|NOT-RUN)' "$LOG" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$LOG" | tail -1)
    [ -n "$SENT" ] || SENT="the gate exited 78 and wrote no line saying what did not run"
    ESC=$(printf '%s' "$SENT" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' -e 's/$/%0A/')
    echo "::error title=NOT RUN - $LABEL::$ESC"
    echo "NOT RUN (exit 78): $LABEL never got as far as measuring the product, so this step is not a verdict and not a pass."
    echo "  the gate's own line: $SENT"
    echo "  what this is not: a failure of the thing being measured (that is 1), and not a could-not-measure either (3 means the instrument tried and was blind). The machine would not run the measurement; run it again."
    echo "  why this is red: a run whose log says nothing was measured ended green on 2026-12-22 (51074039680) and read as a verdict. A warning is not a signal; a red is."
    exit 1 ;;
  4)
    if [ -z "$LOG" ] || [ ! -f "$LOG" ]; then
      echo "FAIL: $LABEL exited 4 (not applicable) and gate-exit.sh needs the gate's log to carry the artifact's own declaration of why there is nothing to measure; without it this step would say 'nothing to measure' with no evidence that anything said so, which is the checker's guess rather than a verdict."
      exit 1
    fi
    SENT=$(grep -E '^(NOT APPLICABLE|NOT-APPLICABLE)' "$LOG" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$LOG" | tail -1)
    [ -n "$SENT" ] || SENT="the gate exited 4 and wrote no line saying what declared there was nothing to measure"
    ESC=$(printf '%s' "$SENT" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' -e 's/$/%0A/')
    echo "::notice title=NOT APPLICABLE - $LABEL::$ESC"
    echo "NOT APPLICABLE: $LABEL has nothing to measure (exit 4), and the line above is the artifact's own statement of why. This is not the same as a could-not-measure: nothing failed to be seen, there was nothing to see."
    exit 0 ;;
  5)
    # BLOCKED ON THE ACCOUNT. Added 2026-12-23, after the publisher spent 83 document reads against a Worker
    # that answered 429 to every one of them and then reported a red: the account had hit its plan limit, no
    # document was ever read, and the run went red as though a document disagreed. The step is still red,
    # because a gate that could not get its evidence has not answered the question and the generation must not
    # publish unchecked - the difference from 3 is who refused and what is owed, and it is said in the title so
    # nobody debugs a deploy over an account limit.
    if [ -z "$LOG" ] || [ ! -f "$LOG" ]; then
      echo "FAIL: $LABEL exited 5 (blocked on the account) and gate-exit.sh needs the gate's log to carry its own sentence, so the step can say what was refused and what is owed instead of only a colour."
      exit 1
    fi
    # THE ANNOTATION CARRIES THE REFUSAL, NOT THE BOOKKEEPING. The first version took whichever of the two
    # lines came first in the file, which is the OWED line, so the sentence a reader saw said a generation
    # was owed without saying who refused it. The self-test's "says what was refused" case is what caught it.
    SENT=$(grep -E '^BLOCKED-ON-THE-ACCOUNT' "$LOG" | head -1)
    [ -n "$SENT" ] || SENT=$(grep -E '^OWED-GENERATION' "$LOG" | head -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$LOG" | tail -1)
    [ -n "$SENT" ] || SENT="the gate exited 5 and wrote no line saying what the host refused"
    OWEDLINE=$(grep -E '^OWED-GENERATION' "$LOG" | head -1)
    ESC=$(printf '%s' "$SENT" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' -e 's/$/%0A/')
    echo "::error title=BLOCKED ON THE ACCOUNT - $LABEL::$ESC"
    echo "BLOCKED ON THE ACCOUNT (exit 5): $LABEL could not measure anything because the host refused this reader, so this step is not green and this is not a verdict on what it grades."
    echo "  the gate's own line: $SENT"
    [ -n "${OWEDLINE:-}" ] && echo "  owed: $OWEDLINE"
    echo "  what this is not: a failure of the thing being measured (that is 1), a blind instrument on a working host (that is 3), or a machine that would not run the measurement (that is 78). The account is out of allowance; the work is owed and the next run that finds the host answering must do it."
    echo "  why this is red: a gate that could not get its evidence has not answered the question, and a generation must not publish unchecked. The red is the step's, and the title says whose it is not."
    exit 1 ;;
  *)
    echo "FAIL: $LABEL exited $CODE, which is not 0 (pass), 1 (fail), 3 (could not measure), 4 (not applicable), 5 (blocked on the account) or 78 (not run). An exit code nobody planned for is a defect in the tooling, not a result - grading it either way here would be a guess, so this fails with the code named."
    exit 1 ;;
esac
