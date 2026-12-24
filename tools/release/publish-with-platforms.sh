#!/usr/bin/env bash
# Publish a release the way this repo has decided a release may be published.
#
# WHY THIS EXISTS. On 2026-12-24 PRISM's desktop lane uploaded every asset, called promote-release.sh, and was
# told: "prism-desktop-v1.0.156 is missing mac and its body carries no platform set at all. Nothing was
# published." The refusal printed the fix - run tools/release/annotate-platforms.sh - and a person ran it by
# hand, then passed --allow-missing mac, then promoted again. That works once. A publish path whose missing
# step is discovered by a refusal and performed by hand is a step that will be missed again the next time a
# leg does not build, and the next person will read the refusal as a verdict on the release.
#
# So the two things a publisher owes the gate are here, in one place, for every lane that publishes:
#   1. the platform set is written onto the release from its own assets, before the gate reads it;
#   2. a platform the dispatcher knows is absent is declared, in the gate's own terms (--allow-missing), and
#      the reason is written on the body in a marked block that is replaced rather than appended - so a re-run
#      cannot grow a pile of them, and a reader sees an absence with a reason rather than a footnote.
# The gate keeps its refusal. It is the backstop, not the procedure.
#
# usage:
#   publish-with-platforms.sh <tag> [--repo OWNER/NAME] [--allow-missing PLATFORM]...
#                                [--reason "sentence"] [--promote-flag "..." ]...
#
# --reason is the sentence written beside a declared absence. Without it the default names the runner wall,
# which is the case that actually happens here: a platform job is dispatched and no runner is offered for it.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)

TAG=""
REPO=""
REASON=""
MISSING=()
EXTRA=()
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --allow-missing) MISSING+=("$2"); shift 2 ;;
    --reason) REASON="$2"; shift 2 ;;
    --promote-flag) EXTRA+=("$2"); shift 2 ;;
    -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
    *) [ -z "$TAG" ] || { echo "usage: publish-with-platforms.sh <tag> [--repo OWNER/NAME] [--allow-missing PLATFORM]... [--reason SENTENCE]"; exit 2; }; TAG="$1"; shift ;;
  esac
done
[ -n "$TAG" ] || { echo "usage: publish-with-platforms.sh <tag> [--repo OWNER/NAME] [--allow-missing PLATFORM]... [--reason SENTENCE]"; exit 2; }
# --repo is passed only when it was given. The inverted form of this line passed --repo "" and the api wrapper
# refused it by name - "api-flags.sh does not know how to pass '' to gh api" - which is the repo's own guard
# doing its job on a mistake of mine, and the reason that guard exists.
REPOARG=()
[ -z "$REPO" ] || REPOARG=(--repo "$REPO")

# 1. THE PLATFORM SET, FROM THE RELEASE'S OWN ASSETS, BEFORE ANYTHING DECIDES ANYTHING.
bash "$HERE/annotate-platforms.sh" "$TAG" "${REPOARG[@]}"

# 2. A DECLARED ABSENCE IS DECLARED ON THE BODY, NOT ONLY IN THE DISPATCH.
if [ "${#MISSING[@]}" -gt 0 ]; then
  if [ -z "$REASON" ]; then
    REASON="the $(printf '%s' "${MISSING[*]}") job was dispatched and no runner was offered for it, so this release carries the platforms whose jobs did run. The routes for the absent platform keep answering the previous release until a build for it is published."
  fi
  gh release view "$TAG" "${REPOARG[@]}" --json body -q .body > /tmp/publish-body.md
  PLATFORMS="${MISSING[*]}" REASON="$REASON" python3 - <<'PY'
import os, re
body = open('/tmp/publish-body.md', encoding='utf-8').read()
plats = os.environ['PLATFORMS'].split()
reason = os.environ['REASON']
for p in plats:
    start = '<!-- %s-missing:start -->' % p
    end = '<!-- %s-missing:end -->' % p
    block = start + '\n' + p + ' is declared missing, and the reason is: ' + reason + '\n' + end
    if start in body:
        body = re.sub(re.escape(start) + r'.*?' + re.escape(end), lambda m: block, body, flags=re.S)
    else:
        body = body.rstrip() + '\n\n' + block + '\n'
open('/tmp/publish-body.md', 'w', encoding='utf-8').write(body)
PY
  gh release edit "$TAG" "${REPOARG[@]}" --notes-file /tmp/publish-body.md >/dev/null
  echo "declared missing on the body: ${MISSING[*]} - and why"
fi

# 3. THE GATE DECIDES. Its refusal is the backstop and this script never goes around it: --allow-missing is
#    passed only for the platforms the dispatcher named, and the gate re-checks that the assets really lack
#    exactly those and that the body says so.
# THE ARGUMENT LIST IS BUILT, NOT INTERPOLATED. `${ARR[@]:-}` expands to one EMPTY argument when the array is
# empty, not to nothing, so the first version of this line handed the promote an empty extra flag and the gate's
# own wrapper refused it - "api-flags.sh does not know how to pass '' to gh api" - on a release that was already
# public. That refusal looked like a bug in the gate; it was a bug here, and an empty string is exactly the kind
# of argument that turns into a mystery in someone else's error message.
# A LANE'S OWN OUTPUTS SURVIVE THIS CALL. promote-release.sh writes its step outputs straight to
# ${GITHUB_OUTPUT:-/dev/null} rather than to stdout, and capturing stdout here does not touch that file, so a
# caller that reads e.g. steps.promote.outputs.feed_dispatch still gets it. That is what makes converting the
# android lanes mechanical rather than risky: the door check keeps reading a value that is still written, instead
# of passing because a value stopped being written at all.
PROMOTE_ARGS=("$TAG")
[ -z "$REPO" ] || PROMOTE_ARGS+=(--repo "$REPO")
PROMOTE_ARGS+=(--draft=false)
for p in ${MISSING[@]+"${MISSING[@]}"}; do PROMOTE_ARGS+=(--allow-missing "$p"); done
for f in ${EXTRA[@]+"${EXTRA[@]}"}; do PROMOTE_ARGS+=("$f"); done
PROMOTE_OUT=$(bash "$HERE/promote-release.sh" "${PROMOTE_ARGS[@]}" 2>&1) && PROMOTE_RC=0 || PROMOTE_RC=$?
printf '%s\n' "$PROMOTE_OUT"
if [ "$PROMOTE_RC" != "0" ]; then
  # ALREADY PUBLIC IS NOT A REFUSAL ABOUT THIS RELEASE. Re-running a publisher on a release that is already
  # public is what a retried step does, and the gate says so in its own words - "is already public; nothing to
  # publish" - and then trips over its own api wrapper on the already-public path. That trip is recorded here
  # rather than papered over: the release's own state is read back below, and that is what decides.
  case "$PROMOTE_OUT" in
    *"is already public"*) echo "NOTE: the gate says this release is already public, so there was nothing to publish; its state is read back below rather than trusted from this line" ;;
    *) echo "FAIL: the promote refused $TAG - its own line above says why. This script does not publish around it."; exit 1 ;;
  esac
fi

# 4. PUBLISHED IS READ BACK, NOT ASSUMED: gh release view resolves a tag through an endpoint that 404s on
#    drafts, so the draft flag is read from the release id the promote just published.
SLUG=${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}
RELID=$(gh api "repos/$SLUG/releases/tags/$TAG" --jq .id)
DRAFT=$(gh api "repos/$SLUG/releases/$RELID" --jq .draft)
[ "$DRAFT" = "false" ] || { echo "FAIL: the promote returned and $TAG still reads draft=$DRAFT (release $RELID)"; exit 1; }
echo "PUBLISHED: $TAG is public (release $RELID)$( [ "${#MISSING[@]}" -gt 0 ] && echo ", with ${MISSING[*]} declared missing on its body" )"
