#!/usr/bin/env bash
# Which shipped installers ask /version/<product>/win - the short spelling - and which were never opened.
#
# WHY THIS EXISTS. /version/<product>/win is 404 on datum-dl.pages.dev and 200 on the Worker. The redirect
# that would make it work everywhere is kept until it is proved dead, and it can only be proved dead from
# the bytes inside released installers: the updaters in this tree are today's code, not the code on people's
# machines. So this opens the oldest supported release of each product and reads the path its updater asks.
#
# THREE STATES, AND A PRODUCT MAY NEVER BECOME "CLEAN" BY ACCIDENT:
#   READ-CLEAN     the packaged updater was read and asks /version/<product>/<long os token>
#   READ-SHORT     the packaged updater was read and asks /version/<product>/win - the alias is load-bearing
#   NOT-READ       the installer could not be opened, with the builder and the step that stopped it
# A string search over a compressed payload returns nothing, and nothing is not a pass: an installer that
# could not be unpacked is NOT-READ, never READ-CLEAN.
#
# usage: bash tools/release/win-alias-sweep.sh [product...]
# exit: 0 the sweep ran (whatever it found), 3 it could not run at all.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
PRODUCTS=("$@")
[ ${#PRODUCTS[@]} -gt 0 ] || PRODUCTS=(prism cortex forge sentrix lucid redline orion eon)
REPO=${REPO:-aethongroup/aethon-desktop}
W=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$W"' EXIT
clean=0; short=0; unread=0
printf '%-10s %-9s %s\n' PRODUCT STATE DETAIL
for p in "${PRODUCTS[@]}"; do
  # The oldest published release of this product's desktop line, by tag prefix.
  tag=$(gh api "repos/$REPO/releases?per_page=100" --paginate \
        --jq "[.[]|select(.draft==false and (.tag_name|startswith(\"$p-desktop-v\")))]|sort_by(.published_at)|.[0].tag_name" 2>/dev/null)
  if [ -z "$tag" ] || [ "$tag" = "null" ]; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "no published $p-desktop-v* release in $REPO"; unread=$((unread+1)); continue
  fi
  asset=$(gh api "repos/$REPO/releases/tags/$tag" --jq '.assets[]|select(.name|test("\\.exe$"))|.name' 2>/dev/null | head -1)
  if [ -z "$asset" ]; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag carries no .exe, so there is no Windows package to open"; unread=$((unread+1)); continue
  fi
  mkdir -p "$W/$p"
  if ! gh release download "$tag" --repo "$REPO" -p "$asset" -D "$W/$p" --clobber >/dev/null 2>&1; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag/$asset could not be downloaded"; unread=$((unread+1)); continue
  fi
  exe="$W/$p/$asset"
  # NSIS + 7z: the installer carries app-64.7z, which carries resources/app.asar. Any step that does not
  # produce an asar stops here as NOT-READ, naming the step.
  step="7z x (outer)"
  if ! 7z x -y -o"$W/$p/x" "$exe" >/dev/null 2>&1; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag/$asset: $step failed"; unread=$((unread+1)); continue
  fi
  inner=$(find "$W/$p/x" -name '*.7z' | head -1)
  if [ -z "$inner" ]; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag/$asset: no app-*.7z inside, so this is not the NSIS+7z builder and 7z cannot go further"; unread=$((unread+1)); continue
  fi
  step="7z x (inner app-*.7z)"
  if ! 7z x -y -o"$W/$p/inner" "$inner" >/dev/null 2>&1; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag/$asset: $step failed"; unread=$((unread+1)); continue
  fi
  asar=$(find "$W/$p/inner" -name 'app.asar' | head -1)
  if [ -z "$asar" ]; then
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag/$asset: no app.asar after unpacking, so the app files cannot be read"; unread=$((unread+1)); continue
  fi
  step="reading the asar"
  # The asar's file table is JSON at a fixed offset; the packaged files are stored, not compressed, so the
  # JS text is readable with strings once the asar is present.
  txt="$W/$p/asar-strings.txt"
  strings -n 8 "$asar" > "$txt" 2>/dev/null || cp "$asar" "$txt"
  if grep -qE "/version/['\"]?\s*\+\s*[A-Za-z_]+" "$txt" || grep -q "/version/" "$txt"; then
    if grep -qE "/version/[^\"']{0,24}/win\b" "$txt"; then
      printf '%-10s %-9s %s\n' "$p" READ-SHORT "$tag/$asset asks the short spelling - the alias is load-bearing for this build"; short=$((short+1))
    else
      printf '%-10s %-9s %s\n' "$p" READ-CLEAN "$tag/$asset asks the long spelling (no /win in the packaged updater)"; clean=$((clean+1))
    fi
  else
    printf '%-10s %-9s %s\n' "$p" NOT-READ "$tag/$asset: no /version/ path found in the packaged files, so this cannot say which spelling it asks"; unread=$((unread+1))
  fi
done
echo
echo "summary: read-clean=$clean read-short=$short not-read=$unread of ${#PRODUCTS[@]} product(s)"
echo "a NOT-READ product is not a clean one: it means the installer could not be opened, and the detail names the builder step that stopped it."
