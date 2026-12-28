#!/usr/bin/env bash
# Ask the download feed to rebuild, now that a release is public.
#
# The feed rebuilds on `release: published` and daily at 03:37 UTC. But GitHub does not create a
# workflow run for an event a workflow raised with the default GITHUB_TOKEN, so our own releases
# never fire that trigger - the feed kept serving the previous version while every status in
# between was green. On 2026-12-09 that cost three agents a night: a pin table, a generator and a
# worker were each blamed in turn, and the answer was that nothing had told the rebuild to run.
#
# So the publish path asks explicitly. It fails loudly: a release that flips public and then
# cannot ask for the rebuild must say so in the run rather than exit green and leave the feed a
# version behind. The daily cron stays as the backstop.
#
# WHAT IT RETURNS, and why there are four and not three:
#   0  the feed carries the release.
#   1  the feed answered something this publish cannot explain, or the dispatch was refused.
#   3  the feed could not be read, or an input was not named: nothing was measured.
#   4  the feed is readable and still names an older release. Behind, not wrong, and not blind.
# Run it through tools/release/feed-ask-step.sh, which turns 4 into a green "published, feed pending"
# and keeps 3 red. Called directly under `set -e`, 4 fails the step exactly as 3 would have.
#
# Inputs, all required when a caller names what it published (refused with COULD-NOT-RUN, exit 3,
# before anything is dispatched):
#   FEED_TAG                                ask the document whether it carries this tag
#   FEED_BASE                               the document host, e.g. https://datum-dl.pages.dev
#   FEED_PRODUCT FEED_OS FEED_VERSION       ask the router whether the route answers this version
#   FEED_ROUTE_BASE                         the host the router answers on, e.g.
#                                           https://aethon-dl.aethongroup.workers.dev
set -euo pipefail
# tools/ci/lint-tool-absence.py: read without an assertion, so assert it here.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }

# Which feed to ask is never guessed, and the two hosts are not the same object: the document host
# (datum-dl.pages.dev) serves a snapshot frozen at the last regeneration, while the route host
# (aethon-dl.aethongroup.workers.dev) resolves live against the releases. A default here is how a check
# measures production without anyone choosing it, which is why gate-common/release-notes.sh refuses a
# missing FEED_BASE rather than falling back. Refused before the dispatch, so a caller that cannot say
# which feed it means does not leave a rebuild running behind its own red.
have_target=0
if [ -n "${FEED_TAG:-}" ] || { [ -n "${FEED_PRODUCT:-}" ] && [ -n "${FEED_OS:-}" ] && [ -n "${FEED_VERSION:-}" ]; }; then
  have_target=1
  if [ -z "${FEED_BASE:-}" ]; then
    echo "COULD-NOT-RUN: FEED_BASE is not set, so which feed to ask about this release was not named. Nothing was dispatched and nothing was measured."
    echo "      Pass the document host, for example FEED_BASE=https://datum-dl.pages.dev."
    exit 3
  fi
fi
if [ -n "${FEED_PRODUCT:-}" ] && [ -n "${FEED_OS:-}" ] && [ -n "${FEED_VERSION:-}" ] && [ -z "${FEED_ROUTE_BASE:-}" ]; then
  echo "COULD-NOT-RUN: FEED_ROUTE_BASE is not set, so which host's /version/$FEED_PRODUCT/$FEED_OS to ask was not named. Nothing was dispatched and nothing was measured."
  echo "      Pass the host the router answers on, for example FEED_ROUTE_BASE=https://aethon-dl.aethongroup.workers.dev."
  exit 3
fi

# The dedupe decision, as a function so --self-test drives it with no network and no dispatch. It prints
# the run id this publish relies on, or nothing when it must dispatch its own.
# Did the run start after the release was published? Both unreadable is not "after": an unprovable run is not
# a reliable one, so this answers no and the caller dispatches instead of waiting on a document that may
# already have been written.
started_after_publish() { # <running_created_at> <published_at>
  local started="${1:-}" published="${2:-}"
  [ -n "$started" ] && [ -n "$published" ] && [ ! "$started" \< "$published" ]
}

# The start time is read out of the running entry itself ("<id> <status> <createdAt>") rather than passed
# beside it, so a fixture and the real caller cannot disagree about which time is being compared.
running_started_at() { # <running entry>
  [ -n "${1:-}" ] || { printf ''; return 0; }
  printf '%s' "$1" | awk '{print $3}'
}

rely_decision() { # <inflight> <running> <have> <published_at> <tag_named 0|1>
  local inflight="$1" running="$2" have="$3" published="${4:-}" tag="${5:-0}" started=""
  if [ -n "$inflight" ]; then printf '%s' "${inflight%% *}"; return 0; fi
  started=$(running_started_at "$running")
  if [ -n "$running" ] && [ "$have" = 1 ] && [ "$tag" = 1 ] && started_after_publish "$started" "$published"; then
    printf '%s' "${running%% *}"; return 0
  fi
  return 0
}

# The debounce, as a function for the same reason: the self-test drives every ending with no network and
# no sleeping. Prints "rely <id> <status>", "wait", or "dispatch".
#
# Why "wait" exists at all. rely_decision refuses to rely on a run that is already in progress when the
# caller named nothing, and it is right to: that run may have read the releases before this push existed,
# and a caller with no feed gate has only the run's own green as its proof. The old answer was to dispatch
# anyway, and with cancel-in-progress false a new arrival does not kill the running run - it takes the
# single PENDING slot, and the next arrival cancels it. That is the 2026-12-19 thrash: ORION's android
# release published 0.5.8, the feed kept answering 0.5.2, and four arrivals in ten minutes left three
# cancelled and none finished. So a caller that cannot rely on the running run waits for it to end and
# then asks: waiting adds no arrival, so nothing is cancelled, and the ask still happens. The wait is
# bounded - when it runs out this asks anyway, which costs one pending arrival and still cancels nothing
# that is running.
debounce_decision() { # <inflight> <running> <have> <expired 0|1> <published_at> <tag_named 0|1>
  local inflight="$1" running="$2" have="$3" expired="$4" published="${5:-}" tag="${6:-0}" r started=""
  r=$(rely_decision "$inflight" "$running" "$have" "$published" "$tag")
  if [ -n "$r" ]; then printf 'rely %s' "$r"; return 0; fi
  # A run that started before the release was published cannot carry it, and one whose start cannot be
  # compared with the publish time cannot be shown to. Waiting for either is a wait that cannot help, so this
  # dispatches now: with no pending arrival in the group, an arrival cancels nothing that is running.
  started=$(running_started_at "$running")
  if [ -n "$running" ] && [ "$have" = 1 ] && [ "$tag" = 1 ] && ! started_after_publish "$started" "$published"; then
    printf 'dispatch'; return 0
  fi
  if [ -n "$running" ] && [ "$expired" = 0 ]; then printf 'wait'; return 0; fi
  printf 'dispatch'
}

# What the feed does name for this release's family, so the red says what it saw instead of only what it
# wanted. "the feed still names ident-android-v2.2.51 after 900s" is a measurement; "does not carry the tag"
# leaves the reader to go and look. The family is the tag minus its -v... suffix, which is how the feed names
# a product's releases (ident-android-v2.2.53, ident-mac-v2.2.52, ...).
family_seen() { # <document json> <wanted tag> -> the newest few tags in the same family, comma separated
  local doc="$1" tag="$2" fam
  fam="${tag%-v*}-"
  [ "$fam" = "$tag" ] && { printf ''; return 0; }
  printf '%s' "$doc" | jq -r --arg f "$fam" '[.. | strings | select(startswith($f))] | unique | .[0:6] | join(", ")' 2>/dev/null || printf ''
}

self_test() {
  local n=0 fail=0
  ok() { if [ "$1" = "0" ]; then echo "  ok $2"; n=$((n+1)); else echo "FAIL: $2 (got '$3')"; fail=1; fi; }
  local got
  got=$(rely_decision "901 queued" "" 0)
  [ "$got" = "901" ] && ok 0 "a queued regeneration is relied on even when the caller named nothing" "$got" || ok 1 "a queued regeneration is relied on even when the caller named nothing" "$got"
  local fam
  fam=$(family_seen '{"products":{"ident":{"platforms":{"android":{"tag":"ident-android-v2.2.51"}}}}}' 'ident-android-v2.2.53')
  [ "$fam" = "ident-android-v2.2.51" ] && ok 0 "the red names the tag the feed does carry" "$fam" || ok 1 "the red names the tag the feed does carry" "$fam"
  fam=$(family_seen 'not json at all' 'ident-android-v2.2.53')
  [ -z "$fam" ] && ok 0 "an unreadable document names nothing rather than a guess" "$fam" || ok 1 "an unreadable document names nothing rather than a guess" "$fam"
  got=$(rely_decision "902 queued" "" 1)
  [ "$got" = "902" ] && ok 0 "a queued regeneration is relied on when the caller named what it published" "$got" || ok 1 "a queued regeneration is relied on when the caller named what it published" "$got"
  # THE CASE THAT PRINTED FALSE ARITHMETIC ON 2026-12-25: a pending run AND a running run whose start is
  # before the publish. The pending run is relied on (it reads the list when it starts) and the running one is
  # not - so the id returned is the pending one, and the message says exactly that rather than claiming the
  # running run started after a publish it started before.
  got=$(rely_decision "906 queued" "50743026027 in_progress 2026-12-21T06:27:16Z" 1 "2026-12-21T06:37:50Z" 1)
  [ "$got" = "906" ] && ok 0 "a pending arrival is relied on even when a running one started before the publish, and the running one is not" "$got" || ok 1 "a pending arrival is relied on even when a running one started before the publish, and the running one is not" "$got"
  got=$(rely_decision "" "903 in_progress 2026-12-21T06:40:00Z" 1 "2026-12-21T06:37:50Z" 1)
  [ "$got" = "903" ] && ok 0 "a running regeneration that STARTED AFTER the release was published is relied on" "$got" || ok 1 "a running regeneration that STARTED AFTER the release was published is relied on" "$got"
  # The 1.10.103 case, with the numbers read off that run: rebuild 50743026027 created 06:27:16Z, the release
  # published 06:37:50Z. This is the planted fault - the run is in progress, the caller named its release, and
  # relying on it is the guaranteed red this rule exists to stop.
  got=$(rely_decision "" "50743026027 in_progress 2026-12-21T06:27:16Z" 1 "2026-12-21T06:37:50Z" 1)
  [ -z "$got" ] && ok 0 "a running regeneration that started BEFORE the release was published is NOT relied on" "$got" || ok 1 "a running regeneration that started BEFORE the release was published is NOT relied on" "$got"
  got=$(debounce_decision "" "50743026027 in_progress 2026-12-21T06:27:16Z" 1 0 "2026-12-21T06:37:50Z" 1)
  [ "$got" = "dispatch" ] && ok 0 "and the decision dispatches at once instead of waiting out a document already written" "$got" || ok 1 "and the decision dispatches at once instead of waiting out a document already written" "$got"
  got=$(debounce_decision "" "905 in_progress 2026-12-21T06:40:00Z" 1 0 "" 1)
  [ "$got" = "dispatch" ] && ok 0 "a publish time that could not be read is not a proof the run carries this release: dispatch" "$got" || ok 1 "a publish time that could not be read is not a proof the run carries this release: dispatch" "$got"
  got=$(debounce_decision "" "905 in_progress 2026-12-21T06:37:50Z" 1 0 "2026-12-21T06:37:50Z" 1)
  [ "$got" = "rely 905" ] && ok 0 "a run that started at the publish time itself is relied on - the boundary is inclusive" "$got" || ok 1 "a run that started at the publish time itself is relied on - the boundary is inclusive" "$got"
  got=$(rely_decision "" "904 in_progress" 0)
  [ -z "$got" ] && ok 0 "a running regeneration is NOT relied on by a caller with no feed gate - it may have read the releases before this release" "$got" || ok 1 "a running regeneration is NOT relied on by a caller with no feed gate - it may have read the releases before this release" "$got"
  got=$(rely_decision "" "" 1)
  [ -z "$got" ] && ok 0 "an empty group dispatches" "$got" || ok 1 "an empty group dispatches" "$got"
  got=$(debounce_decision "" "905 in_progress" 0 0)
  [ "$got" = "wait" ] && ok 0 "a caller with no feed gate waits for the run in progress instead of adding an arrival" "$got" || ok 1 "a caller with no feed gate waits for the run in progress instead of adding an arrival" "$got"
  got=$(debounce_decision "" "905 in_progress" 0 1)
  [ "$got" = "dispatch" ] && ok 0 "the wait is bounded: when it runs out the ask still happens" "$got" || ok 1 "the wait is bounded: when it runs out the ask still happens" "$got"
  got=$(debounce_decision "" "905 in_progress 2026-12-21T06:40:00Z" 1 0 "2026-12-21T06:37:50Z" 1)
  [ "$got" = "rely 905" ] && ok 0 "a caller that named its release relies on a running run that started after the publish" "$got" || ok 1 "a caller that named its release relies on a running run that started after the publish" "$got"
  got=$(debounce_decision "906 queued" "905 in_progress" 0 0)
  [ "$got" = "rely 906" ] && ok 0 "a pending arrival is relied on ahead of the running one, so it is not cancelled" "$got" || ok 1 "a pending arrival is relied on ahead of the running one, so it is not cancelled" "$got"
  got=$(debounce_decision "" "" 0 0)
  [ "$got" = "dispatch" ] && ok 0 "nothing running and nothing pending: a caller with no gate dispatches" "$got" || ok 1 "nothing running and nothing pending: a caller with no gate dispatches" "$got"
  echo ""
  if [ "$fail" != 0 ]; then echo "FAIL: ask-feed-rebuild self-test"; exit 1; fi
  echo "ask-feed-rebuild self-test: $n checks passed, and every dedupe ending is reachable from a fixture"
  exit 0
}

if [ "${1:-}" = "--self-test" ]; then self_test; fi

: "${GH_TOKEN:?ask-feed-rebuild.sh needs GH_TOKEN}"
: "${GITHUB_REPOSITORY:?ask-feed-rebuild.sh needs GITHUB_REPOSITORY}"

# KILL SWITCH, 2026-12-28. REVERT IS ONE LINE: set FEED_REBUILD_SUSPENDED to 0 below, or delete this block.
# Why: fifteen workflows ask for a rebuild and every ask is an ARRIVAL in one concurrency group, and a third
# arrival cancels the pending run. A generation needs about four quiet minutes and has not had them since
# 00:15Z - the last one that completed ran 00:11:35Z to 00:15:54Z, and every page job after it was cancelled
# (25m16s, 24m36s, 2m46s, 16m27s), each ending when the next ask arrived. A ceiling cannot help a job that
# never reaches it. So the asks stop here, and the scheduled generation is the only writer until the
# one-writer mark lands and makes an arrival cost nothing. This exits BEFORE the group read: a suspended ask
# makes no network call and adds no arrival.
FEED_REBUILD_SUSPENDED=${FEED_REBUILD_SUSPENDED:-1}
if [ "$FEED_REBUILD_SUSPENDED" = "1" ]; then
  echo "SUSPENDED: nothing was dispatched and nothing was measured - download feed rebuilds are suspended while the one-writer change lands, because every ask is an arrival in one concurrency group and a third arrival cancels the pending run (measured 2026-12-28: the last generation to complete ran 00:11:35Z-00:15:54Z, every page job since was cancelled at 25m16s, 24m36s, 2m46s and 16m27s). The scheduled generation is the only writer until then, so this release's feed may lag: the feed is not behind because this publish failed."
  exit 0
fi
# One in-progress and one pending per concurrency group, and a third arrival cancels the PENDING one -
# cancel-in-progress: false governs the running job, not the queue. So a publish that adds an arrival while
# a regeneration is already waiting is cancelling the run it means to wait for. Measured 2026-12-12: six of
# nine downloads-page runs in an hour ended cancelled and the feed stayed a version behind with every
# publisher green. Read the group first.
#
# What may be relied on depends on whether the run has started, and on when:
#   queued/waiting  it reads the releases when it starts, so it carries this release - rely on it.
#   in_progress     it may have read the releases before this release existed, so it is relied on only if it
#                   STARTED after the release was published. A caller that named nothing has only the run's
#                   own green as its gate, so it still dispatches - and with no pending run in the group,
#                   that arrival cancels nothing.
#
# Why the timestamp and not "it fails honestly". Until 2026-12-21 this file relied on any in-progress run
# when the caller named what it published, and said the feed read below would catch it if that run could not
# carry the release. It does catch it - and the catch is a red that was certain the moment it was chosen.
# Measured on LUCID 1.10.103: the control gate published at 06:37:50Z, found rebuild 50743026027 in progress
# (created 06:27:16Z), relied on it, and waited its full 900 s for a document that run had generated at
# 06:28:25Z - nine minutes before the release existed. The gate went red at 06:53:00Z with the app published
# and correct. An honest red that cannot be avoided is a red people learn to ignore, so the comparison is
# made before the wait instead of after it. Both times are GitHub's own ISO-8601 UTC ("2026-12-21T06:27:16Z"),
# the same shape and length, so ordering them as strings orders them as times.
read_group() {
  inflight=$(gh run list --repo "$GITHUB_REPOSITORY" --workflow downloads-page.yml --limit 10 \
    --json databaseId,status --jq '[.[] | select(.status=="queued" or .status=="waiting" or .status=="pending" or .status=="requested")] | sort_by(.databaseId) | last | select(. != null) | "\(.databaseId) \(.status)"' 2>/dev/null || true)
  running=$(gh run list --repo "$GITHUB_REPOSITORY" --workflow downloads-page.yml --limit 10 \
    --json databaseId,status,createdAt --jq '[.[] | select(.status=="in_progress")] | sort_by(.databaseId) | last | select(. != null) | "\(.databaseId) \(.status) \(.createdAt)"' 2>/dev/null || true)
}
# The group is read, the decision is taken, and - when this caller may not rely on the run in flight - the
# script waits rather than arriving on top of it. The group is re-read after every wait, so an arrival that
# was queued while we waited is the one this caller relies on.
# When the release became public, read once from the release itself. This is what a running rebuild has to
# have started after to be able to carry it. Empty when the caller named no tag, or when the release could
# not be read - and an unreadable time is not a proof, so a running run is then not relied on either.
tag_named=0
published_at=""
if [ -n "${FEED_TAG:-}" ]; then
  tag_named=1
  published_at=$(gh release view "$FEED_TAG" --repo "$GITHUB_REPOSITORY" --json publishedAt --jq '.publishedAt // ""' 2>/dev/null || true)
  echo "release $FEED_TAG was published at ${published_at:-<unreadable>}: a rebuild that started before that cannot carry it"
fi
expired=0
deadline=$(( $(date +%s) + ${FEED_DEBOUNCE_WAIT_SECONDS:-600} ))
while :; do
  read_group
  running_started=$(running_started_at "$running")
  action=$(debounce_decision "$inflight" "$running" "$have_target" "$expired" "$published_at" "$tag_named")
  case "$action" in
    "rely "*) rely_on="${action#rely }"; break ;;
    dispatch) rely_on=""; break ;;
    wait)
      if [ "$(date +%s)" -ge "$deadline" ]; then expired=1; continue; fi
      echo "a download feed rebuild is already running (run ${running%% *}): this caller adds no arrival while it runs,"
      echo "  because a third arrival in the same group cancels the pending one. Waiting for it to end, then asking."
      sleep 15 ;;
    *) echo "COULD-NOT-RUN: the debounce decision was '${action}', which is not one of rely/wait/dispatch. Nothing was dispatched."
       exit 3 ;;
  esac
done
if [ -n "$rely_on" ]; then
  run_id="$rely_on"
  run_url="https://github.com/$GITHUB_REPOSITORY/actions/runs/$run_id"
  echo "a download feed rebuild is already ${inflight:+$inflight}${inflight:-${running%% *}}: this publish adds no arrival and relies on run $run_id, because a third run in the same group would cancel the pending one"
  # SAY THE REASON THAT IS TRUE, NOT THE ONE THAT SOUNDS LIKE ONE. On 2026-12-25 this printed "it started at
  # 2026-12-25T10:06:58Z, which is after lucid-android-v1.10.161 was published at 2026-12-25T10:17:48Z" - 10:06
  # is not after 10:17. The reliance was real and came from a different rule (a PENDING run reads the release
  # list when it runs, not when it was created), so the conclusion was right and the sentence was false, and it
  # was false in the reassuring direction: it told a reader a run can carry a release it cannot. So the reason
  # is printed as the reason, and any comparison printed is one that was actually made and actually held.
  if [ -n "$inflight" ] && [ -z "$running" ]; then
    echo "  it is pending, so it reads the releases when it starts, not when it was created, and can carry ${FEED_TAG:-this release}."
  elif [ -n "$inflight" ] && [ -n "$running" ]; then
    echo "  it is pending, and this relies on the pending run because a pending run reads the releases when it starts, not when it was created."
    if [ -n "$published_at" ] && [ -n "$running_started" ] && started_after_publish "$running_started" "$published_at"; then
      echo "  a generation is also running: it started at $running_started, after ${FEED_TAG:-the release} was published at $published_at, so it can carry it too."
    elif [ -n "$published_at" ] && [ -n "$running_started" ]; then
      echo "  the generation that is running started at $running_started, BEFORE ${FEED_TAG:-the release} was published at $published_at, so it cannot carry it and nothing here relies on it."
    else
      echo "  a generation is also running and its start could not be compared with the publish time, so nothing here relies on it."
    fi
  elif [ -n "$running" ]; then
    echo "  it started at ${running_started:-<unreadable>}, after ${FEED_TAG:-the release} was published at ${published_at:-<unreadable>}, so it can carry it."
  fi
  out=""
else
  # A finish attaches assets to a release that is already published, and a generation that stops reading at
  # the previous stamp would never see them. The caller that attached them says so, so the escape hatch is
  # not a thing anyone has to remember: --full-release-list makes this generation read the whole list.
  if [ "${FULL_RELEASE_LIST:-0}" = "1" ]; then
    dispatch_args=(-f full_release_list=true)
    echo "asking for a full release list: this run attached assets to a release that was already published"
  else
    dispatch_args=()
  fi
  if ! out=$(gh workflow run downloads-page.yml --repo "$GITHUB_REPOSITORY" "${dispatch_args[@]}" 2>&1); then
    echo "FAIL: the release is public but the download feed rebuild could not be dispatched."
    echo "      The feed stays a version behind until the 03:37 UTC cron or a manual dispatch."
    echo "      gh said: $out"
    exit 1
  fi
  echo "download feed rebuild dispatched${out:+: $out}"
fi

# Dispatching is not deploying. On 2026-12-11 1.12.19 published at 11:03:01Z, the rebuild was dispatched
# at 11:03:03, /version answered 1.12.19 at 11:03:10 - and verify-routes, which started at 11:03:26, read
# the PREVIOUS build's bytes off /latest, because the static rules that answer /latest are written by the
# rebuild's own deploy and it had not finished. A publish that checks a route while the thing that writes
# the route is still running is checking the last deploy, not this release.
#
# So the rebuild run this step dispatched has to finish, and finish green, before anything downstream reads
# a route. The durable fix is the other way round - have /version read the releases itself when the feed is
# older than the release it would serve - and that removes this ordering entirely. Until then, wait.
if [ -z "${run_url:-}" ]; then
  run_url=$(printf '%s' "$out" | grep -oE 'https://github\.com/[^[:space:]]+/actions/runs/[0-9]+' | tail -1 || true)
  if [ -z "$run_url" ]; then
    echo "FAIL: the rebuild was dispatched but gh did not say which run it is, so whether it finished cannot be known."
    echo "      A publish may not read a route while the deploy that writes it is unaccounted for."
    exit 1
  fi
  run_id=${run_url##*/}
fi
# A publish is done when its artifact is published and correct; the feed catching up is a different outcome
# with its own owner. On 2026-12-11 FORGE's APK published green in every step and the run still concluded red
# because this wait spent 1500 s on a rebuild that was queued behind a runner backlog and then failed the
# release for it - a red that has nothing to do with the release, and a red everyone learns to ignore is how
# a real one gets ignored. With FEED_REBUILD_WAIT=0 the request is made, the run it created is named, and
# this exits 0; the feed's own workflow and the route checks own the failure from there. The default stays
# 1 because the ordering below is real for the lanes that read a route in the same run.
if [ "${FEED_REBUILD_WAIT:-1}" = "0" ]; then
  echo "feed rebuild requested: $run_url"
  echo "FEED_REBUILD_WAIT=0: not waiting. This publish is done when its artifact is published; the feed's own run owns whether the feed caught up."
  exit 0
fi
# What this step actually wants is a feed that carries the release it just published, not a particular
# run to end - so the right question is the route's answer, and the run id is only how you got there.
# (Said by the APK lane, and it is the sentence this step was missing.) When the caller names the release,
# the run is not waited on at all: a run that was cancelled cannot be the thing being waited for, and the
# 1500-second wait on one is what turned ORION 0.5.4's publish red while the feed was catching up.
if [ "$have_target" = 1 ]; then
  echo "feed rebuild requested: $run_url"
  echo "not waiting on that run: this waits for the feed to carry the release, below. The run id is how it was dispatched, not what is being waited for."
fi
if [ "$have_target" = 0 ]; then
echo "waiting for the feed rebuild to finish: $run_url"
if timeout "${FEED_REBUILD_WAIT_SECONDS:-1500}" gh run watch "$run_id" --repo "$GITHUB_REPOSITORY" --exit-status --interval 15 >/dev/null 2>&1; then
  echo "the feed rebuild finished green: $run_url"
else
  # Which failure it is, said in the red. A rebuild that finished red and a rebuild that never finished are
  # different problems with different fixes, and a message that says "did not finish within N" about a run
  # that concluded in two minutes sends the reader to the wrong one. It happened on 1.12.20 at 11:20:59Z.
  # The jq expression is concatenation, not string interpolation. A quoted fallback cannot
  # live inside a double-quoted jq string - "\(.conclusion // \"none\")" is a jq syntax
  # error - and the doubled-backslash form that was here printed the expression itself, so $state
  # was always literal text and every failure took the "still running" branch. That is what happened
  # to run 48963041511, which had already finished red: the message sent its reader to a timeout.
  # The read keeps its stderr: a run that cannot be read is a third state, and "unknown/unknown" with no
  # reason reads like a status the API gave us rather than like a read that failed.
  if state=$(gh run view "$run_id" --repo "$GITHUB_REPOSITORY" --json status,conclusion --jq '(.status) + "/" + (.conclusion // "none")' 2>"${RUNNER_TEMP:-/tmp}/run-view.err"); then
    :
  else
    echo "  (the run could not be read: $(head -1 "${RUNNER_TEMP:-/tmp}/run-view.err" 2>/dev/null || echo 'no stderr'))"
    state="unknown/unknown"
  fi
  # A run cancelled while it was still queued never started, so nothing about the feed was measured by it.
  # That is a different fact from a run cancelled mid-flight, and on 2026-12-14 the two were read as the
  # same thing in two lanes: 49268179858 was cancelled three seconds after a newer arrival took the single
  # pending slot in its group, with zero jobs, and it read as a rebuild that failed. The job count is the
  # tell - run_started_at is set on a pending run too, so it cannot separate them.
  queued_only=no
  if [ "$state" = "completed/cancelled" ]; then
    jobs_seen=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run_id/jobs" --jq '.total_count' 2>/dev/null || echo unknown)
    case "$jobs_seen" in
      0) queued_only=yes
         echo "      That run was cancelled while it was still queued: $jobs_seen jobs, so it never started and"
         echo "      nothing about the feed was measured by it. A newer arrival took the single pending slot in"
         echo "      its concurrency group, which is the mechanism, not a failure of the rebuild." ;;
      *) : ;;
    esac
  fi
  # A job that exists with zero steps was never started: the account's payments failed, or the workflow was
  # refused before a runner was assigned. Its conclusion reads "failure", but nothing ran, so the red below has
  # to say that instead of blaming the rebuild. Measured 2026-12-22: every workflow in aethongroup/overdrive is
  # refused this way and its run list shows a plain failure. The job count is not the tell here (the jobs exist);
  # the step count is.
  never_started=no
  case "$state" in
    completed/*)
      steps_seen=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run_id/jobs" --jq '[.jobs[] | (.steps | length)] | add // 0' 2>/dev/null || echo unknown)
      case "$steps_seen" in
        0) never_started=yes ;;
        *) : ;;
      esac ;;
  esac
  case "$state" in
    completed/cancelled) [ "$queued_only" = yes ] || {
      echo "FAIL: the feed rebuild run $run_url was cancelled after it started, so the routes still answer the last deploy."
      echo "      Read that run: this is its failure, not a timeout waiting for it."; } ;;
    completed/failure|completed/timed_out|completed/*)
      if [ "$never_started" = yes ]; then
        echo "FAIL: the feed rebuild run $run_url finished $state with jobs that ran zero steps, so it never"
        echo "      started and nothing about the feed was measured by it. The routes still answer the last"
        echo "      deploy, which is the fact that matters; the run's colour is not a finding about the rebuild."
      else
        echo "FAIL: the feed rebuild run $run_url finished $state, so the routes still answer the last deploy."
        echo "      Read that run: this is its failure, not a timeout waiting for it."
      fi
      ;;
    *)
      echo "FAIL: the feed rebuild run $run_url was still $state after ${FEED_REBUILD_WAIT_SECONDS:-1500}s, so the routes"
      echo "      still answer the last deploy. This release is public and the feed does not carry it."
      ;;
  esac
  # A rebuild that was superseded is not a failure of this release. The workflow's own group cancels an
  # older generation the moment a newer one is dispatched, and the newer one carries everything this one
  # would have written - so holding one run id and calling its cancellation a release failure asks a
  # question that can never be answered. Measured 2026-12-12: ORION 0.5.4's publish went red on a rebuild
  # that had been cancelled 25 minutes earlier while the feed was catching up behind it.
  #
  # So when the caller names what it published, the verdict is the route's, below, and this step says
  # where to look rather than failing on the run's own state. When it names nothing, the run's state is
  # all there is and it still fails - loudly, and with the reason above.
  if [ -n "${FEED_PRODUCT:-}" ] && [ -n "${FEED_OS:-}" ] && [ -n "${FEED_VERSION:-}" ]; then
    newer=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/downloads-page.yml/runs?per_page=1" \
      --jq '.workflow_runs[0] | "\(.databaseId) \(.status)/\(.conclusion // "none")"' 2>/dev/null || true)
    echo "      This release names $FEED_PRODUCT/$FEED_OS $FEED_VERSION, so the route check below decides instead."
    echo "      Newest rebuild on the workflow right now: ${newer:-could not be read}. A superseded rebuild is not this release's failure;"
    echo "      a feed that answers this release is the outcome, and a feed that never does still fails below."
  else
    # Named, not silent. A caller that never told this step which product and version it published is
    # judging a rebuild run it does not own: the run can be cancelled by any other lane's dispatch, and
    # its state then says nothing about whether this release reached the feed. That is a gap in the
    # caller, so the red says so where it is read - a named gap gets fixed, a silent one gets
    # re-diagnosed every morning. tools/release/ask-feed-rebuild.sh documents the four inputs.
    echo "      This workflow does not tell the feed which product and version it is waiting for, so it is judging"
    echo "      a rebuild run it does not own: any other lane's dispatch can cancel that run, and its state says"
    echo "      nothing about whether this release reached the feed. Pass FEED_PRODUCT/FEED_OS/FEED_VERSION (or"
    echo "      FEED_TAG) so the release's own route decides instead."
    exit 1
  fi
fi

fi

# A caller that names only the tag asks the simplest question there is: does the feed document carry this
# release at all? It is the right question for a release that publishes several platforms at once, where
# naming one product/os would under-report the others.
if [ -n "${FEED_TAG:-}" ]; then
  started=$(date +%s)
  deadline=$(( started + ${FEED_WAIT_SECONDS:-900} ))
  last=""
  while :; do
    # no-fail: an unreachable feed is this loop's normal state; it retries to the deadline and then reports.
    last=$(curl -s -m 15 -H 'Cache-Control: no-cache' "$FEED_BASE/versions.json" || true)
    # `[ -n "$last" ]` IS LOAD-BEARING, and its absence was a false green. jq -e exits 0 when it is given
    # no input at all: it produced no output, so nothing failed. So on an unreachable feed - curl fails,
    # $last is empty - the test below passed and this loop printed "the feed carries <tag> after 0s" for a
    # tag it had never seen, which made the COULD-NOT-RUN branch underneath unreachable. Measured
    # 2026-12-16 against https://datum-dl.invalid: "the feed carries lucid-desktop-v9.9.9 after 0s", exit 0,
    # for a host that does not resolve. The body has to exist before its contents can be believed.
    if [ -n "$last" ] && printf '%s' "$last" | jq -e --arg t "$FEED_TAG" '[.. | strings] | index($t) != null' >/dev/null 2>&1; then
      waited=$(( $(date +%s) - started ))
      echo "the feed carries $FEED_TAG after ${waited}s"
      # The bound below should be chosen from this number, not from a guess: 1.10.54's gate gave up at
      # 900s and the feed answered a few minutes later, so the wait was measuring its own patience.
      { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "- feed carried $FEED_TAG after ${waited}s (bound ${FEED_WAIT_SECONDS:-900}s)" >> "$GITHUB_STEP_SUMMARY"; } 2>/dev/null || true
      exit 0
    fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      if [ -z "$last" ]; then
        echo "COULD-NOT-RUN: the feed could not be read for ${FEED_WAIT_SECONDS:-900}s, so whether it carries $FEED_TAG is unknown. Nothing was measured."
        exit 3
      fi
      # Lateness is not failure, and it is not blindness either: this loop watched a READABLE feed that
      # did not name the tag yet. Saying FAIL claims a fact nobody measured - the shape the exit-code rule
      # exists to stop - so it says what it saw and stops. 4, not 3: 3 is "the feed could not be read at
      # all" (the branch above), and collapsing the two made a correct publish red on 2026-12-16 while its
      # feed was minutes behind. 4 is the feed family's "behind, not wrong", the same code feed-readback.mjs
      # returns for a pointer that is late, and tools/release/feed-ask-step.sh turns it into a green
      # "published, feed pending". A caller that runs this file directly under `set -e` sees 4 as a failed
      # step, which is why that wrapper exists.
      # A feed cannot name a release before the rebuild that writes it has run. A rebuild that sat queued
      # for the whole window is a fact about the queue, not about the release: on 2026-12-21 LUCID
      # 1.10.109's android gate read "the feed still names an older one" after 900 s while the rebuild's
      # own page job had not got a runner for 20 minutes. Reporting that as the release's fault is how a
      # correct publish earns a red nobody can act on, and a red nobody can act on teaches people to
      # ignore the real one. So say which fact this is: 5, the rebuild never ran.
      rebuild_state=""
      if [ -n "${run_id:-}" ] && [ -n "${GITHUB_REPOSITORY:-}" ] && command -v gh >/dev/null 2>&1; then
        rebuild_state=$(gh run view "$run_id" --repo "$GITHUB_REPOSITORY" --json status --jq '.status' 2>/dev/null || true)
      fi
      case "$rebuild_state" in
        queued|requested|waiting|pending)
          echo "QUEUED: the rebuild that writes this feed never got a runner in ${FEED_WAIT_SECONDS:-900}s (run ${run_url:-$run_id} is '$rebuild_state'), so the feed was never asked to carry $FEED_TAG."
          echo "      That is a fact about the queue, not about this release: the release is public and its bytes are unchanged."
          echo "      What the feed does name in that family: $(seen=$(family_seen "$last" "$FEED_TAG"); echo "${seen:-nothing}")"
          exit 5 ;;
      esac
      echo "NOT-YET: the feed at $FEED_BASE was readable for ${FEED_WAIT_SECONDS:-900}s and did not carry $FEED_TAG."
      echo "      What it does name in that family: $(seen=$(family_seen "$last" "$FEED_TAG"); echo "${seen:-nothing}")"
      echo "      The release is public, so this is either lateness past the bound or a publisher that yielded."
      echo "      Neither is a failed publish, and neither is a passing one. Read the publisher's newest run, then re-ask the feed."
      # 4, not 3: see the note on the tag wait above. Behind is its own state and the wrapper knows it.
      exit 4
    fi
    sleep 20
  done
fi

# Dispatching is not the same as the feed agreeing. The rebuild publishes two layers - the JSON feed on
# Pages and the Worker's own redirect table - and derive-downloads withholds a row when the Worker still
# answers the previous tag, which is what the updater sweep read at 08:01:53Z on 2026-12-11 for FORGE
# 1.0.30: the release was public, the feed said 1.0.30, the Worker still named 1.0.29, and a phone on
# 1.0.29 was told nothing at all. The window is normal; leaving it standing is not. So when the caller
# names what it published, this waits for the route to answer it and fails the publish if it never does.
if [ -n "${FEED_PRODUCT:-}" ] && [ -n "${FEED_OS:-}" ] && [ -z "${FEED_VERSION:-}" ]; then
  # A caller that names a product and an os but no version would otherwise skip this check and read as
  # green, which is the shape this file exists to avoid: the check must not be skippable by omission.
  echo "FAIL: FEED_PRODUCT/FEED_OS were given without FEED_VERSION, so the route could not be checked against what was published."
  exit 1
fi
if [ -n "${FEED_PRODUCT:-}" ] && [ -n "${FEED_OS:-}" ] && [ -n "${FEED_VERSION:-}" ]; then
  # Fifteen minutes: the route has been converging in about six, and the sweep lane is removing the
  # window that caused the lag in the first place. A ceiling that a healthy route can reach is a false
  # red; one that a broken route can never reach is not a guard.
  started=$(date +%s)
  deadline=$(( started + ${FEED_WAIT_SECONDS:-900} ))
  last=""
  while :; do
    # no-fail: an unreachable feed is the loop's normal state; the wait retries to its deadline and then reports NOT MEASURED with what it last saw.
    last=$(curl -s -m 15 -H 'Cache-Control: no-cache' "$FEED_ROUTE_BASE/version/$FEED_PRODUCT/$FEED_OS" || true)
    got=$(printf '%s' "$last" | jq -r '.version // empty' 2>/dev/null)
    url=$(printf '%s' "$last" | jq -r '.url // empty' 2>/dev/null)
    sha=$(printf '%s' "$last" | jq -r '.sha256 // empty' 2>/dev/null)
    if [ "$got" = "$FEED_VERSION" ] && [ -n "$url" ] && [ -n "$sha" ]; then
      waited=$(( $(date +%s) - started ))
      echo "route confirms $FEED_PRODUCT/$FEED_OS $got with a url and sha256 $sha, after ${waited}s"
      # Measured, not guessed: this is the number the bound above should be chosen from.
      { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "- route confirmed $FEED_PRODUCT/$FEED_OS $got after ${waited}s (bound ${FEED_WAIT_SECONDS:-900}s)" >> "$GITHUB_STEP_SUMMARY"; } 2>/dev/null || true
      exit 0
    fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      # Which failure it is, said in the red itself: a route still naming the previous version is slow,
      # and a route naming anything else - or a version with no url or sha256 - is a broken pointer. The
      # reader of the red should not have to open the log to know which one they are looking at.
      if [ -n "$got" ] && [ -n "$url" ] && [ -n "$sha" ] \
         && [ "$(printf '%s\n%s\n' "$got" "$FEED_VERSION" | sort -V | tail -1)" = "$FEED_VERSION" ]; then
        # A pointer that is behind may still be catching up: the route has been converging in about six
        # minutes and this loop waited fifteen. FAIL here would claim the feed is broken when all that was
        # observed is that it had not answered yet, so it says what it saw and exits 3. A pointer naming
        # anything else stays a FAIL below - that one is a fact, not lateness.
        echo "NOT-YET: the route answers $FEED_PRODUCT/$FEED_OS $got and this publish released $FEED_VERSION,"
        echo "      with a url and a sha256, so the pointer is behind rather than wrong. Nothing on the previous version can see this one yet."
        # The route's own file and digest, so the pending line a caller prints can name the thing a person
        # would be handed rather than only the version it is not.
        echo "      what the route serves now: $got -> $(printf '%s' "$url" | head -c 200) sha256 $(printf '%s' "$sha" | head -c 64)"
        echo "      After ${FEED_WAIT_SECONDS:-900}s that is lateness past the bound, not a failed publish. Re-run downloads-page.yml, then check $FEED_ROUTE_BASE/version/$FEED_PRODUCT/$FEED_OS."
        # 4, not 3: a readable pointer naming an older version is behind, not blind, and not a failed publish.
        exit 4
      else
        echo "FAIL: WRONG-ANSWER - the route answers $FEED_PRODUCT/$FEED_OS $(printf '%s' "$got" | head -c 40), and this publish released $FEED_VERSION"
        echo "      with a url and a sha256 expected alongside it. That is a broken pointer, not a slow one: the version the route names is not the one released,"
        echo "      or it names a version without a file behind it. Last answer: $(printf '%s' "$last" | head -c 300)"
      fi
      exit 1
    fi
    sleep 20
  done
fi
