#!/usr/bin/env bash
# Put the unblock pair beside the installer of releases that are already published, without touching anything else.
#
# WHY THIS EXISTS. His rule, 2026-12-27: every computer app ships with an unblock made for it. Fourteen published
# desktop installers carry none, so the person who downloads one today meets SmartScreen, Gatekeeper or an AppImage
# with no execute bit and nothing to run. The leg step (unblock-for-leg.sh, wired into a product's own cut) only
# helps the NEXT cut; this is the half that helps the release a person is downloading now.
#
# WHAT IT DOES NOT DO, because these are the ways this could go wrong:
#   - it does not re-cut, rebuild or move a version: the files are generated for the version the release carries;
#   - it does not touch an existing asset: unblock-for-leg.sh uploads a file only when the release does not already
#     have it, and every upload carries the .sha256 sidecar written from the bytes that were just generated;
#   - it does not trust its own upload: the tool reads the asset list back and refuses when a file is not there.
#
# ONE PLATFORM AT A TIME, AND ONLY THE ONES THAT SHIPPED. A release with no dmg gets no mac pair - a mac unblock on a
# release with no mac installer tells the gate and the reader that mac is on it.
#
# Usage: backfill-unblock.sh [--apply] [rows.tsv]
#   no --apply  reads every release and prints what is missing, uploading nothing
# Exit: 0 every row is complete, 1 something did not land, 3 something could not be read (never a pass)
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
APPLY=0
ROWS=""
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    -*) echo "backfill-unblock: unknown argument $a" >&2; exit 64 ;;
    *) ROWS="$a" ;;
  esac
done
[ -n "$ROWS" ] || ROWS="$HERE/backfill-unblock.tsv"
[ -f "$ROWS" ] || { echo "COULD-NOT-RUN: no rows file at $ROWS"; exit 3; }

failed=0; unread=0; done_=0
while IFS=$'\t' read -r repo tag version product label; do
  case "${repo:-}" in ''|'#'*) continue ;; esac
  names=$(gh release view "$tag" --repo "$repo" --json assets -q '.assets[].name' 2>/tmp/bf-view.err) \
    || { echo "$tag: COULD-NOT-RUN: could not read its assets ($(head -1 /tmp/bf-view.err))"; unread=$((unread+1)); continue; }
  plan=""
  for plat in win mac linux; do
    case "$plat" in
      win)   pat='\.exe$' ;;
      mac)   pat='\.dmg$' ;;
      linux) pat='\.(AppImage|deb)$' ;;
    esac
    printf '%s\n' "$names" | grep -Eq "$pat" && plan="$plan $plat"
  done
  if [ -z "$plan" ]; then
    echo "$tag: SKIPPED: carries no desktop installer, so there is no unblock to write beside one"
    continue
  fi
  have=""; want=""
  for plat in $plan; do
    for f in "$product-$plat-unblock.txt" "$product-$plat-unblock.cmd" "$product-$plat-unblock.sh" "$product-$plat-unblock.command"; do
      case "$f" in *"-$plat-"*) : ;; *) continue ;; esac
      want="$want $f"
      printf '%s\n' "$names" | grep -qixF "$f" && have="$have $f"
    done
  done
  if [ "$APPLY" -eq 0 ]; then
    echo "$tag ($product $version, $repo): platforms$plan; on the release now:$have"
    done_=$((done_+1)); continue
  fi
  ok=1
  for plat in $plan; do
    out=$(GITHUB_REPOSITORY="$repo" bash "$HERE/unblock-for-leg.sh" "$product" "$version" "$plat" "$tag" "$label" 2>&1)
    rc=$?
    printf '%s\n' "$out" | sed "s/^/  $tag [$plat] /" | tail -4
    case "$rc" in
      0) : ;;
      3) unread=$((unread+1)); ok=0 ;;
      *) failed=$((failed+1)); ok=0 ;;
    esac
  done
  [ "$ok" -eq 1 ] && done_=$((done_+1))
done < "$ROWS"

echo "backfill: $done_ complete, $failed failed, $unread could not be read$([ "$APPLY" -eq 0 ] && echo ' (dry run: nothing was uploaded)')"
[ "$failed" -eq 0 ] || exit 1
[ "$unread" -eq 0 ] || exit 3
exit 0
