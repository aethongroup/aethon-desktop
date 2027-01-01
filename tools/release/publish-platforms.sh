#!/usr/bin/env bash
# The one place that decides whether a release may become public.
#
# Why this exists. FERRY 0.1.14 went public at 13:54:50Z from its Android lane, before any desktop leg had
# put a file on the release. From that moment its assets were immutable, its own body said "cannot be
# published as it stands", and the macOS dmgs that finally built hours later could not be added by any
# re-run - the release had to be finished by hand. That is two writers of one fact, "is this release
# complete", each believing the other was the authority. The Android lane published because its APK was
# on the release; the desktop lane publishes only when every platform is. Both were right about their own
# leg and wrong about the release.
#
# So the fact moves into data and one reader: tools/release/products.json names, per tag family (everything
# before -v), the platforms that family's build matrix covers, and the suffixes each platform's files carry.
# This script reads that line, reads the release's own assets, and then decides:
#
#   0  every expected platform is on the tag, and the release is published
#   3  WAITING: a platform is missing and the release does not say so yet. Nothing was published. The
#      caller runs tools/release/annotate-platforms.sh and re-runs this, or waits for the missing leg.
#   1  FAIL: no declaration for this family, or the publish did not take.
#   3  also COULD-NOT-RUN when the release itself could not be READ. Until 2026-12-25 that shape printed
#      "FAIL:" and exited 1, so a blind instrument was reported as a failed publish at every caller - and
#      cortex-desk-publish.yml turned every 3 it saw into a 1 on purpose, because its own 3 means WAITING.
#      The two 3s are told apart by the log, which is what tools/ci/log-verdict.mjs is for.
#
# A release MAY go public while a platform is missing - that is how an update ships the day the mac runner
# is refused - but only when the DISPATCHER declared that platform missing (--allow-missing, which the caller
# passes from its own dispatch input), the release's own platform-set block names exactly the platforms that
# are missing, and the two agree. This paragraph described that route for a day while the code below had no
# way to take it: on 2026-12-23 FERRY 0.1.20 built both legs, attached all eleven assets, generated the
# missing-macOS sentence and annotated the platform set, and was then refused by this script with no route
# left to publish at all. A gate whose own documentation describes a route that does not exist is how a lane
# spends a night rebuilding a release that could never publish. So the route exists, it is one flag, and the
# fixture proves both directions: declared publishes, undeclared refuses.
#
# THE DECLARATION IS NOT THE BLOCK, AND THAT IS THE WHOLE POINT. Until 2026-12-19 a block that read
# "incomplete" was permission to publish, and on eon-android-v1.12.31 that published a page saying android
# was missing about a release carrying the file, because the suffix list looked for .apk.sha256 and that lane
# writes .sha256. A gap the assets describe can be a naming bug. A gap a person declared at dispatch cannot:
# the dispatcher says which platform it knows it is not building, and a mismatch between that declaration and
# the assets still refuses.
#
# A FILE IS ONLY THERE IF IT HAS BYTES. The asset list answers with a name and a size, and for a while this
# script asked only the name: an upload that attached a zero-byte FERRY-x64.dmg satisfied "mac is present",
# the release went public, and the page offered a download nobody could complete. A name is a claim and the
# size is the evidence, so a platform is present only when the file its suffix names carries more than zero
# bytes; an asset that is there and empty is reported by name and size, not counted as present.
#
# Usage: publish-platforms.sh <tag> [--repo owner/repo] [--family name] [--verify-only] [--latest]
set -euo pipefail

if [ "${1:-}" = "--self-test" ]; then
  exec bash "$(cd "$(dirname "$0")" && pwd)/../ci/publish-platforms-selftest.sh"
fi

TAG="${1:-}"; shift || true
# THE VERSION GUARD, IN THE ONE PLACE THAT DECIDES PUBLICATION. This script is the publisher for the hub and for
# every lane that routes through it, so the check belongs here rather than in each caller: a guard that each lane
# has to remember to call is the guard we did not have on 2026-12-18, when cortex-desktop v5.87.3 went public four
# days after v5.87.4 and the downloads gate then refused the deploy that followed.
if [ -n "$TAG" ]; then
  _guard_rc=0
  node "$(dirname "$0")/assert-version-forward.mjs" "$TAG" --repo "${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}" || _guard_rc=$?
  if [ "$_guard_rc" -ne 0 ]; then
    echo "REFUSED: $TAG will not be published. The version check above says why; the release stays a draft."
    exit "$_guard_rc"
  fi
fi
[ -n "$TAG" ] || { echo "FAIL: usage: publish-platforms.sh <tag> [--repo owner/repo] [--verify-only]"; exit 1; }
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
VERIFY=false
LATEST=false
# THE DISPATCHER'S OWN DECLARATION, EMPTY UNLESS SOMEONE MAKES IT. Only a caller that was told, at dispatch,
# which platform it is not building may pass this; it is what turns "a platform is missing" from a refusal
# into a release that says so. See the header.
ALLOW_MISSING=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:?--repo needs owner/repo}"; shift 2 ;;
    --allow-missing) ALLOW_MISSING="${2:?--allow-missing needs a platform name}"; shift 2 ;;
    # --family names the family when the tag does not. aethongroup/redline-downloads publishes its desktop
    # release under the plain tag v<version>, so there is no prefix to read a family out of - and guessing one
    # from the repository name would be a second place that knows what the release is. The caller that knows
    # says so, and everything else about the check is unchanged.
    --family) FAMILY_OVERRIDE="${2:?--family needs a name}"; shift 2 ;;
    --verify-only) VERIFY=true; shift ;;
    # --latest is how the caller asks for the release to become the repository's latest, which is a property
    # of the publish and not a second publish. LUCID's gate used to run its own `gh release edit --draft=false
    # --latest` for it, and that is how a lane that publishes directly stays on the direct-publish list; the
    # flag is here so the publish stays in one place and the caller keeps its latest pointer.
    --latest) LATEST=true; shift ;;
    *) echo "FAIL: unknown argument '$1'"; exit 1 ;;
  esac
done

HERE=$(cd "$(dirname "$0")" && pwd)
DATA="$HERE/products.json"
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on PATH, so nothing about $TAG was measured"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: jq is not on PATH, so nothing about $TAG was measured"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: python3 is not on PATH, so the platform set could not be read"; exit 3; }
[ -f "$DATA" ] || { echo "FAIL: $DATA is not there, and it is where the expected platform set lives. Nothing was published."; exit 1; }

# A tag family is everything before -v: ferry-v0.1.14 -> ferry, almahdy-android-v1.0.24 -> almahdy-android.
# The same key products.json already uses for identity, so a product has one name for both questions.
FAMILY="${FAMILY_OVERRIDE:-${TAG%%-v*}}"
if [ "$FAMILY" = "$TAG" ]; then
  echo "FAIL: $TAG has no -v in it, so its family cannot be read and no platform set applies to it. Nothing was published."
  exit 1
fi

# Resolve the release by id: the tag endpoint answers 404 for a draft, and a draft is exactly what this
# script exists to publish.
ERR=$(mktemp)
RELID=$(gh release view "$TAG" --repo "$REPO" --json databaseId --jq '.databaseId' 2>"$ERR") || {
  echo "COULD-NOT-RUN: no release tagged $TAG could be read in $REPO, so whether there is anything to publish was not measured ($(tail -1 "$ERR"))"; rm -f "$ERR"; exit 3; }
rm -f "$ERR"
[ -n "$RELID" ] || { echo "COULD-NOT-RUN: $REPO answered for $TAG without a release id, so nothing about it was measured"; exit 3; }
RELEASE=$(gh api "repos/$REPO/releases/$RELID")
printf '%s' "$RELEASE" > /tmp/publish-platforms-release.json

# The expected set, and what the release actually carries, from one reader over the same data file.
SET=$(python3 - "$DATA" /tmp/publish-platforms-release.json "$FAMILY" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], encoding='utf-8'))
rel = json.load(open(sys.argv[2], encoding='utf-8'))
family = sys.argv[3]
entry = data.get('release_platforms', {}).get(family)
if entry is None:
    print('UNDECLARED')
    sys.exit(0)
# A family names its platforms, and may also name the suffixes its own files carry. Two families really do
# name their files differently - FERRY writes -mac.sha256 and a latest.yml, LUCID writes <name>.dmg.sha256 and
# has no latest.yml - so the shared platform_assets list is the fallback, not the rule. A family that says
# nothing about suffixes gets the shared ones, which is every family declared before 2026-12-16.
if isinstance(entry, dict):
    expected = entry.get('platforms') or []
    own = {k: v for k, v in (entry.get('assets') or {}).items() if not k.startswith('_')}
else:
    expected = entry
    own = {}
if not expected:
    print('UNDECLARED')
    sys.exit(0)
patterns = {k: v for k, v in data['platform_assets'].items() if not k.startswith('_')}
patterns.update(own)
# A name is a claim; the size is the evidence. An asset with the right name and no bytes is the shape that
# publishes a page nobody can download, so it counts as absent and is named with its size.
sized = [(a.get('name', ''), int(a.get('size') or 0)) for a in rel.get('assets', [])]
present, missing, why = [], [], {}
# A suffix in the table is one spelling of a required file. A list inside the list is one requirement with
# several accepted spellings - the checksum a lane may write as <name>.apk.sha256 or <name>.sha256 - and any one
# of them satisfies it. A flat list stays an AND: every suffix in it must be present. Added 2026-12-19, after
# eon-android-v1.12.31 was annotated MISSING on a release that carried EON-Android-1.12.31.sha256, because a
# single-spelling table cannot tell a file named differently from a file that is not there.
def spellings(s):
    return s if isinstance(s, list) else [s]
def label(s):
    return ' or '.join(x.lstrip('.') for x in spellings(s))
for p in expected:
    absent = [s for s in patterns.get(p, []) if not any(n.endswith(x) and sz > 0 for n, sz in sized for x in spellings(s))]
    if absent:
        missing.append(p)
        said = []
        for s in absent:
            hit = [n for n, sz in sized if any(n.endswith(x) for x in spellings(s))]
            said.append('%s (attached with 0 bytes: %s)' % (label(s), ', '.join(hit)) if hit else label(s))
        why[p] = ', '.join(said)
    else:
        present.append(p)
print('EXPECTED ' + ' '.join(expected))
print('PRESENT ' + ' '.join(present))
print('MISSING ' + ' '.join(missing))
for p in missing:
    print('WHY %s %s' % (p, why[p]))
# What the refusal needs to be actionable: the suffixes this family declares for the platform, and the
# file names the release actually carries. A naming mismatch and a real gap look identical without both.
print('LOOKFOR ' + ' '.join('%s=%s' % (p, ','.join(label(x) for x in patterns.get(p, []))) for p in missing))
print('HAVE ' + ' '.join(n for n, sz in sized))
PY
)
case "$SET" in
  UNDECLARED*)
    echo "FAIL: no release platform set is declared for the family '$FAMILY' in tools/release/products.json."
    echo "      Add one line there naming the platforms this family's build matrix covers - it is data, not"
    echo "      logic, and this script will not guess it. Nothing was published."
    exit 1 ;;
esac
EXPECTED=$(printf '%s\n' "$SET" | sed -n 's/^EXPECTED //p')
MISSING=$(printf '%s\n' "$SET" | sed -n 's/^MISSING //p')
echo "publish-platforms: $TAG belongs to family '$FAMILY', which builds: $EXPECTED"
if [ -n "$MISSING" ]; then
  echo "publish-platforms: on the release so far, missing: $MISSING"
  printf '%s\n' "$SET" | sed -n 's/^WHY /  /p'
else
  echo "publish-platforms: every platform in that set is on the release"
fi

# A DECLARATION ABOUT A GAP THAT IS NOT THERE IS A WRONG PAGE, NOT A HARMLESS ONE. A dispatcher that says
# mac may be missing, on a release that carries the dmg, would publish a note telling mac users there is no
# build for them. Refused, and named, rather than ignored.
if [ -n "$ALLOW_MISSING" ] && [ -z "$MISSING" ]; then
  echo "REFUSED: the dispatch declared '$ALLOW_MISSING' may be missing and every platform in the family's set is on the release. The note would tell those users there is no build for them. Nothing was published."
  exit 1
fi

DRAFT=$(printf '%s' "$RELEASE" | jq -r '.draft')
if [ "$DRAFT" = "false" ]; then
  echo "publish-platforms: $TAG is already public; nothing to publish"
  exit 0
fi

if [ -n "$MISSING" ]; then
  # A release may go public with a platform absent only when the dispatcher declared that platform missing AND
  # its own block says so. The block is written by annotate-platforms.sh from the same data, so this compares
  # the page against the assets rather than trusting either the caller or the previous step; the declaration is
  # what tells a real gap apart from a naming bug (see the route out, further down).
  BLOCK_MISSING=$(printf '%s' "$RELEASE" | python3 -c '
import json, re, sys
rel = json.load(sys.stdin)
body = rel.get("body") or ""
m = re.search(r"<!-- platform-set:start -->(.*?)<!-- platform-set:end -->", body, re.S)
if not m:
    print("NOBLOCK"); sys.exit(0)
print(" ".join(sorted(re.findall(r"^- \*\*([a-z]+): MISSING\*\*", m.group(1), re.M))))')
  WANT=$(printf '%s' "$MISSING" | tr ' ' '\n' | sed '/^$/d' | sort | tr '\n' ' ' | sed 's/ $//')
  # The two views, side by side, so nobody has to open the page and the asset list to see the disagreement.
  echo "  the platform set on the release says missing: ${BLOCK_MISSING}"
  echo "  the release's own assets say missing:          $MISSING"
  if [ "$BLOCK_MISSING" = "NOBLOCK" ]; then
    echo "WAITING: $TAG is missing $MISSING and its body carries no platform set at all. Nothing was published."
    echo "  Run: tools/release/annotate-platforms.sh $TAG --repo $REPO"
    echo "  A page that carries a platform set may not be public with a leg absent, and one that says nothing may not either."
    exit 3
  fi
  if [ "$BLOCK_MISSING" != "$WANT" ]; then
    echo "WAITING: $TAG's platform set is stale: it says missing: $BLOCK_MISSING, and the assets say missing: $MISSING."
    echo "  Publishing on a stale block would put a page on the release that describes a different release."
    echo "  Run: tools/release/annotate-platforms.sh $TAG --repo $REPO, then this again - the block is"
    echo "  regenerated from the assets by that call, so it is never inherited from an earlier run."
    exit 3
  fi
  # REFUSED, and this used to publish. Until 2026-12-19 a release whose own block said a platform was missing
  # could go public "with that stated", on the reasoning that the page was honest about the gap. It was not
  # honest, it was wrong: on eon-android-v1.12.31 the block said "android: MISSING (apk.sha256 not on the
  # release)" about a release carrying EON-Android-1.12.31.sha256, because the shared suffix list looks for
  # .apk.sha256 and that lane writes .sha256. A page that says a package is missing is not permission to publish
  # it; it is the reason to find out why. So this refuses, and names what it looked for and what it saw.
  # THE ONE ROUTE OUT, AND IT IS A DECLARATION RATHER THAN A SENTENCE ON THE PAGE. --allow-missing names the
  # platform the dispatcher knows it is not building. It publishes only when it names EXACTLY the platforms
  # the assets lack: a declaration that is narrower or wider than the gap is a page that would describe a
  # different release, so it refuses and says which of the two is wrong. Without the flag this is the same
  # refusal it has been since 2026-12-19.
  if [ -n "$ALLOW_MISSING" ]; then
    ALLOW_NORM=$(printf '%s' "$ALLOW_MISSING" | tr ',' ' ' | tr ' ' '\n' | sed '/^$/d' | sort | tr '\n' ' ' | sed 's/ $//')
    echo "  the dispatch declared these platforms may be missing: $ALLOW_NORM"
    if [ "$ALLOW_NORM" != "$WANT" ]; then
      echo "REFUSED: the dispatch declared '$ALLOW_NORM' may be missing and the release's own assets say '$WANT'. A declaration that does not match the gap is not permission to publish it. Nothing was published."
      exit 1
    fi
    echo "PUBLISHING WITH $MISSING DECLARED MISSING: the dispatcher declared exactly the platforms the assets lack, the release's own platform set names them, and its note says so."
  else
  LOOKFOR=$(printf '%s\n' "$SET" | sed -n 's/^LOOKFOR //p')
  HAVE=$(printf '%s\n' "$SET" | sed -n 's/^HAVE //p')
  echo "REFUSED: $TAG is missing $MISSING and its own block says so. Nothing was published."
  echo "  the suffixes declared for $MISSING: $LOOKFOR"
  echo "  the files the release carries:      $HAVE"
  echo "  A naming mismatch and a real gap look the same from here. Fix the declaration in"
  echo "  tools/release/products.json (release_platforms.$FAMILY.assets) or the file the lane writes;"
  echo "  do not publish a page that says a package is missing."
  echo "  If the gap is real and the dispatcher knows it - no mac runner was offered - pass --allow-missing $MISSING"
  echo "  from that dispatch input, and the release publishes saying so."
  exit 1
  fi
fi

if [ "$VERIFY" = "true" ]; then
  echo "publish-platforms: --verify-only, so nothing was written. This run would have published $TAG."
  exit 0
fi

# The flip goes through the guard, not around it. promote-release.sh refuses when publishing this tag
# would move the product backwards - cortex-desktop v5.87.3 was published after v5.87.4 on 2026-12-18 and
# the downloads deploy that followed refused it, stalling a live feed for a product that had done nothing
# wrong - and publishes otherwise. GITHUB_REPOSITORY is set for the child because that is the repository
# promote-release.sh reads when it is not given --repo, and the repository this script was told to publish
# in is the one the guard must check.
if [ "$LATEST" = "true" ]; then
  GITHUB_REPOSITORY="$REPO" bash "$HERE/promote-release.sh" "$TAG" --latest ${ALLOW_MISSING:+--allow-missing "$ALLOW_MISSING"} || exit $?
else
  GITHUB_REPOSITORY="$REPO" bash "$HERE/promote-release.sh" "$TAG" ${ALLOW_MISSING:+--allow-missing "$ALLOW_MISSING"} || exit $?
fi
STATE=$(gh release view "$TAG" --repo "$REPO" --json isDraft --jq '.isDraft')
[ "$STATE" = "false" ] || { echo "FAIL: asked $REPO to publish $TAG and it still answers isDraft=$STATE"; exit 1; }
echo "publish-platforms: published $TAG (isDraft=false)"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo ""
    echo "### publish-platforms: $TAG is public"
    echo ""
    echo "Family \`$FAMILY\` builds: $EXPECTED."
    if [ -n "$MISSING" ]; then
      echo ""
      echo "**Published while missing: $MISSING.** The release's own platform-set block names them, which is the only way an incomplete release is allowed to go public."
    fi
  } >> "$GITHUB_STEP_SUMMARY"
fi

# THE FEED ROW IS A DOWNSTREAM RECORD, NOT A GATE ON THE ASSET. The asset is the thing a person installs, so a
# slow feed writer must never hold a working APK hostage - and it must never be silent either. Measured
# 2026-12-28: MAKTAB 1.0.1 was published at 11:33:28Z and the feed still had no maktab-library/android row
# fourteen minutes later while a generation ran. So: ask the clock, wait a bounded time, then
#   - row present and naming this release  -> say so, done;
#   - row absent after the wait            -> the publish stands, and the run and the release body both say the
#                                             feed had not caught up, with the minute it looked;
#   - row present naming ANOTHER version   -> stop. A feed that is wrong about which build is current is worse
#                                             than a feed that is late.
# The family is read, not string-matched by guesswork: the platform suffix is stripped and the result has to be
# a product in products.json, or the step skips and says what it stripped to.
# THE ROW BELONGS TO THE CHANNEL BUILD. Measured 2026-12-29 in ident-android run 52436349249: the STORE build at
# 2.2.100 refused to publish because ident/android carried 2.2.97, the channel's number - "the feed carries ident
# android-store at a version that is not 2.2.100 ... this stops". Both families map to one product+platform row,
# and the row is what a person downloads from the site, which a store build is not. So a store publish is not
# compared against the row at all; the channel publish keeps the check unchanged.
ROW_OWNER=$(bash "$HERE/feed-row-owner.sh" "$FAMILY") || ROW_OWNER=channel
FEED_TARGET=$(bash "$HERE/feed-target-for-family.sh" "$FAMILY") || FEED_RC_TARGET=$?
FEED_RC_TARGET="${FEED_RC_TARGET:-0}"
if [ "$ROW_OWNER" = "store" ]; then
  echo "feed: skipped - $FAMILY is a store family and the download row belongs to the channel build, so this publish is not compared against it (feed-row-owner.sh says store)"
elif [ "$FEED_RC_TARGET" != "0" ]; then
  echo "feed: skipped - $FEED_TARGET"
else
  FEED_PRODUCT="${FEED_TARGET% *}"
  FEED_PLATFORM="${FEED_TARGET#* }"
  FEED_VERSION="${TAG##*-v}"
  # A WEB PACKAGE'S ROW NAMES THE BUILD IN ITS TAG, NOT ITS VERSION. Measured 2026-12-28 in prism-web-release
  # run 52408419768: the tag is prism-web-v<build>, so the strip above leaves the build id, while the row carries
  # the product version (1.0.157) and names the build only in its tag - a comparison that cannot succeed, and it
  # printed "the route carries 1.0.157 (tag prism-web-v98cb3ca), not 9667d51dc97b" on a publish that was fine.
  # The platform is read from the family, not guessed, so the arm is chosen by it and by nothing else.
  FEED_MATCH=''
  if [ "$FEED_PLATFORM" = "web" ]; then FEED_MATCH='--match-tag'; fi
  echo "feed: $FAMILY -> product $FEED_PRODUCT, platform $FEED_PLATFORM, version $FEED_VERSION${FEED_MATCH:+ (matched by tag)}"
  # THE WAIT IS ON THE RUN THAT DOES THE WORK, NOT ON A CLOCK. MEASURED 2026-12-30, forge-android-v1.0.60:
  # the release published at 00:37:54Z, feed-due was dispatched at 00:37:57Z and finished in 44s, the run that
  # actually writes the document only started at 00:42:53Z, and a poll already sending no-cache and a ?cb=
  # buster still read 1.0.57 at 00:42:39Z. The chain is publish -> feed-due -> downloads-page -> deploy ->
  # visible, and the old 300s was a guess about it that was wrong in both directions. So: dispatch, watch the
  # newest downloads-page run created after this ask to completion, then read the feed ONCE. The 900s here is
  # a stall catcher, not an estimate - it only fires when the run never finishes, and it says so by name.
  # When the read fails after a run that finished, the sentence can say which run and when, which is a fault
  # of ours to look at; "I waited 900 seconds" is not.
  FEED_SINCE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  gh workflow run feed-due.yml --ref main -R "$REPO" >/dev/null 2>&1 \
    && echo "feed: asked feed-due.yml on main to look at the mark" \
    || echo "feed: could not ask feed-due.yml to regenerate (nothing failed here - the publish stands)"
  FEED_RUN=''; FEED_RUN_RC=0
  FEED_RUN=$(GH_TOKEN="${GH_TOKEN:-}" bash "$HERE/wait-for-run.sh" --workflow downloads-page.yml \
    --since "$FEED_SINCE" --ceiling 900 --interval 15 2>/tmp/feed-run.txt) || FEED_RUN_RC=$?
  cat /tmp/feed-run.txt
  if [ "$FEED_RUN_RC" != "0" ]; then
    echo "feed: no feed run finished to wait on, so the feed is read once and whatever it says is what is recorded"
  else
    echo "feed: the run that writes the feed finished: $FEED_RUN"
  fi
  FEED_BOUND=120
  # THE FEED HAS NO "desktop" ROUTE, AND ASKING FOR ONE IS NOT A CHECK. Measured 2027-01-01, run 53167130396:
  # the alhayat-room desktop cut published alhayat-room-desktop-v1.5.352 at 16:51:24Z, then this read
  # /version/alhayat-room/desktop - a route that answers 404 for every product, because the feed's routes are
  # per platform (windows, linux, mac, android, web). The publish had already happened; the run died on a URL
  # that cannot exist, and the caller printed it as "the release stays a draft". So the row is read per
  # platform the release actually carries, and a platform the family's set names but the assets lack is
  # skipped by the same declaration that let the release publish without it (ALLOW_MISSING, checked above).
  if [ "$FEED_PLATFORM" = "desktop" ]; then
    # A GREP WITH NO PATTERN IS AN ERROR, NOT AN EMPTY LIST: when nothing is missing there is nothing to
    # filter, and `grep -vx` with an empty pattern exits 2 and would take the whole publish with it.
    if [ -n "${MISSING:-}" ]; then
      FEED_PLATFORMS=$(printf '%s\n' $EXPECTED | grep -vx "$MISSING" | tr '\n' ' ') || FEED_PLATFORMS="$EXPECTED"
    else
      FEED_PLATFORMS="$EXPECTED"
    fi
    [ -n "${FEED_PLATFORMS// /}" ] || FEED_PLATFORMS="$EXPECTED"
  else
    FEED_PLATFORMS="$FEED_PLATFORM"
  fi
  echo "feed: reading the row for:$FEED_PLATFORMS (each platform the release carries)"
  FEED_BAD=0
  FEED_LATE=''
  for FEED_ONE in $FEED_PLATFORMS; do
    FEED_READ=0
    node "$HERE/feed-carries-cut.mjs" --product "$FEED_PRODUCT" --version "$FEED_VERSION" \
      --platform "$FEED_ONE" ${FEED_MATCH:+"$FEED_MATCH"} --timeout "$FEED_BOUND" --interval 20 > /tmp/feed-check.txt 2>&1 || FEED_READ=$?
    cat /tmp/feed-check.txt
    case "$FEED_READ" in
      0) echo "feed: the feed carries $FEED_PRODUCT $FEED_ONE $FEED_VERSION" ;;
      3) echo "::error title=the feed could not be read::the route for $FEED_PRODUCT $FEED_ONE could not be read at all, so whether the feed carries $FEED_VERSION was not measured - an inability to look is never a pass"
         FEED_BAD=1 ;;
      *) if grep -q 'does not carry it after' /tmp/feed-check.txt; then
           echo "::warning title=Feed had not caught up at publish time::$TAG is published and the feed did not carry $FEED_PRODUCT $FEED_ONE $FEED_VERSION when this run looked. The asset is live; the row is a downstream record and this run does not fail for it."
           FEED_LATE="$FEED_LATE $FEED_ONE"
         else
           echo "::error title=the feed names another build for $FEED_ONE::the route for $FEED_PRODUCT $FEED_ONE was expected to name $FEED_VERSION and did not - what it read is printed above this line. A feed that is wrong about which build is current is worse than a feed that is late, so this stops."
           FEED_BAD=1
         fi ;;
    esac
  done
  if [ "$FEED_BAD" != "0" ]; then
    exit 1
  fi
  if [ -n "$FEED_LATE" ]; then
    LOOKED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    BODY=$(gh release view "$TAG" --repo "$REPO" --json body --jq .body)
    printf '%s\n\nThe feed had not caught up at publish time: this release was public at %s and datum-dl did not yet carry %s%s. The asset above is the published one; the row is a record that follows it.\n' \
      "$BODY" "$LOOKED" "$FEED_PRODUCT" "$FEED_LATE" > /tmp/feed-note.md
    gh release edit "$TAG" --repo "$REPO" --notes-file /tmp/feed-note.md >/dev/null \
      && echo "feed: the release body now says the feed had not caught up at $LOOKED" \
      || echo "feed: the body could not be updated to say the feed had not caught up (the publish stands)"
    # IF, NOT `[ ... ] && {...}`: the last command in the block sets the script's exit status, and a bare test
    # that is false on a runner with no step summary makes a publish that succeeded exit 1.
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
      { echo ""; echo "**Feed had not caught up at publish time** ($LOOKED): $TAG is public and the feed did not yet carry $FEED_PRODUCT$FEED_LATE."; } >> "$GITHUB_STEP_SUMMARY"
    fi
  fi
fi
