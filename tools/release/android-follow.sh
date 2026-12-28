#!/usr/bin/env bash
# android-follow.sh - the mirror of the desktop lane's android assertion.
#
# WHY THIS EXISTS. desktop-release.yml already refuses to call a version released when a product that
# publishes Android has no .apk on the release (the step "A version is not released until every platform
# it claims has an asset"). Two things were wrong with it, and both were found by counting, not by reading:
#
#   1. It guesses the product's Android lane from two file names, <slug>-android-release.yml and
#      <slug>-android-publish.yml. Six of the seven families that lag cut under other names -
#      ident-android.yml, eon-android-build.yml, forge-android.yml, nur-android.yml,
#      cortex-android-build.yml, prism-build-android.yml, lucid-build-android.yml - so for those six the
#      step printed "no android publisher for <slug>; desktop platforms are all this product claims" and
#      exited 0. The assertion has been silently passing for exactly the products it was written for.
#   2. It runs in the note job, after the release is public, so even when it fires the release stays up
#      with the phone missing. A red note is not a gate.
#
# What this script adds is the other half of the rule: a desktop release that publishes at a version with
# no matching APK either DISPATCHES that product's Android lane for the same version, or writes the gap
# into its own release note the way allow_missing already writes a missing platform. Trigger by default;
# declaring is the explicit opt-out, because the default should be that the phone follows the desktop.
#
# IDEMPOTENCY. The trigger keys on the version and records itself on the desktop release body as
#   <!-- android-follow:version=1.2.3 mode=dispatched run=123 -->
# A second publish of the same desktop version finds that marker and does nothing. The marker is written
# before the dispatch is attempted, so a dispatch that fails half-way cannot be re-fired by a re-publish
# of the same version; the failure is reported and the marker stays, which is the honest state (the gap
# is still there, and a person has to look). A fixture proves the same version dispatches once:
#   tools/release/android-follow.test.sh
#
# USAGE (from a workflow step, after the release is public)
#   tools/release/android-follow.sh --tag <tag> --slug <slug> --version <version> [--mode trigger|declare|off]
#
# Exit codes: 0 nothing to do or done; 3 could not look (a red that names what it could not read);
# 1 a refusal that needs a person.
set -uo pipefail

TAG=""; SLUG=""; VERSION=""; MODE="trigger"; REPO="${GITHUB_REPOSITORY:-}"
WORKFLOWS_DIR="${WORKFLOWS_DIR:-.github/workflows}"
MAP_FILE="${MAP_FILE:-tools/release/android-dispatch.tsv}"

while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="$2"; shift 2;;
    --slug) SLUG="$2"; shift 2;;
    --version) VERSION="$2"; shift 2;;
    --mode) MODE="$2"; shift 2;;
    --repo) REPO="$2"; shift 2;;
    *) echo "FAIL: unknown argument $1"; exit 1;;
  esac
done

for v in TAG SLUG VERSION REPO; do
  if [ -z "${!v}" ]; then echo "FAIL: --$(echo "$v" | tr 'A-Z' 'a-z') is required and was empty"; exit 1; fi
done

case "$MODE" in
  trigger|declare|off) ;;
  *) echo "FAIL: --mode is '$MODE'; it takes trigger, declare or off, and any other value would decide how the phone follows the desktop by accident"; exit 1;;
esac

if [ "$MODE" = "off" ]; then
  echo "android-follow: mode=off, so nothing is dispatched and no gap is declared for $TAG / $VERSION"
  exit 0
fi

# 1. Is the phone already at this version? The tag family is <slug>-android-v<version> for every product
#    that publishes one under its own tag, and the desktop tag carries the same version.
if gh release view "${SLUG}-android-v${VERSION}" --repo "$REPO" >/dev/null 2>&1; then
  echo "android-follow: ${SLUG}-android-v${VERSION} exists, so the phone already carries this version; nothing to do"
  exit 0
fi

# 2. Has this version already been handled? The marker is the idempotency key, not the run list: a run
#    list cannot be read back for its inputs, and a dispatch that is still queued must not be re-fired by
#    a second publish of the same desktop version.
BODY=$(gh release view "$TAG" --repo "$REPO" --json body --jq .body 2>/dev/null) || {
  echo "COULD-NOT-RUN: the body of $TAG could not be read, so whether this version was already handled was not measured"; exit 3; }
MARKER="<!-- android-follow:version=${VERSION}"
if printf '%s' "$BODY" | grep -qF "$MARKER"; then
  echo "android-follow: $TAG already carries a marker for version $VERSION; this publish is a repeat and nothing was dispatched"
  exit 0
fi

# 3. Which lane is this product's Android lane? Declared, not guessed from a file name - guessing is the
#    fault this file exists to correct. A product with no row has no wired lane, and that is stated.
ROW=""
if [ -f "$MAP_FILE" ]; then
  ROW=$(awk -F'\t' -v s="$SLUG" 'BEGIN{IGNORECASE=0} /^#/ {next} $1==s {print; exit}' "$MAP_FILE")
fi

if [ -z "$ROW" ]; then
  echo "android-follow: $SLUG has no row in $MAP_FILE, so no lane is wired to follow the desktop."
  echo "               Declaring the gap rather than pretending a dispatch happened."
  MODE="declare"
else
  WF=$(printf '%s' "$ROW" | cut -f2)
  ARGS=$(printf '%s' "$ROW" | cut -f3)
  KIND=$(printf '%s' "$ROW" | cut -f4)
  STATE=$(printf '%s' "$ROW" | cut -f5)
  if [ ! -f "$WORKFLOWS_DIR/$WF" ]; then
    echo "FAIL: $MAP_FILE sends $SLUG to $WF, and that workflow is not in $WORKFLOWS_DIR. A mapping to a file that does not exist is worse than no mapping, because it reads as wired."
    exit 1
  fi
  if [ "$KIND" = "chain" ]; then
    echo "android-follow: $SLUG's Android lane is a chain ($WF builds, a second workflow publishes with the build's run id), so it cannot be triggered in one dispatch."
    echo "               Declaring the gap; dispatch the chain by hand."
    MODE="declare"
  fi
  # A row that has not been proven to dispatch is not a wiring, it is an intention. Firing it would trade
  # a visible gap for a red dispatch nobody asked for, so an unverified row declares instead and says why.
  if [ "${STATE:-unverified}" != "verified" ]; then
    echo "android-follow: $SLUG's lane ($WF) is mapped but not yet proven to dispatch from here; declaring rather than firing it blind."
    MODE="declare"
  fi
  # A lane that wants an input this script cannot derive is not a lane this script can fire. Most of them
  # want a version_code or a payload tag, and neither falls out of the version: ident wants vc_store and
  # vc_full, eon wants expect_stamp, nur wants version_code, prism wants payload_tag and repackage. An empty
  # args column says so, and the gap is declared instead of a dispatch built on a guessed number.
  if [ -z "$ARGS" ] && [ "$KIND" != "chain" ]; then
    echo "android-follow: $SLUG's lane ($WF) needs an input this script cannot derive (a version code, a payload tag or a stamp), so it is not wired for automatic dispatch."
    MODE="declare"
  fi
fi

# 4a. Declare. One line, in the same shape allow_missing uses: platform, the version it stays on, and why.
if [ "$MODE" = "declare" ]; then
  STAYS=$(gh release list --repo "$REPO" --limit 200 --json tagName --jq "[.[] | select(.tagName | startswith(\"${SLUG}-android-v\"))] | .[0].tagName // empty" 2>/dev/null || true)
  STAYS_V="${STAYS##*-android-v}"
  [ -z "$STAYS_V" ] && STAYS_V="nothing published"
  NOTE="- **android: NOT CUT** (staying on ${STAYS_V}) - this release did not cut the phone app: the desktop moved to ${VERSION} and no ${SLUG}-android-v${VERSION} was published. The phone follows the desktop by a dispatch of its own lane, or it stays where it is and says so here."
  NEWBODY=$(printf '%s\n\n%s\n%s mode=declared -->' "$BODY" "$NOTE" "$MARKER")
  gh release edit "$TAG" --repo "$REPO" --notes "$NEWBODY" >/dev/null || {
    echo "COULD-NOT-RUN: the note could not be written to $TAG; the gap is real and is not recorded anywhere"; exit 3; }
  echo "android-follow: declared the gap on $TAG (android staying on $STAYS_V)"
  exit 0
fi

# 4b. Trigger. The marker goes on the release FIRST, so a dispatch that dies after this point cannot be
#     re-fired by another publish of the same version - it has to be looked at.
ARGS_EXPANDED=$(printf '%s' "$ARGS" | sed "s/{{version}}/${VERSION}/g")
NEWBODY=$(printf '%s\n\n%s mode=dispatched -->' "$BODY" "$MARKER")
gh release edit "$TAG" --repo "$REPO" --notes "$NEWBODY" >/dev/null || {
  echo "COULD-NOT-RUN: the marker could not be written to $TAG, so a dispatch now could fire twice on a re-publish; nothing was dispatched"; exit 3; }

# shellcheck disable=SC2086
gh workflow run "$WF" --repo "$REPO" --ref main $ARGS_EXPANDED || {
  echo "FAIL: $WF was not dispatched for $VERSION. The marker is on $TAG so this version will not be re-fired automatically; dispatch it by hand."; exit 1; }
echo "android-follow: dispatched $WF for $VERSION (args: $ARGS_EXPANDED)"
exit 0
