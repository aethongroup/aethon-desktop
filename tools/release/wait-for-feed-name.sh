#!/usr/bin/env bash
# Wait, bounded, for the live feed to name a release tag.
#
# A release run no longer generates the page it is about to check - it marks and returns, and the writer
# generates later. So the release waits for the LIVE feed to name its tag, and a bound that passes is exit 3,
# could-not-measure: nothing about the release failed, the writer simply has not run since it.
#
#   0  the live feed names the tag.
#   3  the bound passed, or the feed could not be read, and nothing was measured. The tag is named, and so is
#      what the writer was doing when the wait gave up: a generation nobody has written yet and a generation
#      whose writer ran and failed are two different fixes, and a sentence that says only "the writer has not
#      published a generation since this release" sends a reader to wait for a writer that has already been
#      and gone. Measured 2026-12-31: downloads-page run 52931897528 computed a generation naming
#      datum-tv-android-v1.0.10 at 08:33:06, deployed, and went red on its own readback; the release check
#      waited its full 1200s and then blamed a writer that had run.
#   1  an argument was not named, so nothing was waited for.
#
# --self-test drives the loop against stub reads, including the case that matters most: a feed that cannot be
# read must never be mistaken for a feed that names the tag.
set -uo pipefail
TAG=""; SITE=""; BOUND=1200; POLL=30; SELF=0; REPO=""; WRITER=""; HARD=3600
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG=${2:-}; shift 2 ;;
    --site) SITE=${2:-}; shift 2 ;;
    --bound) BOUND=${2:-}; shift 2 ;;
    --poll) POLL=${2:-}; shift 2 ;;
    --repo) REPO=${2:-}; shift 2 ;;
    --writer-workflow) WRITER=${2:-}; shift 2 ;;
    --hard-bound) HARD=${2:-}; shift 2 ;;
    --self-test) SELF=1; shift ;;
    *) echo "FAIL: wait-for-feed-name.sh does not know the argument '$1'" >&2; exit 1 ;;
  esac
done

# One read of the live document. In the self-test it is a file: read-N.json for the Nth read, falling back to
# last.json, so a case can say "not the first time, the second time" and prove the loop polls.
read_feed() {
  if [ -n "${FEED_STUB_DIR:-}" ]; then
    local n f
    n=$(cat "$FEED_STUB_DIR/count" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$FEED_STUB_DIR/count"
    f="$FEED_STUB_DIR/read-$n.json"; [ -f "$f" ] || f="$FEED_STUB_DIR/last.json"
    cat "$f" 2>/dev/null
  else
    curl -A "datum-ci" -sS --max-time 20 "$SITE/versions.json?cb=$(date +%s%N)" 2>/dev/null
  fi
}

# WHAT THE WRITER WAS DOING WHEN THE WAIT GAVE UP. Three answers, and the middle one is the one this exists
# for: a generation nobody has written yet is patience, and a generation whose writer ran and went red is a
# different job entirely. Asked only when --repo and --writer-workflow are given; without them the answer is
# that this could not be asked, said out loud rather than left to look like "no generation".
WAIT_GH=${WAIT_GH:-gh}
writer_state() {
  if [ -z "$REPO" ] || [ -z "$WRITER" ]; then
    printf 'the writer was not asked: this call named no --repo and --writer-workflow, so whether a writer run is in flight or red is unknown\n'
    return 0
  fi
  local js
  js=$("$WAIT_GH" run list --repo "$REPO" --workflow "$WRITER" --limit 1 \
        --json databaseId,status,conclusion,createdAt,url 2>/dev/null) || js=""
  case "$js" in
    ''|'[]') printf 'the writer was not read: no run of %s could be listed in %s, so whether one is in flight or red is unknown\n' "$WRITER" "$REPO"; return 0 ;;
  esac
  local id status concl url
  id=$(printf '%s' "$js" | jq -r '.[0].databaseId // empty' 2>/dev/null)
  status=$(printf '%s' "$js" | jq -r '.[0].status // empty' 2>/dev/null)
  concl=$(printf '%s' "$js" | jq -r '.[0].conclusion // empty' 2>/dev/null)
  url=$(printf '%s' "$js" | jq -r '.[0].url // empty' 2>/dev/null)
  if [ -z "$id" ]; then
    printf 'the writer was not read: the run list for %s in %s answered without a run id, so its state is unknown\n' "$WRITER" "$REPO"
    return 0
  fi
  if [ "$status" != "completed" ]; then
    printf 'IN-FLIGHT %s\nthe newest writer run is %s, still %s, so this release is waiting on work that is happening now (%s)\n' "$id" "$id" "$status" "$url"
    return 0
  fi
  local step
  step=$("$WAIT_GH" run view "$id" --repo "$REPO" --json jobs \
          --jq '[.jobs[].steps[] | select(.conclusion=="failure")][0].name // ""' 2>/dev/null) || step=""
  if [ "$concl" = "success" ]; then
    printf 'the newest writer run is %s and it succeeded, so a generation was written and the live document is serving something older (%s)\n' "$id" "$url"
  else
    printf 'the newest writer run is %s, %s%s, so the generation this release waits for was attempted and did not land (%s)\n' \
      "$id" "$concl" "${step:+ at step \"$step\"}" "$url"
  fi
  return 0
}

self_test() {
  local T bad=0 out rc
  T=$(mktemp -d); trap 'rm -rf "$T"' RETURN
  run() { FEED_STUB_DIR="$T" bash "$0" --tag "$1" --site https://feed.invalid --bound "$2" --poll 0 2>&1; }
  # 1. the feed names the tag
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"lucid-desktop-v9.9.9"}]}' > "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 0) && rc=0 || rc=$?
  if [ "$rc" = 0 ] && grep -q 'the live feed names lucid-desktop-v9.9.9' <<<"$out"; then
    echo "self-test ok: a feed that names the tag answers 0 and says so"
  else bad=$((bad+1)); echo "self-test FAIL: a feed naming the tag (exit $rc): $out"; fi
  # 2. it never names it: exit 3, and the tag is named in the line
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 0) && rc=0 || rc=$?
  if [ "$rc" = 3 ] && grep -q 'COULD-NOT-MEASURE' <<<"$out" && grep -q 'lucid-desktop-v9.9.9' <<<"$out"; then
    echo "self-test ok: a bound that passes is 3, could-not-measure, and names the tag it waited for"
  else bad=$((bad+1)); echo "self-test FAIL: a passed bound (exit $rc): $out"; fi
  # 3. it names it on the second read: the loop polls rather than reading once
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/read-1.json"
  printf '{"rows":[{"tag":"lucid-desktop-v9.9.9"}]}' > "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 5) && rc=0 || rc=$?
  if [ "$rc" = 0 ] && [ "$(cat "$T/count")" -ge 2 ]; then
    echo "self-test ok: a feed that names the tag on the second read answers 0, so the loop polls instead of reading once"
  else bad=$((bad+1)); echo "self-test FAIL: second-read naming (exit $rc, reads $(cat "$T/count")): $out"; fi
  # 4. THE ONE THAT MATTERS: an unreadable feed is not a feed that names the tag.
  echo 0 > "$T/count"; rm -f "$T"/read-*.json "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 0) && rc=0 || rc=$?
  if [ "$rc" = 3 ]; then
    echo "self-test ok: a feed that cannot be read answers 3, never 0 - an unreadable document is not a name"
  else bad=$((bad+1)); echo "self-test FAIL: unreadable feed answered $rc, and only 3 is honest: $out"; fi
  # 5. THE ONE THAT COST AN HOUR: a writer that ran and went red must not be reported as a writer that has
  #    not run. A stub gh answers with a completed, failed run and a failing step, and the give-up sentence
  #    has to name both.
  cat > "$T/gh-red" <<'GH'
#!/usr/bin/env bash
case "$1 $2" in
  "run list") echo '[{"databaseId":52931897528,"status":"completed","conclusion":"failure","url":"https://example.invalid/run/52931897528"}]' ;;
  "run view") echo 'the host serves the bytes this run built' ;;
esac
GH
  chmod +x "$T/gh-red"
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/last.json"
  out=$(FEED_STUB_DIR="$T" WAIT_GH="$T/gh-red" bash "$0" --tag datum-tv-android-v1.0.10 --site https://feed.invalid --bound 0 --poll 0 --repo o/n --writer-workflow downloads-page.yml 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 3 ] && grep -q '52931897528' <<<"$out" && grep -q 'the host serves the bytes this run built' <<<"$out" && grep -q 'was attempted and did not land' <<<"$out"; then
    echo "self-test ok: a red writer is named with its run id and its failing step, not reported as a writer that never ran"
  else bad=$((bad+1)); echo "self-test FAIL: a red writer (exit $rc): $out"; fi
  # 6. a writer still in flight is waited on, up to the ceiling, and then said plainly
  cat > "$T/gh-run" <<'GH'
#!/usr/bin/env bash
case "$1 $2" in
  "run list") echo '[{"databaseId":52900000001,"status":"in_progress","conclusion":"","url":"https://example.invalid/run/52900000001"}]' ;;
  "run view") echo '' ;;
esac
GH
  chmod +x "$T/gh-run"
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/last.json"
  out=$(FEED_STUB_DIR="$T" WAIT_GH="$T/gh-run" bash "$0" --tag datum-tv-android-v1.0.10 --site https://feed.invalid --bound 0 --poll 0 --hard-bound 0 --repo o/n --writer-workflow downloads-page.yml 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 3 ] && grep -q 'still in flight at the 0s ceiling' <<<"$out" && grep -q '52900000001' <<<"$out"; then
    echo "self-test ok: a writer still in flight is waited on to the ceiling and then named, rather than called a writer that never ran"
  else bad=$((bad+1)); echo "self-test FAIL: a writer in flight (exit $rc): $out"; fi
  # 7. and when it was never asked, it says so instead of implying nobody wrote anything
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/last.json"
  out=$(FEED_STUB_DIR="$T" bash "$0" --tag datum-tv-android-v1.0.10 --site https://feed.invalid --bound 0 --poll 0 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 3 ] && grep -q 'the writer was not asked' <<<"$out"; then
    echo "self-test ok: with no --repo and --writer-workflow it says the writer was not asked, rather than implying it never ran"
  else bad=$((bad+1)); echo "self-test FAIL: the writer unasked (exit $rc): $out"; fi
  rm -rf "$T"
  [ "$bad" = 0 ] && echo "PASS self-test" || echo "FAIL self-test: $bad case(s)"
  return "$bad"
}
if [ "$SELF" = "1" ]; then self_test; exit $?; fi

[ -n "$TAG" ] || { echo "FAIL: --tag is required; nothing was waited for" >&2; exit 1; }
[ -n "$SITE" ] || { echo "FAIL: --site is required; there is no default host, so nothing was read from production by accident" >&2; exit 1; }
deadline=$(( $(date +%s) + BOUND ))
hard_deadline=$(( $(date +%s) + HARD ))
while :; do
  if read_feed | grep -qF "$TAG"; then
    echo "the live feed names $TAG: the generation this release waits on has been written"
    exit 0
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    # THE WAIT IS OVER. BEFORE SAYING WHY, ASK THE WRITER, because the two causes have different fixes and the
    # sentence used to name only one of them.
    state=$(writer_state)
    case "$state" in
      IN-FLIGHT*)
        if [ "$(date +%s)" -lt "$hard_deadline" ]; then
          echo "the live feed does not name $TAG after ${BOUND}s, and $(printf '%s' "$state" | tail -1); waiting on it up to ${HARD}s" >&2
          deadline=$(( $(date +%s) + POLL ))
          sleep "$POLL"
          continue
        fi
        echo "COULD-NOT-MEASURE: the live feed does not name $TAG after ${BOUND}s and a writer run was still in flight at the ${HARD}s ceiling. $(printf '%s' "$state" | tail -1)" >&2
        exit 3
        ;;
    esac
    echo "COULD-NOT-MEASURE: the live feed does not name $TAG after ${BOUND}s. $state" >&2
    exit 3
  fi
  sleep "$POLL"
done
