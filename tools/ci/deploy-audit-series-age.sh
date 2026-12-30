#!/usr/bin/env bash
# Is the deployment audit's series still being written?
#
# The audit lives in aethongroup/orion-web (.github/workflows/deploy-audit.yml) and appends one line per run to [elsewhere: orion-web]
# tools/deploy-audit-series.txt on an hourly cron. On 2026-12-28 it stopped: the newest line was
# 2026-12-28T22:52:46+0200 and the fires due at about 21:54Z and 22:54Z never became runs at all. Nothing noticed,
# because the only guard against silence lives inside the workflow that went silent - it measures the gap it
# inherited at the start of a run, and when no run happens there is nothing to measure and nothing to red. So the
# series is read from HERE, a repository that takes a push every few minutes, and this is the thing outside it that
# can red.
#
# THE BOUND IS TWELVE HOURS, AND IT USED TO BE NINETY MINUTES. Ninety was chosen when the series was written only by a
# cron; on 2026-12-30 the writer also gained a push trigger, and the bound then started measuring how often somebody
# pushed rather than whether the pipeline was alive. Measured that evening: the series was 148 minutes old because
# nothing had pushed since 17:04, which is healthy, while the arm that exists to catch a dead trigger sat behind it and
# could not be reached. Two arms reding for one cause is how a reader learns to ignore both. Twelve hours now means
# "the series has stopped being written at all", and the hourly expectation belongs to the scheduled arm, which
# measures the trigger rather than the traffic.
#
# NOT LOWER THAN TWELVE HOURS. A tighter bound fires while a legitimate deploy is mid-flight, which is the failure
# this file exists to fix.
#
# A LINE IT CANNOT READ IS COULD-NOT-RUN. An unreadable series is not a current series, and it is not a stale one
# either: a file that is absent, an API that refuses, or a line carrying no parseable timestamp are all exit 3, and
# each says which of those it was.
#
# THE THIRD TIME THIS SHAPE APPEARED, WRITTEN HERE SO IT IS NOT REBUILT. A watcher that exists to break a
# silence must not be driven by the same silence. On 2026-12-29 that shape showed up three times in one night:
# feed-due's */5 cron stopped firing and the mark job's nudge was what kept the feed moving; this audit's own
# hourly cron stopped firing, so its inherited-gap guard had nothing to measure; and this watcher - built to
# notice the second one - is itself a cron, so its fires were absent for exactly the same reason (its whole
# recent history was one run, 2026-12-28T23:05:22Z, while the series advanced only when a person dispatched by
# hand and when one schedule run happened to land). The cure is not a better cron: it is to host the check in
# something that fires for another reason. This script therefore runs from two hosts - its own workflow and a
# job inside aethon-desktop's hourly Hygiene full run - and the two are allowed to disagree, because their
# disagreement is a fact about the scheduler.
#
# AND THE SCHEDULER'S OWN HEARTBEAT, because the series as a whole cannot see a dead trigger. The writer also runs on a
# push to orion-web's main, so a series kept fresh by pushes says nothing about whether the hourly trigger is firing.
# Measured 2026-12-30: the newest line was 17:04 and came from a push, while the newest line from a scheduled trigger
# was 11:21 - eight hours of missing fires that the ninety-minute bound above cannot see, because the series itself was
# fresh. So the newest line whose trigger is a scheduled one is measured separately against its own bound (150 minutes:
# two missed hourly fires). A dispatch cannot write a scheduled line, so this state clears only when the trigger fires
# again - which is why the message names the trigger rather than the series.
#
# usage: deploy-audit-series-age.sh [--repo owner/name] [--path path] [--bound-minutes N] [--cron-bound-minutes N]
#                                   [--now ISO] [--series-file F] [--commit LABEL]
# exit:  0 the newest line is inside the bound, 1 it is older than the bound, 3 nothing could be measured
set -uo pipefail

REPO=aethongroup/orion-web
PATH_IN_REPO=tools/deploy-audit-series.txt
BOUND=720
CRON_BOUND=150
NOW=""
SERIES_FILE=""
COMMIT_LABEL=""
DISPATCH=yes

while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:-}"; shift 2 ;;
    --path) PATH_IN_REPO="${2:-}"; shift 2 ;;
    --bound-minutes) BOUND="${2:-}"; shift 2 ;;
    --cron-bound-minutes) CRON_BOUND="${2:-}"; shift 2 ;;
    --now) NOW="${2:-}"; shift 2 ;;
    --series-file) SERIES_FILE="${2:-}"; shift 2 ;;
    --commit) COMMIT_LABEL="${2:-}"; shift 2 ;;
    --no-dispatch) DISPATCH=no; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "usage: deploy-audit-series-age.sh [--repo owner/name] [--path path] [--bound-minutes N] [--cron-bound-minutes N] [--now ISO] [--series-file F] [--commit LABEL]" >&2; exit 2 ;;
  esac
done

# WHERE THE FILE WAS READ, so every fire prints the thing it measured rather than a verdict on an unknown object.
if [ -n "$SERIES_FILE" ]; then
  BODY=$(cat "$SERIES_FILE" 2>/dev/null); rc=$?
  if [ "$rc" != 0 ]; then
    echo "COULD-NOT-RUN: $SERIES_FILE could not be read, so the age of the series was not measured. An unreadable series is not a current one." >&2
    exit 3
  fi
  WHERE="$SERIES_FILE"
  [ -n "$COMMIT_LABEL" ] || COMMIT_LABEL="not a repository read"
else
  if [ -z "${GH_TOKEN:-}" ]; then
    echo "COULD-NOT-RUN: GH_TOKEN is not set, so the series cannot be read. An unreadable series is not a current one." >&2
    exit 3
  fi
  BODY=$(gh api "repos/$REPO/contents/$PATH_IN_REPO" -H "Accept: application/vnd.github.raw" 2>/dev/null); rc=$?
  if [ "$rc" != 0 ] || [ -z "${BODY:-}" ]; then
    echo "COULD-NOT-RUN: $REPO $PATH_IN_REPO could not be read through the API (exit $rc), so the age of the series was not measured. An unreadable series is not a current one." >&2
    exit 3
  fi
  WHERE="$REPO $PATH_IN_REPO"
  if [ -z "$COMMIT_LABEL" ]; then
    COMMIT_LABEL=$(gh api "repos/$REPO/commits?path=$PATH_IN_REPO&per_page=1" \
      --jq '.[0] | "\(.sha[0:10]) (\(.commit.committer.date))"' 2>/dev/null || true)
    [ -n "$COMMIT_LABEL" ] || COMMIT_LABEL="could not be read"
  fi
fi

# Ask orion-web to run its own audit. Shared by both arms: a series that stopped and a trigger that stopped are the
# same request, and the answer has to read the same either way.
ask_writer() {
  if [ -z "${GH_TOKEN:-}" ]; then
    echo "NOT DISPATCHED: GH_TOKEN is not set here, so nobody was woken and the series stays stopped until a person reads this."
    return 0
  fi
  # -f source=watcher-clock, so the run this watcher asks for writes a line the scheduled arm counts - and a label of its
  # own. NOT worker-cron: that label belongs to the audit-dispatch Worker, and the Worker's own gate looks for it. This
  # watcher fires on every push to this repository, so if it wrote that label it would manufacture the evidence for the
  # Worker's proof, and the proof would pass whether or not the Worker exists. Two clocks, two labels, one of them
  # evidence for something.
  if _out=$(gh workflow run deploy-audit.yml --repo "$REPO" --ref main -f source=watcher-clock 2>&1); then
    echo "DISPATCHED the audit: asked $REPO to run deploy-audit.yml at $(date -u +%Y-%m-%dT%H:%M:%SZ). This watcher woke the writer, and the run it asked for writes its own line."
  else
    echo "NOT DISPATCHED: asking $REPO to run deploy-audit.yml failed ($(printf '%s' "$_out" | tail -1)). Nobody was woken and the series stays stopped until a person reads this."
  fi
}

LAST=$(printf '%s\n' "$BODY" | awk 'NF { last=$0 } END { print last }')
if [ -z "${LAST:-}" ]; then
  echo "COULD-NOT-RUN: $WHERE holds no line, so the age of the series was not measured. An empty series is not a current one." >&2
  exit 3
fi
STAMP=$(printf '%s' "$LAST" | awk '{print $1}')
THEN=$(date -d "$STAMP" +%s 2>/dev/null) || THEN=""
if [ -z "${THEN:-}" ]; then
  echo "COULD-NOT-RUN: the newest line's first field ('$STAMP') is not a timestamp this reader can parse, so the age of the series was not measured." >&2
  exit 3
fi
[ -n "$NOW" ] || NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
NOW_S=$(date -d "$NOW" +%s 2>/dev/null) || NOW_S=""
if [ -z "${NOW_S:-}" ]; then
  echo "COULD-NOT-RUN: the reference time ('$NOW') could not be parsed, so the age of the series was not measured." >&2
  exit 3
fi
AGE_M=$(( ( NOW_S - THEN ) / 60 ))

# EVERY FIRE SAYS WHAT IT READ. A check that prints only its verdict leaves the next reader unable to tell a stale
# series from a wrong bound.
echo "series: $WHERE at commit $COMMIT_LABEL"
echo "newest line: $STAMP ($AGE_M minutes old against a ${BOUND}-minute bound, at $NOW)"
printf '  %s\n' "$(printf '%s' "$LAST" | cut -c1-200)"

if [ "$AGE_M" -gt "$BOUND" ]; then
  echo "STALE: the deployment audit's series has not moved for ${AGE_M} minutes, so the audit that writes it has stopped. Nothing inside that workflow can say so - it measures the gap it inherits, and a workflow that never runs inherits nothing."
  # A GAP IS A LINE, NOT AN ABSENCE. The reader of a series sees a hole; the hole is the finding, and it should say
  # so in the file it is a hole in. Measured 2026-12-29: the newest line was 05:43:24+0200 and the 06:0x, 07:0x and
  # 08:0x fires produced no run at all, so the first thing to mention it was this watcher, three hours later, in
  # another repository. The line written here carries the stale stamp rather than the current one on purpose: a
  # fresh timestamp would reset the age and hide the gap it is recording. It is written once per gap - a fire that
  # finds the gap already recorded says so and adds nothing, so a watcher running on every push does not fill the
  # series with copies of one hole.
  SILENT_LINE="$STAMP audit-deployments: SILENT - no audit line since this stamp (${AGE_M} minutes at $NOW); the hourly cron has not fired. Recorded where the gap became true, by aethon-desktop's watcher."
  RECORDED=""
  if printf '%s' "$LAST" | grep -q 'audit-deployments: SILENT'; then
    RECORDED="ALREADY RECORDED: the newest line is itself the SILENT line for this gap, so this fire added nothing."
  elif [ -n "$SERIES_FILE" ]; then
    if printf '%s\n' "$SILENT_LINE" >> "$SERIES_FILE"; then
      RECORDED="RECORDED the gap in $SERIES_FILE"
    else
      RECORDED="NOT RECORDED: $SERIES_FILE could not be appended to, so the gap stays an absence."
    fi
  elif [ -z "${GH_TOKEN:-}" ]; then
    RECORDED="NOT RECORDED: GH_TOKEN is not set here, so the gap could not be written into $REPO $PATH_IN_REPO."
  else
    _sha=$(gh api "repos/$REPO/contents/$PATH_IN_REPO" --jq '.sha' 2>/dev/null)
    if [ -z "${_sha:-}" ]; then
      RECORDED="NOT RECORDED: the blob sha of $REPO $PATH_IN_REPO could not be read, so the gap was not written."
    else
      # THE BODY GOES THROUGH FILES, NOT THROUGH ARGV. Measured 2026-12-29 on the first real fire of this arm: the
      # base64 of a 300KB series as one -f argument died with "Argument list too long", and the gap went unrecorded
      # while the dispatch beside it worked. jq reads the encoded body with --rawfile and gh reads the request with
      # --input, so nothing large is ever an argument.
      _tmp=$(mktemp -d)
      printf '%s\n%s\n' "$BODY" "$SILENT_LINE" | base64 | tr -d '\n' > "$_tmp/newline.b64"
      jq -n --arg message "audit-deployments: the series went quiet, recorded where it went quiet" \
            --rawfile content "$_tmp/newline.b64" --arg sha "$_sha" \
            '{message: $message, content: $content, sha: $sha}' > "$_tmp/request.json"
      if _out=$(gh api -X PUT "repos/$REPO/contents/$PATH_IN_REPO" --input "$_tmp/request.json" 2>&1); then
        rm -rf "$_tmp"
        RECORDED="RECORDED the gap in $REPO $PATH_IN_REPO"
      else
        rm -rf "$_tmp"
        RECORDED="NOT RECORDED: writing the gap into $REPO failed ($(printf '%s' "$_out" | tail -1))."
      fi
    fi
  fi
  echo "$RECORDED"
  # THE THING THAT NOTICES THE SILENCE IS THE THING THAT BREAKS IT. A watcher that only reds leaves the series stopped
  # until a person reads the alarm, and an alarm nobody reads is the state this repository spent tonight fixing. The
  # dispatch is audit-only: it writes one series line and publishes nothing. It lands in the writer's own concurrency
  # bucket, so an arrival cannot supersede it.
  ASKED=""
  if [ "$DISPATCH" = yes ]; then ASKED=$(ask_writer); [ -n "$ASKED" ] && echo "$ASKED"; fi
  echo "FAIL: the series is stale, and this red is about the scheduler that stopped writing it, not about the series itself. ${ASKED:-The dispatch was turned off for this run (--no-dispatch), so nobody was woken.} What to do: read aethongroup/orion-web's deploy-audit.yml - its schedule is '17 * * * *' - and check its Actions tab for the hours that produced no run at all."
  exit 1
fi
# THE SCHEDULER'S OWN HEARTBEAT. Everything above measures the series as a whole, and a push writes to it too, so a
# series kept fresh by pushes says nothing about whether the scheduled trigger is firing at all. Any clock that fires
# without a person counts here - the platform cron, the audit-dispatch Worker, and this watcher's own dispatch - because
# all three are clocks. They are not interchangeable as evidence: this watcher fires on every push, so its lines say
# nothing about the Worker, which is why it writes watcher-clock and never worker-cron.
SCHEDULED=$(printf '%s\n' "$BODY" | grep -E ' trigger=(schedule|worker-cron|watcher-clock) ' | awk 'NF { last=$0 } END { print last }')
if [ -z "${SCHEDULED:-}" ]; then
  echo "COULD-NOT-RUN: $WHERE carries no line from a scheduled trigger, so the age of the scheduler was not measured. Push-triggered lines cannot stand in for it."
  exit 3
fi
SCHED_STAMP=$(printf '%s' "$SCHEDULED" | awk '{print $1}')
SCHED_THEN=$(date -d "$SCHED_STAMP" +%s 2>/dev/null) || SCHED_THEN=""
if [ -z "${SCHED_THEN:-}" ]; then
  echo "COULD-NOT-RUN: the newest scheduled line's first field ('$SCHED_STAMP') is not a timestamp this reader can parse, so the age of the scheduler was not measured."
  exit 3
fi
SCHED_AGE=$(( ( NOW_S - SCHED_THEN ) / 60 ))
echo "newest scheduled line: $SCHED_STAMP ($SCHED_AGE minutes old against a ${CRON_BOUND}-minute bound)"
printf '  %s\n' "$(printf '%s' "$SCHEDULED" | cut -c1-200)"
if [ "$SCHED_AGE" -gt "$CRON_BOUND" ]; then
  echo "SCHEDULED-STALE: the series is being written, but not by the schedule. The newest line from a scheduled trigger is ${SCHED_AGE} minutes old, so at least two hourly fires went missing; pushes are what kept the series looking alive."
  ASKED=""
  if [ "$DISPATCH" = yes ]; then ASKED=$(ask_writer); [ -n "$ASKED" ] && echo "$ASKED"; fi
  echo "FAIL: the scheduled trigger is dead while the series looks fresh. ${ASKED:-The dispatch was turned off for this run (--no-dispatch), so nobody was woken.} A dispatch writes a workflow_dispatch line and cannot write a scheduled one, so this clears only when the trigger itself fires again. What to do: read aethongroup/orion-web's deploy-audit.yml, whose schedule is '17 * * * *', and the Worker in its tools/audit-dispatch/ that is meant to replace the platform trigger."
  exit 1
fi
echo "FRESH: the series moved ${AGE_M} minutes ago, inside the ${BOUND}-minute bound, and the scheduled trigger fired ${SCHED_AGE} minutes ago, inside its ${CRON_BOUND}-minute bound"
exit 0
