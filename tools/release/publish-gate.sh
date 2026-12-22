#!/usr/bin/env bash
# Publish a draft release ONLY when every leg's artifact is in it and every artifact's identity file
# names the version and the build this release claims.
#
# Why this is a script and not a step inside each lane: publishing is not a step, it is a permission, and
# until now every leg held it. The first leg to finish its own wait published the release, so a release
# could go public while another platform's asset was missing or, worse, while the asset present was built
# from a different tree. LUCID 1.10.72 went public from two separate legs on 17 December; the 1.10.5 shape
# on 10 December published a release carrying dmgs only, and Windows kept serving 1.9.97 for a day.
#
# This script is the single holder of that permission. It asserts, in this order, and refuses at the first
# thing that is not true:
#   1. the tag exists and is still a draft          (a published release is not ours to touch)
#   2. every expected container has an asset        (named in the refusal, in the caller's words)
#   3. every container's build-identity file exists (no identity, no publish)
#   4. its version is this release's version
#   5. its container is the container it sits under
#   6. every container names the same build and the same source commit
# Only then does it set draft=false. Every refusal leaves the release a draft, which is the safe
# direction: a draft is invisible, a half-served release is not.
#
# Usage:
#   publish-gate.sh --tag TAG --version V --expect FILE [--apply] [--json]
# --expect is a JSON array: [{"container":"windows","asset":"LUCID.Setup.1.10.73.exe",
#                             "identity":"build-identity-win.json"}, ...]
# Without --apply it measures and prints the verdict; nothing is published. With --apply it publishes only
# on a pass. Both endings print one line per container and a final verdict line.
#
# WHICH CONTRACT THIS FILE SERVES, said here so the next person does not bend the other one. This gate is for
# the families whose lanes write build-identity-<container>.json and whose caller can name each container's
# exact asset: it asserts identity, not just presence, and it needs an expectations file written by a caller
# that runs after every leg. It is NOT the fleet's publisher. tools/release/publish-platforms.sh is, and it is
# the one to reach for first: it takes the tag positionally, reads the platforms and file suffixes the family
# declares in tools/release/products.json, checks that each platform's files carry bytes, and carries the
# version-forward guard. On 2026-12-18 CORTEX desktop was moved from here to that script: no CORTEX desk leg
# writes an identity file, and cortex-desk-publish.yml passed three positional arguments to a gate that takes
# --tag/--version/--expect, so the call exited 64 every time and that family's desktop had never been published.
# If a family has no identity files, it belongs on publish-platforms.sh, not here.
set -u
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh jq python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

TAG=""; VERSION=""; EXPECT=""; APPLY=0; JSON=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="$2"; shift 2;;
    --version) VERSION="$2"; shift 2;;
    --expect) EXPECT="$2"; shift 2;;
    --apply) APPLY=1; shift;;
    --json) JSON=1; shift;;
    *) echo "publish-gate: unknown argument $1" >&2; exit 64;;
  esac
done
[ -n "$TAG" ] && [ -n "$VERSION" ] && [ -n "$EXPECT" ] || { echo "publish-gate: --tag, --version and --expect are required" >&2; exit 64; }
[ -f "$EXPECT" ] || { echo "publish-gate: no expectations file at $EXPECT" >&2; exit 64; }

WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
fail() { echo "REFUSED: $*"; echo "VERDICT: draft left as it is, nothing published"; exit 1; }
cant() { echo "COULD-NOT-RUN: $*"; echo "VERDICT: draft left as it is, nothing published"; exit 3; }

# WHETHER THESE PLATFORMS MUST SHIP TOGETHER IS DATA, NOT A WORKFLOW'S OPINION. products.json says it per tag
# family, and a family declared "together" is refused unless the assertions cover every platform that family
# declares. Without that a caller can assert two legs of a four-leg family and the gate would publish the two -
# the shape that put 1.10.66 live with mac and windows and no linux.
PRODUCTS="$(dirname "$0")/products.json"
FAMILY="${TAG%%-v*}"
MODE=""; DECLARED=""
if [ -f "$PRODUCTS" ]; then
  FAM=$(python3 "$(dirname "$0")/publish-gate-family.py" "$PRODUCTS" "$FAMILY" 2>/dev/null)
  case "$FAM" in
    ""|undeclared) cant "$FAMILY is not declared in products.json's release_platforms, so which platforms this release must carry cannot be read. A missing declaration is not a licence to guess, and it is not a broken release either." ;;
  esac
  MODE=${FAM%% *}; DECLARED=${FAM#* }
  if [ "$MODE" = "together" ] && [ -n "$DECLARED" ]; then
    HAVE=$(jq -r '.[].container' "$EXPECT" | sort -u)
    for want in $DECLARED; do
      printf '%s\n' "$HAVE" | grep -qx "$want" || fail "$FAMILY ships every platform together, and this release asserts only: $(printf '%s ' $HAVE). $want is missing from the assertions, so publishing now would serve a version of this product that does not exist on $want."
    done
    echo "family $FAMILY ships together: every declared platform ($DECLARED) is being asserted"
  else
    echo "family $FAMILY ships alone: no platform is required beside the ones asserted"
  fi
fi

# 1. the release, and whether it is still ours to publish
gh release view "$TAG" --json isDraft,assets,tagName > "$WORK/release.json" 2>"$WORK/view.err" \
  || cant "the tag $TAG could not be read: $(tr -d '\n' < "$WORK/view.err")"
# `// ""` would read a published release's false as empty and turn it into "cannot tell", so the flag is
# stringified instead of defaulted: false is a value, not an absence.
IS_DRAFT=$(jq -r '.isDraft | tostring' "$WORK/release.json" 2>/dev/null)
# An unreadable flag is not a public release. Reporting it as one would be the gate inventing the most
# comfortable reason to stop, which is the shape of every refusal that later turns out to be a measurement
# failure: the run says "already public" and nobody looks again.
case "$IS_DRAFT" in
  true) ;;
  false) fail "$TAG is already public. A published release may be in someone's hands; this gate does not touch one.";;
  *) cant "$TAG answered without an isDraft flag, so this gate cannot tell a draft from a published release.";;
esac
jq -r '.assets[].name' "$WORK/release.json" | sort > "$WORK/assets.txt"

N=$(jq 'length' "$EXPECT")
i=0; BAD=0; IDENT_VERSION=""; IDENT_BUILD=""; IDENT_COMMIT=""
while [ "$i" -lt "$N" ]; do
  C=$(jq -r ".[$i].container" "$EXPECT")
  A=$(jq -r ".[$i].asset" "$EXPECT")
  I=$(jq -r ".[$i].identity" "$EXPECT")
  i=$((i+1))

  # 2. the artifact itself
  if ! grep -qxF "$A" "$WORK/assets.txt"; then
    echo "$C: NO ARTIFACT - $TAG carries no asset named $A"
    BAD=$((BAD+1)); continue
  fi

  # 3. its identity file, downloaded from the release rather than read from the build that made it
  if ! grep -qxF "$I" "$WORK/assets.txt"; then
    echo "$C: NO IDENTITY - $TAG carries no $I, so $A does not say which tree it came from"
    BAD=$((BAD+1)); continue
  fi
  rm -rf "$WORK/$C"; mkdir -p "$WORK/$C"
  gh release download "$TAG" --pattern "$I" --dir "$WORK/$C" >/dev/null 2>&1 \
    || cant "$C: $I is listed on $TAG but could not be downloaded"
  F="$WORK/$C/$I"
  [ -s "$F" ] || cant "$C: $I downloaded empty"
  jq -e . "$F" >/dev/null 2>&1 || fail "$C: $I is not JSON, so the artifact carries no readable identity"

  IV=$(jq -r '.version // ""' "$F")
  IC=$(jq -r '.container // ""' "$F")
  IB=$(jq -r '.build // ""' "$F")
  IS=$(jq -r '.source_commit // ""' "$F")

  # 4. the version it names is the version this release publishes under
  [ "$IV" = "$VERSION" ] || { echo "$C: WRONG VERSION - $I says version '$IV', the release is $VERSION"; BAD=$((BAD+1)); continue; }
  # 5. the container it names is the container it sits under
  ICW=$(jq -r ".[$((i-1))].identity_container // .[$((i-1))].container" "$EXPECT")
  [ -z "$IC" ] || [ "$IC" = "$ICW" ] || { echo "$C: WRONG CONTAINER - $I says container '$IC', this leg is '$ICW'"; BAD=$((BAD+1)); continue; }
  # 6. and one build, one source commit, across every leg
  [ -n "$IB" ] || { echo "$C: NO BUILD - $I names no build"; BAD=$((BAD+1)); continue; }
  [ -n "$IS" ] || { echo "$C: NO SOURCE - $I names no source commit"; BAD=$((BAD+1)); continue; }
  if [ -z "$IDENT_BUILD" ]; then IDENT_VERSION="$IV"; IDENT_BUILD="$IB"; IDENT_COMMIT="$IS"
  else
    [ "$IB" = "$IDENT_BUILD" ] || { echo "$C: DIFFERENT BUILD - $I names $IB, another leg names $IDENT_BUILD"; BAD=$((BAD+1)); continue; }
    [ "$IS" = "$IDENT_COMMIT" ] || { echo "$C: DIFFERENT SOURCE - $I names $IS, another leg names $IDENT_COMMIT"; BAD=$((BAD+1)); continue; }
  fi
  # A web container's asset is not installable just because it is present. A zip whose tree is rooted one
  # directory down serves nothing, and on 17 December forge web published exactly that: version.json and
  # index.html both under public/, so the feed's reader found no version.json at the root, refused the
  # release, and the row stayed on the previous one. The refusal was right and the release was wrong. So a
  # web payload is opened here, before it can be made public, and asserted twice: the file the host serves
  # (index.html) and the file that says what it is (version.json) must both be at the root, and version.json
  # must name this release's product, version and build.
  if [ "$(jq -r ".[$((i-1))].payload // empty" "$EXPECT")" = "web" ]; then
    PROD=$(jq -r ".[$((i-1))].product // empty" "$EXPECT")
    rm -rf "$WORK/$C/payload"; mkdir -p "$WORK/$C/payload"
    gh release download "$TAG" --pattern "$A" --dir "$WORK/$C/payload" >/dev/null 2>&1 \
      || cant "$C: $A is listed on $TAG but could not be downloaded"
    PV=$(python3 "$(dirname "$0")/publish-gate-payload.py" "$WORK/$C/payload/$A" "$VERSION" "$PROD" "$IB" 2>&1)
    case "$PV" in
      ok*) : ;;
      *) echo "$C: NOT SERVABLE - $A: $PV"; BAD=$((BAD+1)); continue;;
    esac
  fi
  echo "$C: ok - $A, $I names $IV $IB $IS"
done

[ "$BAD" -eq 0 ] || fail "$BAD of $N containers did not hold. A release published now would serve those routes from whatever was there before."

echo "ALL $N CONTAINERS HOLD: $VERSION build $IDENT_BUILD from $IDENT_COMMIT"

# THE PLATFORM SET IS DERIVED HERE, BY THE ONE PARTY THAT HAS SEEN EVERY LEG. It is written after the assertions
# rather than before them, so it cannot describe a release that does not exist.
if [ "$APPLY" -eq 1 ]; then
  gh release view "$TAG" --json body -q .body > "$WORK/body.txt" 2>/dev/null || : > "$WORK/body.txt"
  PLAT=$(jq -r '[.[].container] | join(", ")' "$EXPECT")
  python3 "$(dirname "$0")/publish-gate-body.py" "$WORK/body.txt" "$PLAT" "$VERSION" \
    || cant "the platform set could not be written into the body, so nothing was published"
  gh release edit "$TAG" --notes-file "$WORK/body.txt" >/dev/null \
    || cant "$TAG's body could not be written, so the platform set this gate derived is not on the release and nothing was published"
  echo "the platform set on $TAG now says what was asserted: $PLAT, all at $VERSION"
fi
if [ "$APPLY" -eq 0 ]; then echo "VERDICT: every check passed, nothing published (no --apply)"; exit 0; fi
# The flip goes through the version-forward guard rather than around it: publishing a tag older than the
# newest public release of its product stalls the downloads deploy, which is what cortex v5.87.3 did on
# 2026-12-18. A refusal leaves the release a draft, which is the safe side of every check in this file.
bash "$(dirname "$0")/promote-release.sh" "$TAG" || fail "the version-forward guard refused $TAG, or the release edit failed; $TAG is still a draft"
# Read the field with jq rather than gh's own --jq so the readback does not depend on the flag: this is
# the one check that decides whether the gate says PUBLISHED, and it must read the same way everywhere.
NOW=$(gh release view "$TAG" --json isDraft 2>/dev/null | jq -r '.isDraft | tostring' 2>/dev/null || echo unknown)
[ "$NOW" = "false" ] || fail "the edit returned but $TAG still reads isDraft=$NOW"
echo "PUBLISHED: $TAG is public with all $N containers asserted"
