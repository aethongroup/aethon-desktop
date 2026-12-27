#!/bin/sh
# Is this deploy allowed to publish, given the hold and the two versions that matter?
#
# A hold is a line in tools/release/almahdy-hold.json naming a version. Until 2026-12-21 it was read as a switch:
# any entry meant "publish nothing", and no entry meant "publish". That bought no standstill - the entry had to be
# cleared for every deploy, so a hold could never be the thing that stops a store moving, and an entry naming a
# version nobody was cutting against swallowed a deploy in silence (run 50819103718: an entry naming 1.0.42, a tree
# at 1.0.42, green, published nothing).
#
# A hold is a TARGET now. Three versions decide it:
#   hold   - the version the store is meant to stand on
#   tree   - the version this tree would publish
#   served - the version the destination serves right now
#
#   served == hold            -> already standing still; publish nothing
#   tree   == hold            -> the one move; publish
#   otherwise                 -> the hold names a version nobody is cutting; publish nothing, and say so
#
# Usage:
#   almahdy-hold-gate.sh --holds FILE --tree VERSION_JSON --dest NAME [--served VERSION] [--served-url URL]
# Prints one `held=` line for $GITHUB_OUTPUT (when set) and the reason in words for the run log.
# Exits 3 when the inputs cannot be read: "could not measure" is its own verdict, never a pass.
set -eu
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }
HOLDS=""; TREE=""; DEST=""; SERVED=""; URL=""; PAGE=""; SERVED_SHA=""; REC=tools/android/publish-destinations.txt
while [ $# -gt 0 ]; do
  case "$1" in
    --holds) HOLDS=$2; shift 2 ;;
    --tree) TREE=$2; shift 2 ;;
    --dest) DEST=$2; shift 2 ;;
    --page) PAGE=$2; shift 2 ;;
    --served-sha) SERVED_SHA=$2; shift 2 ;;
    --served) SERVED=$2; shift 2 ;;
    --served-url) URL=$2; shift 2 ;;
    --record) REC=$2; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$HOLDS" ] && [ -n "$TREE" ] && [ -n "$DEST" ] || { echo "usage: almahdy-hold-gate.sh --holds F --tree F --dest NAME [--served V | --served-url URL]" >&2; exit 2; }

HOLD=$(python3 - "$HOLDS" <<'PY'
import json,sys
try:
    doc=json.load(open(sys.argv[1]))
except FileNotFoundError:
    print(""); raise SystemExit(0)
except Exception as e:
    print("COULD-NOT-RUN: %s could not be read (%s), so whether this store is held is unknown" % (sys.argv[1], e), file=sys.stderr)
    raise SystemExit(3)
h=(doc.get("holds") or {}).get("almahdy")
print(json.dumps(h) if h else "")
PY
) || exit 3

TV=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version") or "")' "$TREE" 2>/dev/null) || {
  echo "COULD-NOT-RUN: $TREE could not be read, so the version this tree would publish is unknown" >&2; exit 3; }
[ -n "$TV" ] || { echo "COULD-NOT-RUN: $TREE names no version" >&2; exit 3; }

emit() { # $1 held|not-held  $2... words
  if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "held=$1" >> "$GITHUB_OUTPUT"; fi
  shift
  printf '%s\n' "$@"
}

if [ -z "$HOLD" ]; then
  emit false "not held: no entry for almahdy in $HOLDS, so this run may publish (tree $TV)"
  exit 0
fi

HV=$(printf '%s' "$HOLD" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("version") or "")')
HR=$(printf '%s' "$HOLD" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("reason") or "")')
HS=$(printf '%s' "$HOLD" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("since") or "")')
HW=$(printf '%s' "$HOLD" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("release_when") or "")')
[ -n "$HV" ] || { echo "COULD-NOT-RUN: the hold for almahdy names no version" >&2; exit 3; }

if [ -z "$SERVED" ]; then
  if [ -z "$URL" ]; then
    # The destination is a fact about the product, not a choice a dispatch makes: the record names it.
    URL=$(awk -v want="$DEST" 'BEGIN{IGNORECASE=0} /^ALMAHDY/ { dest=($3=="gate")?"gate":"production"; if (dest==want) { print $2; exit } }' "$REC" 2>/dev/null || true)
    [ -n "$URL" ] || { echo "COULD-NOT-RUN: $REC names no destination '$DEST' for ALMAHDY, so what it serves is unknown" >&2; exit 3; }
  fi
  SERVED=$(curl -fsS --max-time 20 "$URL/version.json" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("version") or "")' 2>/dev/null) || {
    echo "COULD-NOT-RUN: $URL/version.json could not be read, so what the destination serves is unknown" >&2; exit 3; }
  [ -n "$SERVED" ] || { echo "COULD-NOT-RUN: $URL/version.json names no version" >&2; exit 3; }
fi

# A HOLD THAT COMPARES A VERSION PROTECTS THE NUMBER, NOT THE PAGE. While the store already serves the version the
# hold names, the version cannot tell a fix apart from a republish: both are "1.0.50". So the comparison here is of
# the page's own bytes. A page that differs is the one way a fix lands on a store whose number cannot move, and a
# page that is byte-identical is a republish nobody asked for - the hold keeps its meaning by refusing that.
# Neither answer is guessed: if the page cannot be read on either side, this is COULD-NOT-RUN.
if [ "$SERVED" = "$HV" ]; then
  [ -n "$PAGE" ] || [ -f "$(dirname "$TREE")/index.html" ] || {
    echo "COULD-NOT-RUN: the store serves $SERVED and no page was named, so whether this deploy changes the page or republishes it was not measured" >&2; exit 3; }
  [ -n "$PAGE" ] || PAGE=$(dirname "$TREE")/index.html
  [ -f "$PAGE" ] || { echo "COULD-NOT-RUN: $PAGE does not exist, so what this deploy would publish was not measured" >&2; exit 3; }
  TREE_SHA=$(sha256sum "$PAGE" 2>/dev/null | cut -d' ' -f1)
  [ -n "$TREE_SHA" ] || { echo "COULD-NOT-RUN: $PAGE could not be hashed, so what this deploy would publish was not measured" >&2; exit 3; }
  if [ -z "$SERVED_SHA" ]; then
    [ -n "$URL" ] || URL=$(awk -v want="$DEST" '/^ALMAHDY/ { dest=($3=="gate")?"gate":"production"; if (dest==want) { print $2; exit } }' "$REC" 2>/dev/null || true)
    [ -n "$URL" ] || { echo "COULD-NOT-RUN: $REC names no destination '$DEST' for ALMAHDY, so the page it serves is unknown" >&2; exit 3; }
    SERVED_SHA=$(curl -fsS --max-time 20 "$URL/" 2>/dev/null | sha256sum | cut -d' ' -f1)
    [ -n "$SERVED_SHA" ] || { echo "COULD-NOT-RUN: $URL/ could not be read, so whether the page changed was not measured" >&2; exit 3; }
  fi
  if [ "$TREE_SHA" = "$SERVED_SHA" ]; then
    emit true "HELD: the store already serves $SERVED, which is the version the hold names (since $HS), and the page this run would publish is byte-identical to the one it serves ($TREE_SHA)" \
              "HELD: $HR" \
              "HELD: released when $HW" \
              "HELD: nothing is published by this run - republishing the same bytes is not a reason to touch a held store."
    exit 0
  fi
  echo "one move: the store serves $SERVED and the hold names it, and the page this run would publish differs from the one served ($TREE_SHA, not $SERVED_SHA) - the number stands still and the page moves"
  emit false "one move: same version $SERVED, different page ($TREE_SHA), so this run publishes the page and leaves the number where the hold put it"
  exit 0
fi

if [ "$TV" = "$HV" ]; then
  echo "one move: this tree is $TV, the hold names $HV, and the store serves $SERVED - publishing, and the hold will read as standing still afterwards"
  emit false "one move: tree $TV == hold $HV (store serves $SERVED), so this run publishes"
  exit 0
fi

emit true "HELD: the hold names $HV, this tree is $TV, and the store serves $SERVED" \
          "HELD: nothing is published by this run. A hold names the version the store is meant to stand on, and no tree here is cutting $HV - so publishing $TV would move the store past the version the hold is waiting for." \
          "HELD: released when $HW"
exit 0
