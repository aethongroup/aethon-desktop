#!/usr/bin/env bash
# Is the feed due? One question, in one place, so it can be tested without a network.
#
# WHY THIS EXISTS. The due test lived inline in feed-due.yml and answered from two things: a mark, and a
# 240-minute backstop on the document's age. Measured 2026-12-28: with no mark, a document 66 minutes older than
# the newest published release was "NOT DUE", and /version went on answering 2.2.98 while the site served
# 2.2.99. The mark is an optimisation - it says "something happened, look" - and the truth is that the document
# names releases, so the feed is due whenever the release list names a release the document predates.
#
# THE THREE QUESTIONS, IN ORDER, AND EACH ONE IS A DIFFERENT FACT:
#   1. is there a mark?            somebody asked; the writer answers it.
#   2. is the release list ahead?  the document predates a published release. No mark is needed to know that.
#   3. is the document too old?    it has stopped moving at all, which (2) cannot see: a document that names
#                                  every release and is still not the one the site serves.
#
# usage: feed-due-decide.sh --mark <run id or empty> --generated <iso or empty> --newest-release <iso or empty>
#                            --age-minutes <n or empty> --names-release <iso or empty>
#                            [--content-newest <iso or empty>] [--content-path <file>] [--backstop <minutes, default 240>]
# exit: 0 due (prints DUE: <why>), 1 not due (prints NOT DUE: <why>)
set -uo pipefail
mark=""; gen=""; rel=""; age=""; names=""; content=""; content_path=""; backstop=240
while [ $# -gt 0 ]; do
  case "$1" in
    --mark) mark="${2:-}"; shift 2 ;;
    --generated) gen="${2:-}"; shift 2 ;;
    --newest-release) rel="${2:-}"; shift 2 ;;
    --age-minutes) age="${2:-}"; shift 2 ;;
    --names-release) names="${2:-}"; shift 2 ;;
    --content-newest) content="${2:-}"; shift 2 ;;
    --content-path) content_path="${2:-}"; shift 2 ;;
    --backstop) backstop="${2:-}"; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "usage: feed-due-decide.sh --mark <id> --generated <iso> --newest-release <iso> --age-minutes <n>" >&2; exit 2 ;;
  esac
done
# THE BACKSTOP IS CHECKED FIRST, AND THAT ORDER IS THE POINT. It answers a question the release comparison
# cannot: has this document stopped moving at all? A document that names every release and is six hours old is
# exactly the case the comparison would call "nothing to do", and the clock is the only thing that catches it.
if [ -n "$age" ] && [ "$age" -gt "$backstop" ] 2>/dev/null; then
  echo "DUE: the live feed is ${age} minutes old against the ${backstop}-minute backstop, so the writer regenerates it whatever the release list says."
  exit 0
fi
# A FIXED GENERATOR ON A TREE WITH NO NEW RELEASES IS STILL DUE. The release comparison answers one question -
# does the release list name something the document predates - and a content change answers none of it. Measured
# 2026-12-28: the maktab-library android row was withheld by a declaration deleted at 13:49:03Z and two generator
# fixes landed at 14:31 and 14:33, and every mark for them was answered "NOT DUE ... it already names every release
# there is", because the document (13:45:28Z) was newer than the newest release (13:08:38Z). So a fixed generator
# could not publish until a release landed or the 240-minute backstop expired. The caller passes the newest commit
# time among the files that produce the document, and which file it was, so the sentence names what made it due.
if [ -n "$content" ] && [ -n "$gen" ] && [ "$content" \> "$gen" ]; then
  echo "DUE: the document was generated at $gen and ${content_path:-a file that produces it} changed at $content, so the generator that wrote the live document is not the one in the tree - no release is needed to know that."
  exit 0
fi
# WHAT THE DOCUMENT ACTUALLY NAMES, NOT WHEN IT WAS BUILT. The rule below asks whether the document is older than
# the newest release, and a document can be newer than a release and still not name it. Measured 2026-12-28: the
# 12:17:57Z document was generated after maktab-android-v1.0.1 was published at 11:33:28Z and carried no android
# row for it, so every mark after that was answered "NOT DUE ... it already names every release there is".
# The document says which release it actually saw, in freshness.measured.published; when the caller passes it,
# that is the fact this decides on.
if [ -n "$names" ] && [ -n "$rel" ] && [ "$rel" \> "$names" ]; then
  echo "DUE: the live document names releases up to $names and $rel was published after that, so the document is behind whatever its generated stamp (${gen:-unreadable}) says."
  exit 0
fi
# THE DOCUMENT ALREADY NAMES EVERY RELEASE: NOTHING TO DO, MARK OR NO MARK. A mark says "something happened,
# look"; it does not say the document is behind. Without this, every arrival would ask for a generation over a
# document that is already current, and the writer would run for nothing on every push. This is the case that
# keeps the due test honest in the other direction.
if [ -n "$rel" ] && [ -n "$gen" ] && [ ! "$rel" \> "$gen" ]; then
  echo "NOT DUE: the document was generated at $gen and the newest published release is $rel, so it already names every release there is${mark:+ - the mark from run ${mark%% *} asked for a generation that would find nothing new}."
  exit 1
fi
# THE FIXTURES, RUN BY `--self-test`. Four facts, and each one is a case that has happened or would have saved
# an hour: a release ahead of a document with no mark (2026-12-28, the hour this was written for); a mark over a
# document that already names every release (the case that stops the writer running for nothing); a document
# past its backstop with the release list agreeing (the case the release comparison cannot see); and a current,
# fresh document (the ordinary quiet poll).
if [ "${SELFTEST:-0}" = "1" ]; then
  bad=0
  run() { # <name> <want rc> <args...>
    local name=$1 want=$2; shift 2
    SELFTEST=0 bash "$0" "$@" >/dev/null 2>&1; local got=$?
    if [ "$got" = "$want" ]; then echo "ok   $name"; else echo "FAIL $name: exit $got, wanted $want"; bad=$((bad+1)); fi
  }
  run "no mark, the release list is ahead of the document" 0 \
    --generated 2026-12-28T10:12:19.689Z --newest-release 2026-12-28T10:49:59Z --age-minutes 66
  run "a mark over a document that already names every release" 1 \
    --mark 52299999999 --generated 2026-12-28T11:30:00Z --newest-release 2026-12-28T10:49:59Z --age-minutes 10
  run "a document past its backstop, release list agreeing" 0 \
    --generated 2026-12-28T07:00:00Z --newest-release 2026-12-28T06:00:00Z --age-minutes 300
  run "a current, fresh document with no mark" 1 \
    --generated 2026-12-28T11:30:00Z --newest-release 2026-12-28T10:49:59Z --age-minutes 10
  run "an unreadable document still gets the backstop's answer" 1 \
    --newest-release 2026-12-28T10:49:59Z --age-minutes 10
  run "a document generated after a release it does not name" 0 \
    --generated 2026-12-28T12:17:57Z --names-release 2026-12-28T10:51:58Z --newest-release 2026-12-28T11:33:28Z --age-minutes 5
  run "a document that does name the newest release" 1 \
    --generated 2026-12-28T12:17:57Z --names-release 2026-12-28T11:33:28Z --newest-release 2026-12-28T11:33:28Z --age-minutes 5
  # THE CASE THAT COST THIS HOUR, AND THE ONE A FIXTURE HAS TO PROVE ON THE OLD CODE: a generator fixed after the
  # document was written, on a tree whose newest release is older than the document. Red before, green after.
  run "a generator changed after the document was generated, with no new release" 0 \
    --generated 2026-12-28T13:45:28Z --content-newest 2026-12-28T14:31:25Z --content-path tools/release/derive-downloads.mjs \
    --names-release 2026-12-28T13:08:38Z --newest-release 2026-12-28T13:08:38Z --age-minutes 5
  run "a document newer than everything that produces it, and no new release" 1 \
    --generated 2026-12-28T14:40:00Z --content-newest 2026-12-28T14:31:25Z \
    --names-release 2026-12-28T13:08:38Z --newest-release 2026-12-28T13:08:38Z --age-minutes 5
  if [ "$bad" = 0 ]; then echo "self-test: all 9 case(s) behaved"; exit 0; fi
  echo "self-test: $bad case(s) wrong"; exit 1
fi

if [ -n "$mark" ]; then
  echo "DUE: the feed is marked dirty by run ${mark%% *}; the writer will answer every mark up to that run id."
  exit 0
fi
if [ -n "$rel" ] && [ -n "$gen" ] && [ "$rel" \> "$gen" ]; then
  echo "DUE: the newest published release is $rel and the document was generated at $gen, so the document names releases that are behind the list - no mark is needed to know that."
  exit 0
fi
echo "NOT DUE: no mark, the newest published release is ${rel:-unreadable} against a document generated at ${gen:-unreadable}, and the live feed is ${age:-unreadable} minutes old against a ${backstop}-minute backstop. Nothing was asked of the writer."
exit 1

