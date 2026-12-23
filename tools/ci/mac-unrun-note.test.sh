#!/usr/bin/env bash
# THE MACOS REASON COMES FROM THE RUN, AND NEVER FROM SILENCE.
#
# Four products sat with "incomplete: mac" and no reason: cortex stopped dispatching its mac lane after
# 5.162.21, lucid's mac lane has failed since 12-07, alhayat-room has seven cuts with no dmg. mac_unrun_note is
# an input, and every caller left it empty, so the bodies said nothing. This drives the function the workflow
# uses, out of the workflow file itself, through the states a run can be in.
#
# REWRITTEN 2026-12-23, and this is why. The previous version drove the function with MAC_RESULT (skipped,
# failure, cancelled, ""), which is what the function read when the fixture was written. The function was then
# rewritten to ask the API for the run's own mac job row and derive the kind from the job's conclusion, runner
# name and step count - and MAC_RESULT stopped being an input to it. The fixture kept driving a dead argument
# and passed or failed for reasons that had nothing to do with the sentence a reader gets: it was proving a rule
# that had already been replaced, which is worse than no fixture at all, because a green one says the rule holds.
# So the fixture now serves the fake API the four job rows a run can actually have, and judges the sentences the
# shipped function prints. The states, and the sentence each must produce:
#
#   1 no mac job in the run at all      -> "was never asked for", and the last mac version
#   2 the mac job concluded failure     -> "did not produce a dmg", and the last mac version
#   3 cancelled with no runner, 0 steps -> "never acquired a hosted macOS runner" (refused, not failed)
#   4 cancelled with a runner and steps -> the failed branch, quoting the run's own annotation and its run id
#   5 a mac job with no conclusion      -> says the run does not say what happened, and the last mac version
#   6 (assertion) the old silence       -> "the reason is not recorded" appears in no state at all
#
# Exit 0 when every state produces a sentence naming its own cause, 1 when one does not, 3 when the fixture
# could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
WF="$ROOT/.github/workflows/desktop-release.yml"
[ -r "$WF" ] || { echo "COULD-NOT-RUN: $WF is not readable"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

python3 - "$WF" > "$TMP/fn.sh" <<'PY'
import sys
lines = open(sys.argv[1], encoding='utf-8').read().split('\n')
start = next(i for i, l in enumerate(lines) if l.strip() == 'mac_unrun_note() {')
out = [lines[start].strip()]
for l in lines[start+1:]:
    if l.strip() == '}':
        out.append('}'); break
    out.append(l[10:] if l.startswith(' ' * 10) else l.strip())
print('\n'.join(out))
PY
[ -s "$TMP/fn.sh" ] || { echo "COULD-NOT-RUN: the note function could not be read out of $WF"; exit 3; }

# The function asks two things of the API: the run's job list, and one job's annotations. The fixture answers
# both, and which job row it serves is what each case below is about.
mkdir -p "$TMP/bin"
cat > "$TMP/bin/curl" <<'CURL'
#!/usr/bin/env bash
# FIXTURE_JOB is the job row this case wants the function to see: a JSON object, or "none" for a run with no
# mac job at all. The annotation is served only for the job the function asks about by id.
case "$*" in
  *"/annotations"*) echo '[{"message":"The job was not acquired by Runner of type hosted even after multiple attempts"}]' ;;
  *"/jobs?per_page"*)
    if [ "${FIXTURE_JOB:-none}" = "none" ]; then echo '{"jobs":[]}'
    else printf '{"jobs":[%s]}\n' "$FIXTURE_JOB"; fi ;;
  *) echo '{"products":{"demo":{"platforms":{"mac":{"version":"2.2.86"}}}}}' ;;
esac
CURL
chmod +x "$TMP/bin/curl"
export PATH="$TMP/bin:$PATH" SLUG=demo FEED_BASE=http://fixture.invalid GH_TOKEN=fixture GITHUB_REPOSITORY=o/r GITHUB_RUN_ID=999

run() { # <job row or none> -> sets note
  MAC_UNRUN_NOTE=""
  out=$(FIXTURE_JOB="$1" bash -c '. "$1"; mac_unrun_note; printf "%s" "$MAC_UNRUN_NOTE"' _ "$TMP/fn.sh" 2>&1)
  note="$out"
}
says()    { case "$note" in *"$1"*) ok "$2";; *) bad "$2 - got: $note";; esac; }
does_not() { case "$note" in *"$1"*) bad "$2 - got: $note";; *) ok "$2";; esac; }

# 1. the run has no mac job: the leg was never asked for
run none
says "was never asked for" "a run with no mac job says the leg was never dispatched for this cut"
says "2.2.86" "and names the last version that carried a Mac download"

# 2. the mac job concluded failure
run '{"id":4242,"name":"mac","conclusion":"failure","runner_name":"macos-14","steps":[{"name":"build"}]}'
says "did not produce a dmg" "a mac job that ran and failed says the lane ran and produced no dmg"
says "2.2.86" "and names the last version that carried a Mac download"

# 3. cancelled before it was ever given a runner: a capacity accident, not a failure
run '{"id":4243,"name":"mac","conclusion":"cancelled","steps":[]}'
says "never acquired a hosted macOS runner" "a leg cancelled with no runner and no steps says the runner was never acquired"
does_not "did not produce a dmg" "and is not reported as a lane that ran and failed"
says "2.2.86" "and names the last version that carried a Mac download"

# 4. cancelled after a runner picked it up: the failed branch, with the run's own words
run '{"id":4244,"name":"mac","conclusion":"cancelled","runner_name":"macos-14","steps":[{"name":"build"}]}'
says "did not produce a dmg" "a leg cancelled after it had a runner is reported as a lane that produced no dmg"
says "not acquired by Runner of type hosted" "and carries the run's own annotation, quoted"
says "run 999" "and attributes it to the run it came from"

# 5. a mac job whose record names no conclusion: the branch that used to say nothing
run '{"id":4245,"name":"mac","steps":[]}'
says "does not say what happened" "a job record with no conclusion says the run does not say what happened"
says "2.2.86" "and names the last version that carried a Mac download"

# 6. the sentence this rule forbids, in no state at all
run '{"id":4245,"name":"mac","steps":[]}'
does_not "the reason is not recorded" "the old silence (\"the reason is not recorded\") is gone from every branch"

if [ "$fails" = "0" ]; then echo "fixture passed: 14 case(s), the workflow's own function"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
