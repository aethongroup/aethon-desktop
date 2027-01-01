#!/usr/bin/env bash
# Put the checksum beside an unblock file that was published without one.
#
# WHY THIS IS SEPARATE FROM THE BACK-FILL. A release that already carries its unblock files cannot go through
# unblock-for-leg.sh: that tool writes the files from the generator and uploads with --clobber, which would rewrite
# bytes a person may already have downloaded. But the windows leg's own check refuses any asset without a sidecar
# ("CORTEX-linux-unblock.sh was published without a checksum, so its download route serves null", 2027-01-01), so a
# published set with no sidecars is a set whose download route serves null. This adds the missing half without
# touching the half that is there.
#
# THE HASH IS TAKEN FROM THE SERVED BYTES, not from a local copy and not from the generator: the asset is downloaded
# from the release and hashed as served, which is the only thing a person's own `sha256sum -c` will compare against.
#
# Usage: backfill-unblock-sidecar.sh [--apply] TAG ASSET...      (repo defaults to $GITHUB_REPOSITORY)
# Exit: 0 every asset has a sidecar, 1 one did not land, 3 something could not be read
set -uo pipefail
APPLY=0
if [ "${1:-}" = "--apply" ]; then APPLY=1; shift; fi
TAG=${1:-}; shift || true
[ -n "$TAG" ] || { echo "usage: backfill-unblock-sidecar.sh [--apply] TAG ASSET..." >&2; exit 2; }
REPO=${GITHUB_REPOSITORY:-}
[ -n "$REPO" ] || { echo "COULD-NOT-RUN: no repo, and GITHUB_REPOSITORY is unset"; exit 3; }
[ "$#" -gt 0 ] || { echo "COULD-NOT-RUN: no assets named, so there is nothing to checksum"; exit 3; }

names=$(gh release view "$TAG" --repo "$REPO" --json assets -q '.assets[].name' 2>/tmp/sc-view.err) \
  || { echo "COULD-NOT-RUN: could not read the assets of $TAG: $(head -1 /tmp/sc-view.err)"; exit 3; }

work=$(mktemp -d); rc=0; added=""
for a in "$@"; do
  if ! printf '%s\n' "$names" | grep -Fxq "$a"; then
    echo "$TAG: SKIPPED: $a is not on this release, so there is nothing to checksum"; continue
  fi
  if printf '%s\n' "$names" | grep -Fxq "$a.sha256"; then
    echo "$TAG: already there: $a.sha256 (left alone)"; continue
  fi
  gh release download "$TAG" --repo "$REPO" --pattern "$a" --dir "$work" >/dev/null 2>&1 \
    || { echo "$TAG: FAIL: could not download $a to hash it"; rc=1; continue; }
  ( cd "$work" && sha256sum "$a" > "$a.sha256" ) || { echo "$TAG: FAIL: could not hash $a"; rc=1; continue; }
  cat "$work/$a.sha256"
  if [ "$APPLY" -eq 0 ]; then
    echo "$TAG: would upload $a.sha256"; added="$added $a.sha256"; continue
  fi
  gh release upload "$TAG" "$work/$a.sha256" --repo "$REPO" >/dev/null 2>&1 \
    || { echo "$TAG: FAIL: $a.sha256 did not upload"; rc=1; continue; }
  added="$added $a.sha256"
done

if [ "$APPLY" -eq 1 ] && [ -n "$added" ]; then
  for i in $(seq 1 12); do
    now=$(gh release view "$TAG" --repo "$REPO" --json assets -q '.assets[].name' 2>/dev/null) || { sleep 5; continue; }
    missing=""
    for n in $added; do printf '%s\n' "$now" | grep -Fxq "$n" || missing="$missing $n"; done
    [ -z "$missing" ] && { echo "$TAG: the sidecars are on the release:$added"; exit "$rc"; }
    sleep 5
  done
  echo "$TAG: FAIL: sidecars still absent 60s after upload:$added"; rc=1
fi
[ "$rc" -eq 0 ] || exit 1
exit 0
