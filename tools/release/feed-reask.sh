#!/usr/bin/env bash
# Ask the download feed again, a bounded number of times, when the first answer is "behind".
#
#   bash tools/release/feed-reask.sh      (env exactly as ask-feed-rebuild.sh, plus the two ceilings)
#
# ask-feed-rebuild.sh answers 4 when the feed is readable and still names an older release. That is
# lateness, not a wrong publish, and feed-ask-step.sh is right to call it green. But green-and-late with
# nobody chasing it is how a pointer stays stale until the daily 03:37 rebuild: on 2026-12-16 the Al-Hayat
# 1.5.18 APK was public at 14:12 and the route still answered 1.5.17 at 16:24, because the one rebuild the
# publish relied on had sat thirteen minutes in the runner queue and nothing re-asked after it.
#
# So a 4 is re-asked, not accepted on the first reading, and the re-asking is bounded in both directions:
#   FEED_REASK_ATTEMPTS  how many asks in total, default 4
#   FEED_REASK_WAIT      seconds between them, default 300
# Four asks five minutes apart is twenty minutes, and then it stops. A publish that leaves a poller behind
# every time is how a queue becomes all watchers, so this ends whether or not the pointer moved.
#
# What it returns is ask-feed-rebuild.sh's own four answers, unchanged, so feed-ask-step.sh still decides
# what the step's conclusion is: 0 the route names what was published, 1 the feed answered something this
# publish cannot explain, 3 nothing was measured, 4 the ceiling was reached with the route still behind.
# The 4 that comes out of the ceiling carries the sentence below, which says the release is fine, the
# pointer is stale, and which generation it was waiting on - so the reader knows a rebuild is stuck rather
# than that the app is wrong.
set -uo pipefail

ATTEMPTS="${FEED_REASK_ATTEMPTS:-4}"
WAIT="${FEED_REASK_WAIT:-300}"

self_test() {
  local bad=0 answers rc out nfile
  # The stub must not sleep: WAIT is what the loop waits between asks, and the default is 300 seconds,
  # so the self-test as written took ten minutes to say five things. A test nobody can afford to run is
  # a test nobody runs.
  WAIT=0
  # A stub ask: one canned answer per call, then 0 forever, counted in a file because the loop calls it
  # inside a command substitution - a shell variable incremented in there would count in a copy of the
  # shell and always read back as zero. Each case states what the loop must do with the stub.
  nfile=$(mktemp)
  ask_stub() {
    local n a; n=$(( $(cat "$nfile") + 1 )); printf '%s' "$n" > "$nfile"
    a=$(printf '%s\n' $STUB_ANSWERS | sed -n "${n}p"); [ -n "$a" ] || a=0
    case "$a" in
      4) printf 'stub ask #%s: NOT-YET the feed still names an older release\n' "$n" ;;
      1) printf 'stub ask #%s: the feed answered something this publish cannot explain\n' "$n" ;;
      3) printf 'stub ask #%s: the feed could not be read, so nothing was measured\n' "$n" ;;
      *) printf 'stub ask #%s: the feed carries it\n' "$n" ;;
    esac
    return "$a"
  }
  loop() { # <label> <expected rc> <expected ask count> <expected text> <answers...>
    local label="$1" want_rc="$2" want_n="$3" want_txt="$4"; shift 4
    STUB_ANSWERS="$*"; printf '0' > "$nfile"
    rc=0; out=$(reask ask_stub 2>&1) || rc=$?
    local got_n; got_n=$(cat "$nfile")
    if [ "$rc" -ne "$want_rc" ] || [ "$got_n" -ne "$want_n" ] || ! printf '%s' "$out" | grep -qF "$want_txt"; then
      bad=$((bad + 1))
      printf 'SELF-TEST FAIL %s: exit %s (wanted %s), %s ask(s) (wanted %s), wanted "%s"\n%s\n' \
        "$label" "$rc" "$want_rc" "$got_n" "$want_n" "$want_txt" "$out"
    else
      printf 'PASS self-test: %s\n' "$label"
    fi
  }
  loop first-answer-carries 0 1 "the feed carries it" 0
  loop a-late-one-is-reasked 0 2 "the feed carries it" 4 0
  loop it-stops-at-the-ceiling 4 4 "the route is stale" 4 4 4 4
  loop a-fail-is-not-retried 1 1 "cannot explain" 1
  loop a-blind-instrument-is-not-retried 3 1 "nothing was measured" 3
  # A TWO-WORD COMMAND, because that is the shape the real ask has and the stub above is one word - the
  # case that would have caught the escaped-space defect before a release run found it.
  if out=$(reask bash -c 'echo two-word-ask; exit 0' 2>&1) && printf '%s' "$out" | grep -qF "two-word-ask"; then
    echo "PASS self-test: a two-word command runs as a command, not as a name with a space in it"
  else
    bad=$((bad + 1)); printf 'SELF-TEST FAIL two-word command: %s\n' "$out"
  fi
  rm -f "$nfile"
  [ "$bad" -eq 0 ] && { echo "self-test: 6 of 6 loop behaviours correct"; return 0; }
  echo "self-test: $bad case(s) failed"; return 1
}

reask() { # <command> [args...]
  local n=1 rc=0 out
  while : ; do
    # "$@" and not "$ask": the real ask is `bash tools/release/ask-feed-rebuild.sh`, two words, and a
    # single-word command name made it `bash\ tools/...` - which is not a command, so the re-ask died
    # with exit 127 the first time FEED_REASK=1 was ever turned on (hub 1.1.12, 2026-12-17). The stub
    # in the self-test is one word and still works, which is exactly why the self-test never saw it.
    out=$(FEED_REASK_INNER=1 "$@" 2>&1); rc=$?
    printf '%s\n' "$out"
    case "$rc" in
      0) echo "the feed carries it after ask $n of $ATTEMPTS"; return 0 ;;
      1|3) return "$rc" ;;
      4)
        if [ "$n" -ge "$ATTEMPTS" ]; then
          echo "PUBLISHED, ROUTE STALE: the release is public and correct, and the route still names an older one after $ATTEMPTS asks over $(( ATTEMPTS * WAIT / 60 )) minutes."
          echo "  the route is stale, not the publish. Nothing is re-asking now, so the next generation has to come from a rebuild: read the newest run of the feed rebuild and find out why it has not landed. The daily 03:37 UTC rebuild is the only other thing that will move it."
          return 4
        fi
        echo "ask $n of $ATTEMPTS: the feed is readable and still behind; waiting ${WAIT}s and asking again"
        [ "$WAIT" -gt 0 ] && sleep "$WAIT"
        n=$((n + 1)) ;;
      *) return "$rc" ;;
    esac
  done
}

case "${1:-}" in
  --self-test) self_test; exit $? ;;
esac

reask bash tools/release/ask-feed-rebuild.sh
