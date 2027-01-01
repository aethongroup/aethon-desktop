#!/usr/bin/env bash
# The unblock pair for every platform a release actually carries, from the party that can see the release.
#
# WHY THIS IS A THIRD FILE AND NOT A FOURTH SHAPE. unblock.mjs writes the files, unblock-for-leg.sh puts one
# platform's pair on a release from the leg that built it. A product whose legs create nothing (every product on
# .github/workflows/desktop-release.yml) and a product whose publish job assembles several legs (ALMAHDY, IDENT,
# FORGE, PRISM, REDLINE, MAJLIS) both need the same small decision repeated - which platforms are on this release -
# and that decision written six times is six chances to write it differently. So it is written once, here, and the
# workflows call it. The files and the upload still come from unblock.mjs and unblock-for-leg.sh, unchanged.
#
# THE NAME FOLLOWS THE TAG, THE WORDS FOLLOW THE PRODUCT. unblock-gate.sh reads the product from the tag
# ("maktab-library-desktop-v1.0.1" -> maktab, "alhayat-room-desktop-v1.5.335" -> alhayat) and refuses a release
# whose unblock files do not start with it, while a person wants the product's own name inside the file. So the
# name is derived here exactly as the gate derives it, and the label is passed straight through to the text.
#
# Usage: unblock-for-release.sh <TAG> <VERSION> <LABEL>
# Exit: 0 every platform the release carries has its pair, 1 one did not land, 3 the release could not be read
set -uo pipefail
TAG=${1:-}; VERSION=${2:-}; LABEL=${3:-}
[ -n "$TAG" ] && [ -n "$VERSION" ] || { echo "usage: unblock-for-release.sh <TAG> <VERSION> <LABEL>" >&2; exit 2; }
[ -n "${GITHUB_REPOSITORY:-}" ] || { echo "COULD-NOT-RUN: GITHUB_REPOSITORY is unset, so which release to read is unknown"; exit 3; }

# THE PRODUCT AS THE TAG SPELLS IT - the same two trims unblock-gate.sh does, kept identical on purpose: a second
# derivation is a second answer, and the gate's answer is the one that decides whether a release may publish.
FROM_TAG="${TAG%%-v*}"; FROM_TAG="${FROM_TAG%%-*}"
[ -n "$FROM_TAG" ] || { echo "COULD-NOT-RUN: the tag $TAG names no product, so the files cannot be named after one"; exit 3; }

names=$(gh release view "$TAG" --repo "$GITHUB_REPOSITORY" --json assets -q '.assets[].name' 2>/tmp/unblock-view.err) \
  || { echo "COULD-NOT-RUN: could not read the assets of $TAG, so whether an unblock is needed was not measured: $(head -1 /tmp/unblock-view.err)"; exit 3; }

# A TAG THAT FOLLOWS NO PRODUCT CONVENTION IS THE DEFECT, AND IT IS NAMED HERE RATHER THAN WRITTEN INTO A FILE NAME.
# The test is the tag's SHAPE, not the installer's brand: a product may call its installer anything it likes (the
# DATUM hub's is DATUM-1.1.25-Setup.exe under a correctly-named hub-v1.1.25), so keying on the installer would refuse
# a release the gate accepts. What no product's tag looks like is "ci-build-<runid>" (a handoff family the build jobs
# hand off under) or "v1.1.1" (no product at all), and those are the two shapes that leave the derivation above with
# nothing to name files after.
case "$TAG" in
  *-v[0-9]*) : ;;
  *) echo "REFUSING: the tag $TAG carries no -v<digit>, so it names no product and the unblock files have nothing to be called after. Tag the cut <product>-desktop-v<version>, and this step needs no other change."
     exit 1 ;;
esac
case "$FROM_TAG" in
  *[!0-9.]*) : ;;
  *) echo "REFUSING: the tag $TAG derives the product '$FROM_TAG', which is only digits and dots, so no file name can be built from it. Tag the cut <product>-desktop-v<version>."
     exit 1 ;;
esac

wrote=0; rc=0
for plat in win mac linux; do
  case "$plat" in
    win)   pat='\.exe$' ;;
    mac)   pat='\.dmg$' ;;
    linux) pat='\.(AppImage|deb)$' ;;
  esac
  # A PLATFORM THAT DID NOT SHIP HAS NOTHING TO UNBLOCK. A mac unblock on a release with no dmg tells the gate and
  # a reader that mac is on it, which is the one thing these files must never say.
  if ! printf '%s\n' "$names" | grep -Eq "$pat"; then
    echo "no $plat installer on $TAG, so no $plat unblock is written"
    continue
  fi
  bash "$(dirname "$0")/unblock-for-leg.sh" "$FROM_TAG" "$VERSION" "$plat" "$TAG" "$LABEL" || rc=1
  wrote=$((wrote+1))
done
# NOTHING CARRIED IS NOT A PASS FOR A DESKTOP RELEASE. A desktop publish that carries no installer at all is a
# different defect, and answering 0 here would hide it behind "no unblock needed".
if [ "$wrote" -eq 0 ]; then
  echo "COULD-NOT-RUN: no win, mac or linux installer is on $TAG, so nothing was written - which is not the same as a release that needs none"
  exit 3
fi
[ "$rc" -eq 0 ] || { echo "FAIL: a platform on $TAG does not carry its unblock pair"; exit 1; }
echo "$TAG carries its unblock pair for $wrote platform(s), named $FROM_TAG, reading $LABEL"
