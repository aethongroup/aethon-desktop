#!/usr/bin/env bash
# Publish a draft release - and refuse if publishing it would move the product backwards.
#
# Every lane that flips a release public should call this instead of `gh release edit --draft=false`. The guard is
# not advice: on 2026-12-18 cortex-desktop v5.87.3 was published four days after v5.87.4, nothing refused it, and
# the downloads gate then refused the deploy that followed - a live feed stalled for a product that had done
# nothing wrong.
#
# USAGE, both forms:
#   promote-release.sh <tag>                            repo defaults to $GITHUB_REPOSITORY or aethongroup/aethon-desktop
#   promote-release.sh <tag> --repo OWNER/NAME          explicit repo
#   promote-release.sh <tag> --repo OWNER/NAME <flag>   any further flags are passed through to gh release edit
#
# TAG SHAPES assert-version-forward.mjs can read (it strips the version and calls the rest the product):
#   <product>-v<digits>              cortex-desktop-v5.87.4
#   <product>-v<digits>-<suffix>     cortex-desktop-v5.87.4-r51, eon-desktop-v1.12.25-mac
#   <product>-<digits>.<digits>...   alhayat-desktop-2.6.21
#   <product>-v<build id>            prism-web-vf26f658 - a build id is not a version, so this shape is judged
#                                    on the version.json inside the zip being published against the one inside
#                                    the newest published sibling, and a missing version.json is could-not-measure
# A tag with no readable version is refused with a message naming the tag, because a guard that silently blocks a
# product with an unusual tag shape is indistinguishable from a broken one.
#
# EXIT: 0 published, 1 refused because the version is older than the newest published, 2 could not measure (no
# readable version in the tag, or the release list could not be read). Nothing is changed on 1 or 2.
set -euo pipefail

TAG=""
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
DRY=false
EXTRA=()
# A platform the DISPATCHER declared missing, forwarded to the platform-set check below. promote-release.sh
# is the second reader of that fact - it asks publish-platforms.sh --verify-only before it edits anything -
# and it did not forward the declaration, so a release that publish-platforms.sh had just said it would
# publish was refused by this script a line later, on the same evidence. Measured in the fixture before it
# could be measured on ferry-v0.1.20.
ALLOW_MISSING=""
COMMIT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:?--repo needs OWNER/NAME}"; shift 2 ;;
    --allow-missing) ALLOW_MISSING="${2:?--allow-missing needs a platform name}"; shift 2 ;;
    --draft=false) shift ;;                       # implied: this script IS the promote
    --dry-run) DRY=true; shift ;;                 # run every check, publish nothing
    --commit) COMMIT="${2:?--commit needs a 40-hex sha}"; shift 2 ;;   # the tree the bytes were built from, for a lane that knows it
    *) if [ -z "$TAG" ] && [ "${1#-}" = "$1" ]; then TAG="$1"; else EXTRA+=("$1"); fi; shift ;;
  esac
done
[ -n "$TAG" ] || { echo "usage: promote-release.sh <tag> [--repo OWNER/NAME] [extra gh release edit flags]" >&2; exit 2; }

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
rc=0
node "$HERE/assert-version-forward.mjs" "$TAG" --repo "$REPO" || rc=$?
if [ "$rc" -ne 0 ]; then
  echo "REFUSED: $TAG was not made public."
  if [ "$rc" -eq 2 ]; then
    echo "  The reason is above: this check could not read a version from the tag, or could not read the release"
    echo "  list. That is a problem with the tag's shape or with the API, not a judgement about the version."
    echo "  Shapes it can read are listed in this script's header. Nothing was changed."
  fi
  exit "$rc"
fi
# A RELEASE EITHER EXISTS COMPLETE OR DOES NOT EXIST. Until 2026-12-19 this script checked only that the
# version was moving forward, and that was the whole guard - so a release whose publish job had failed could
# be finished by hand. Measured that morning: run 50452219716's publish job uploaded Nour.apk at 06:21:01 and
# failed at 06:21:15 with "publish-platforms refused to publish nur-android-v1.0.14 (exit 3)", and the release
# went public at 06:24:21 by hand, with no platform set on it and no provenance line in its body, because the
# step that writes that line lives inside the job that had failed.
# publish-platforms.sh is the one place that decides whether a release may become public, and it can answer
# without publishing (--verify-only). So a promote now asks it first: a set that is incomplete, empty, or
# unreadable is a refusal here rather than a hand edit that bypasses the only reader of that fact.
rc=0
bash "$HERE/publish-platforms.sh" "$TAG" --repo "$REPO" --verify-only ${ALLOW_MISSING:+--allow-missing "$ALLOW_MISSING"} || rc=$?
if [ "$rc" -ne 0 ]; then
  echo "REFUSED: $TAG was not made public. The platform-set check above said no (exit $rc)."
  echo "  A release is published when it carries every platform its family builds, or when its own body says"
  echo "  which one is missing. A draft that a failed publish left half-built is not either of those, and"
  echo "  promoting it by hand is how an incomplete release becomes permanent."
  exit "$rc"
fi
# A DEVICE GATE'S VERDICT, WHERE A DEVICE GATE APPLIES. The platform-set check says the release is complete; it
# says nothing about whether the product was measured on a device. On 2026-12-22 lucid-android-v1.10.127 went
# public on the CONTROL gate's green while the device gate had measured nothing twice that evening - a skipped
# check reported as a pass, and the only reason it was recoverable is that the feed row had not moved.
#
# It applies to a release carrying an APK and to nothing else: a desktop release has no device gate, and a check
# that refused every desktop promote would be turned off within a day. The asset and its digest are read from the
# release rather than passed in, because a caller that names the wrong asset proves a gate about other bytes.
#
# THE EXIT CODE IS THE GATE'S OWN. `if ! cmd; then rc=$?` reads the NEGATED status, so a refusal would exit 0 and
# the release would promote as if it had passed; this runs the check, keeps its code, and exits with it.
rc=0
# One writer for the sentence this script puts into a body, so the three states are written the same way and a
# failure to write any of them is COULD-NOT-RUN rather than silence.
write_note(){ # $1: the sentence to put in the body, verbatim
  local NOTE=$1 BODY
  BODY=$(gh release view "$TAG" --repo "$REPO" --json body --jq .body 2>/dev/null || true)
  case "$BODY" in
    *"$NOTE"*) echo "the body already carries: $NOTE" ;;
    *) printf '%s\n\n%s\n' "$BODY" "$NOTE" > /tmp/gate-note-body.md
       gh release edit "$TAG" --repo "$REPO" --notes-file /tmp/gate-note-body.md >/dev/null 2>&1 \
         && echo "the release body now carries: $NOTE" \
         || { echo "COULD-NOT-RUN: the body could not be written to carry '$NOTE', so a reader could not tell this from a pass"; rc=3; } ;;
  esac
}
APK_LINES=$(gh api "repos/$REPO/releases?per_page=100" --paginate \
  --jq "[.[] | select(.tag_name == \"$TAG\")][0].assets[] | select(.name | endswith(\".apk\")) | \"\(.name) \(.digest)\"" 2>/dev/null || true)
if [ -z "$APK_LINES" ]; then
  echo "no APK on $TAG, so no device gate applies to this release"
else
  # THE TABLE THIS SCRIPT IS ABOUT TO READ IS CHECKED AGAINST THE WORKFLOWS THAT WRITE MARKERS. It was hand-typed,
  # and on 2027-01-02 it listed lucid only while nur-android-device.yml had been calling record-device-gate.sh since
  # the marker step landed - so NUR 1.0.24 published with the sentence "no device gate: this product has no device
  # gate" about a product whose gate had measured it that morning. A product with a gate must never be described as
  # having none, and that cannot rest on somebody remembering to extend a list: the list is verified here, against
  # the workflows, or nothing publishes.
  if ! TABLE_OUT=$(python3 "$HERE/check-gate-table.py" "$HERE/../.." 2>&1); then
    printf '%s\n' "$TABLE_OUT"
    echo "REFUSING to publish: the device-gate table disagrees with the workflows that write markers, so whether a device gate exists for this product was not established. Nothing is published."
    exit 1
  fi
  printf '%s\n' "$TABLE_OUT"
  GATE_JSON=$(python3 "$HERE/check-gate-table.py" --json "$HERE/../..")
  while read -r ASSET DIGEST; do
    [ -n "$ASSET" ] || continue
    SHA=${DIGEST#sha256:}
    if [ -z "$SHA" ] || [ "$SHA" = "null" ]; then
      echo "COULD-NOT-RUN: $ASSET on $TAG carries no digest, so the device gate's verdict cannot be tied to these bytes and nothing is claimed about them"
      rc=3
      continue
    fi
    # THE REQUIREMENT IS SCOPED PER PRODUCT, AGAINST A TABLE A PERSON READS. Measured 2027-01-01: only
    # record-device-gate.sh writes a marker and only lucid-device-gate.yml calls it, so every APK cut from a tree
    # at or after 4329aa57 refused to publish - and the refusal told the operator to dispatch a LUCID workflow
    # that does not apply to their product. A product is listed in device-gate-products.json when its own gate
    # writes markers, and not before; a product that is not listed promotes, and its body says in words that no
    # device gate exists for it, so a reader can tell "no gate exists" from "the gate passed".
    FAMILY=${TAG%-v*}
    PRODUCT=$(bash "$HERE/feed-target-for-family.sh" "$FAMILY" 2>/dev/null | awk '{print $1}')
    # THREE STATES, NOT TWO. "required" is a product the table says must pass before publishing. "gated" is a
    # product whose own workflow writes markers and which the table does not require - it publishes, and its body
    # says the gate exists and did not report, which is a different sentence from "no device gate". "ungated" is a
    # product no workflow in this repository gates at all, and only that one may say it has no device gate.
    SCOPE=$(printf '%s' "$GATE_JSON" | python3 -c 'import json, sys
d = json.load(sys.stdin)
p = sys.argv[1]
if not p:
    print("unknown"); raise SystemExit
if p in d.get("listed", []):
    print("required"); raise SystemExit
wf = d.get("gated", {}).get(p)
print("gated:" + ",".join(wf) if wf else "ungated")' "${PRODUCT:-}")
    case "$SCOPE" in
      required) bash "$HERE/require-device-gate.sh" "$TAG" "$ASSET" "$SHA" || rc=$? ;;
      gated:*)
        # A PRODUCT WITH A GATE IS NEVER DESCRIBED AS HAVING NONE. Whether it must pass before publishing is the
        # table's decision; what the body says is about this product and these bytes, and it is derived: the gate
        # exists (a workflow writes markers for it), and the marker tells whether it reported on this digest.
        GATE_WF=${SCOPE#gated:}
        if VERDICT=$(bash "$HERE/require-device-gate.sh" "$TAG" "$ASSET" "$SHA" 2>&1); then
          write_note "device gate: this product has a device gate ($GATE_WF), and it reported on these bytes - $VERDICT"
        else
          write_note "device gate: this product has a device gate ($GATE_WF), and no verdict on these bytes is recorded, so nothing here was measured on a device for this build ($ASSET)."
        fi ;;
      ungated)
        write_note "no device gate: this product has no device gate, so no gate reported on these bytes ($ASSET)." ;;
      *)
        echo "REFUSING to publish: the product this tag names could not be read from the tag (family $FAMILY, product '${PRODUCT:-none}'), so whether a device gate applies to it was not established. Nothing is published."
        rc=1 ;;
    esac
  done <<< "$APK_LINES"
  if [ "$rc" -ne 0 ]; then
    echo "REFUSED: $TAG was not made public. The device gate's verdict on its APK is above (exit $rc)."
    echo "  A release publishes on the verdict of the gate that measures the product, on these exact bytes."
    echo "  Nothing was changed."
    exit "$rc"
  fi
fi
if [ "$DRY" = true ]; then
  echo "DRY RUN: every check above passed and nothing was changed. Whether $TAG was already public is what"
  echo "  publish-platforms said a moment ago; this run neither published nor unpublished anything."
  exit 0
fi
# Published by ID, because the tag cannot address a draft. `gh release edit <tag>` resolves the tag through
# GET /releases/tags/<tag>, which answers 404 for a draft - the exact state this script exists to leave - so
# the promote failed with "Not Found" on a release sitting right there. Measured 2026-12-19 on PRISM desktop
# 1.0.143, run 50444366499: eight installers, ten assets with their identity documents, digests matching, and
# then "FAIL: the draft could not be published" about release 488767936, which answered 200 by id and 404 by tag.
RELID=$(gh api "repos/$REPO/releases?per_page=100" --paginate \
          --jq "[.[] | select(.tag_name == \"$TAG\")][0].id" 2>/dev/null || true)
# ONE ID, OR NOTHING. `--paginate` asks every page, and a jq that indexes [0] per page prints one answer per page -
# so a tag that turns up on the second page yields a blank or "null" line and then the id, and every URL built from
# that value carries a newline. Measured 2026-12-25 on run 51734987261 (ORION android, v0.6.22): the release was
# already public and complete, and the closing step died with
#   parse "https://api.github.com/repos/aethongroup/aethon-desktop/releases/\n496716196": net/url: invalid control character in URL
# The old guard below compared the whole value against ""/null/None, so a two-line answer walked straight past it.
# The id is now the first line that is only digits, and a value that is not one is refused here, named, rather than
# handed to gh as a URL.
RAW_RELID="$RELID"
RELID=$(printf '%s\n' "$RELID" | grep -E '^[0-9]+$' | head -1 || true)
case "$RELID" in
  "")
    echo "COULD-NOT-MEASURE: $TAG could not be found among $REPO's releases, so nothing was published. That is a"
    echo "  read that failed, not a refusal: the version check above passed, and a release that exists but cannot"
    echo "  be located is a problem with this script or with the API."
    if [ -n "$RAW_RELID" ]; then
      echo "  the release list answered $(printf '%s' "$RAW_RELID" | tr '\n' '|') - not one id, so it is not a URL path"
    fi
    echo "CALLED WRONG (exit 2): the argument this refused is --repo/$REPO and the tag $TAG: a release id was expected from the listing and this got '$(printf '%s' "$RAW_RELID" | head -1)'"
    exit 2 ;;
esac
# The flags the caller passed are translated by api-flags.sh, which has its own cases and refuses a flag
# it does not know. Inline translation here is what shipped "--latest" to `gh api` and left a green release
# as a draft on 2026-12-19.
# THE BODY NAMES THE COMMIT BEFORE THE RELEASE GOES PUBLIC, AND THIS IS THE ONE PLACE THAT KNOWS WHEN THAT IS.
# Every lane that flips a release public calls this script, and until now none of them could be sure the body it
# was publishing said which tree the bytes came from: the sentence was written by a step in the lane that BUILT
# the release, and a run that died before that step, or a draft published by a different run, went public without
# it. Measured 2027-01-01 and 2027-01-02: cortex-desktop-v5.162.45 and lucid-desktop-v1.10.187 were created by
# lanes that do call name-the-commit.sh and never reached it, and three PRISM web releases published with a build
# id and no commit. The count of bodies naming no commit is a ratchet that may only shrink, so a lane that cannot
# say what it built must stop here rather than add to it.
# WHERE THE COMMIT COMES FROM, in order: --commit, for a lane that knows it (a web build has no identity
# document to read); otherwise the identity documents already on the release, one per container, each carrying
# the source commit it measured. name-the-commit.sh refuses if those disagree, and refuses if there is nothing to
# read. Either way nothing is published, and the release stays a draft, which is the safe side.
if [ "${DRY:-false}" = "true" ]; then
  echo "dry run: the body would be made to name its commit before publishing, and nothing was written"
else
  # A BODY THAT ALREADY NAMES ITS COMMIT NEEDS NOTHING DONE TO IT, and most of the fleet is in that state: the
  # seventeen lanes that call name-the-commit.sh themselves have written the sentence by the time they promote.
  # Asking for identity documents from a release that never carried any would refuse those lanes for a defect
  # they do not have, so the check reads the body first and only writes when there is nothing there.
  BODY_NOW=$(gh api "repos/$REPO/releases/$RELID" --jq '.body // ""' 2>/dev/null || true)
  if printf '%s' "$BODY_NOW" | grep -qE '\b[0-9a-f]{40}\b'; then
    echo "the body already names a commit, so the sentence is not rewritten here"
    NAMED_ALREADY=1
  fi
  NAME_ARGS=(--repo "$REPO")
  if [ -n "$COMMIT" ]; then NAME_ARGS+=(--commit "$COMMIT"); else NAME_ARGS+=(--from-identity); fi
  if [ "${NAMED_ALREADY:-0}" = "1" ]; then
    :
  elif ! bash "$HERE/name-the-commit.sh" "$TAG" "${NAME_ARGS[@]}"; then
    echo "REFUSED: $TAG was not made public. Its body does not name the commit its bytes were built from, and a"
    echo "  release that cannot say which tree it is does not become public: the reader cannot check it out, and"
    echo "  the release-body count may only shrink. Pass --commit <40-hex> when this lane knows the tree, or make"
    echo "  sure the release carries its build-identity documents. Nothing was changed."
    exit 1
  fi
fi
PATCH_ARGS=(-X PATCH "repos/$REPO/releases/$RELID" -F draft=false)
if [ "${#EXTRA[@]}" -gt 0 ]; then
  if ! API_OUT=$(bash "$HERE/api-flags.sh" "${EXTRA[@]}"); then
    echo "REFUSED: this script will not pass a flag to gh api that api-flags.sh does not know, so nothing was published."
    exit 2
  fi
  if [ -n "$API_OUT" ]; then
    mapfile -t API_EXTRA <<< "$API_OUT"
    PATCH_ARGS+=("${API_EXTRA[@]}")
  fi
fi
gh api "${PATCH_ARGS[@]}" > /dev/null
# Read it back by id as well: `gh release view <tag>` resolves through the same tag endpoint and would report a
# draft as absent even when it has just been published.
NOW=$(gh api "repos/$REPO/releases/$RELID" --jq '.draft')
[ "$NOW" = "false" ] || { echo "FAIL: the edit returned and $TAG still reads draft=$NOW (release $RELID)"; exit 1; }
echo "PUBLISHED: $TAG is public (release $RELID)"

# AND THE COUNT MOVES WHEN A RELEASE PUBLISHES, NOT WHEN SOMEBODY REMEMBERS TO LOOK. release-body-commit.yml was
# dispatch-only, and measured 2027-01-02 its newest run was twenty hours old while the fleet published three
# bodies that named no commit - a ratchet whose number is as stale as the last person's memory is not a ratchet.
# The workflow now also listens for `release: published`, and that event cannot carry every publish: a release
# published by a workflow acting with GITHUB_TOKEN fires no event at all (this file's own feed note records that,
# measured 2026-12-22 on prism-android-v1.0.154). So the one place that knows a release just became public asks
# for the reading itself. A refused dispatch is not a failed publish - the release is public either way - so it
# is reported and not fatal, the same shape as the feed dispatch below.
if [ "${DRY:-false}" = "true" ]; then
  echo "dry run: the release-body reading would be asked for here"
else
  if gh workflow run release-body-commit.yml --repo "$REPO" --ref main >/dev/null 2>&1; then
    echo "asked release-body-commit.yml for a reading, so the count moves with this publish"
  else
    echo "COULD-NOT-RUN: $TAG is public and the release-body reading could not be dispatched (the token this job holds may lack actions: write). The count will not move until something else runs it; the release itself is unaffected."
  fi
fi

# TELL THE FEED THE RELEASE EXISTS. A release published by a workflow acting with GITHUB_TOKEN fires no
# `release: published` event, so a listener on that event cannot hear it. Measured 2026-12-22: PRISM's
# prism-android-v1.0.154 was published at 05:16:45Z by a promote job holding GITHUB_TOKEN, and no release-event run
# of any workflow exists for it - the download route kept naming 1.0.153 hours later, so a person clicking download
# got the previous build from a page nobody had refreshed.
#
# An event is a hope that something hears it; a dispatch is a statement. So the publisher says so itself, in the
# same run that published, and the feed regeneration either succeeds or fails visibly in this run's transcript.
#
# ONE DISPATCH IS ENOUGH: a feed run already in progress or queued will read the release list itself, so a burst of
# promotes does not stack runs behind a lane that takes about twenty-five minutes each.
# A dispatch is proved by a run, not by an accepted request. `gh workflow run` exits 0 when GitHub takes the
# request and names no run at all; a run it creates can then be dropped in the pending slot before it ever
# executes. Measured 2026-12-22: a dispatch of downloads-page.yml at 05:05:03Z on cd20b9e produced run 3169, which
# was cancelled before it ran, while the step that dispatched it printed "dispatched". That sentence was true about
# the request and false about the effect - the family this repository keeps killing. So the dispatch is counted
# only when a run exists for it and has not been cancelled before it started, and anything else is tried once more
# and then reported as not dispatched.
# WHAT THE PUBLISH COULD NOT DO HAS TO OUTLIVE THE STEP THAT SAID IT. This script prints COULD-NOT-RUN and carries
# on, because the release is public and the door check still has work to do. A later step reads this state and fails
# the run at the end: a deferred red, never a missing one. An unset GITHUB_OUTPUT (a person running this by hand) is
# not an error - the line is printed either way.
record_feed_state() {   # $1 = one of: dispatched | ran-<conclusion> | already-in-flight | could-not-read | could-not-run | skipped
  echo "feed_dispatch=$1" >> "${GITHUB_OUTPUT:-/dev/null}"
  echo "feed state: $1"
}

feed_run_since() {   # $1 = UTC timestamp; prints "<id> <status> <conclusion> <url>" for the newest dispatch since it
  local since="$1" i out
  for i in $(seq 1 15); do
    out=$(gh run list --repo "$REPO" --workflow=downloads-page.yml --event=workflow_dispatch --limit 8 \
            --json databaseId,createdAt,status,conclusion,url \
            --jq "[.[] | select(.createdAt >= \"$since\")] | sort_by(.createdAt) | last | select(. != null) | \"\(.databaseId) \(.status) \(.conclusion // \"-\") \(.url)\"" 2>/dev/null) || out=""
    [ -n "$out" ] && { printf '%s' "$out"; return 0; }
    sleep 3
  done
  return 1
}

if [ "${FEED_DISPATCH:-1}" != "1" ] || [ "${DRY:-false}" = "true" ]; then
  record_feed_state skipped
else
  BUSY=$(gh run list --repo "$REPO" --workflow=downloads-page.yml --limit 10 --json status \
           --jq '[.[] | select(.status=="in_progress" or .status=="queued" or .status=="pending")] | length' 2>/dev/null || echo unreadable)
  case "$BUSY" in
    unreadable)
      echo "COULD-NOT-RUN: $TAG is public and whether a feed regeneration is already running could not be read, so the feed was not dispatched. The route may keep naming the previous release until a clock fires."
      record_feed_state could-not-read ;;
    0)
      FEED_RUN=""
      for ATTEMPT in 1 2; do
        BEFORE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
        # writer=1 IS THE GENERATION PATH, AND THIS CALLER EXPECTS A GENERATION. A bare dispatch is an arrival:
        # it marks the feed dirty and returns, and since 2026-12-28 it returns RED by name -
        # "VERDICT: REFUSED-NO-GENERATION - this run never attempted a generation. It is red because the caller
        # asked for one without writer=1." Measured that night: the PRISM 1.0.159 publish dispatched a bare run
        # (52380082910), it refused, its nudge to feed-due answered NOT DUE because the document already named the
        # release - and the release's assets had changed under that same tag, so the feed's three desktop rows kept
        # the hashes of binaries from a cancelled run. A wrong hash on a download page is the one failure the feed
        # exists to prevent. tools/release/ask-feed-rebuild.sh passes the same flag for the same reason.
        if ! gh workflow run downloads-page.yml --repo "$REPO" --ref main -f writer=1; then
          echo "  feed dispatch attempt $ATTEMPT: the request was refused"
          continue
        fi
        FEED_RUN=$(feed_run_since "$BEFORE" || true)
        if [ -z "$FEED_RUN" ]; then
          echo "  feed dispatch attempt $ATTEMPT: the request was accepted and no run exists for it"
          continue
        fi
        RUN_ID=$(printf '%s' "$FEED_RUN" | cut -d' ' -f1)
        RUN_STATE=$(printf '%s' "$FEED_RUN" | cut -d' ' -f2)
        RUN_CONCL=$(printf '%s' "$FEED_RUN" | cut -d' ' -f3)
        RUN_URL=$(printf '%s' "$FEED_RUN" | cut -d' ' -f4)
        if [ "$RUN_STATE" = "completed" ] && [ "$RUN_CONCL" = "cancelled" ]; then
          echo "  feed dispatch attempt $ATTEMPT: run $RUN_ID was cancelled before it executed ($RUN_URL)"
          FEED_RUN=""
          continue
        fi
        break
      done
      if [ -n "$FEED_RUN" ]; then
        if [ "$RUN_STATE" = "completed" ]; then
          echo "the feed regeneration ran for $TAG and finished $RUN_CONCL: run $RUN_ID $RUN_URL"
          record_feed_state "ran-$RUN_CONCL"
        else
          echo "dispatched the feed regeneration for $TAG: run $RUN_ID $RUN_URL is $RUN_STATE"
          record_feed_state dispatched
        fi
        echo "NOTE: a run is not a regenerated document. tools/release/feed-row-names.mjs --product <p> --os <os> --expect $TAG reads the feed's own row and says FRESH, BEHIND or COULD-NOT-MEASURE; the publish path's door check runs it for this product."
      else
        echo "COULD-NOT-RUN: $TAG is public and the feed regeneration was dispatched twice without a run that executed, so the download route may keep naming the previous release until a clock fires. This is not a failed publish; the release is public."
        record_feed_state could-not-run
      fi ;;
    *)
      echo "a feed regeneration is already in flight ($BUSY run(s) in progress or queued) and it reads the release list itself, so $TAG was not dispatched again"
      record_feed_state already-in-flight ;;
  esac
fi
