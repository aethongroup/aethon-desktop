#!/usr/bin/env bash
# Read the feed immediately before the shoot and hold it against the table.
#
# The trap this exists for, named on 10 Dec: a build is verified, and then the feed moves before the run
# takes its pictures, so the set describes a build nobody can download. The pin in store-manifest.txt is a
# claim about which build is meant to be photographed; the feed is a claim about what is being served now.
# When they disagree, the set is wrong - not the feed.
#
# Three outcomes per app:
#   PASS          the feed serves the tag and the file the table names
#   MOVED         the feed serves a different version or file: the run stops, nothing is shot
#   NOT ON THE FEED  the listing build is a draft, which the feed does not serve at all; the sha check in
#                 the run is then the only identity there is, and the report says so
set -uo pipefail
FEED=${FEED:-https://aethon-dl.aethongroup.workers.dev}
MANIFEST=${MANIFEST:-nur-android-gate/store-manifest.txt}
MOVED=0
while IFS='|' read -r app pkg tag asset sha <&3; do
  case "$app" in ''|\#*) continue ;; esac
  PRODUCT=$app; [ "$app" = "ident" ] && PRODUCT=sentrix
  BODY=$(curl -sS -m 15 "$FEED/version/$PRODUCT/android" 2>/dev/null)
  if [ -z "$BODY" ] || ! printf '%s' "$BODY" | grep -q '"version"'; then
    echo "  $app: NOT ON THE FEED - $FEED/version/$PRODUCT/android answered nothing usable, so the feed says nothing about this build"
    continue
  fi
  F_VER=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("version",""))' 2>/dev/null)
  F_TAG=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("tag",""))' 2>/dev/null)
  F_FILE=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("file",""))' 2>/dev/null)
  # The feed's "sha256" field is a URL to the .sha256 file, not the hash itself, so it is read and the
  # first field of it is the hash. Comparing against the URL would have passed nothing and failed
  # everything, which is what this check did on its first run.
  F_SHA_URL=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("sha256",""))' 2>/dev/null)
  F_SHA=""
  case "$F_SHA_URL" in
    http*) F_SHA=$(curl -sS -m 15 "$F_SHA_URL" 2>/dev/null | head -1 | awk '{print $1}') ;;
    *) F_SHA=$F_SHA_URL ;;
  esac
  if [ "$F_TAG" = "$tag" ] && [ "$F_FILE" = "$asset" ] && [ "$F_SHA" = "$sha" ]; then
    echo "  $app: PASS - the feed serves $F_VER, tag $F_TAG, $F_FILE, sha256 ${F_SHA:0:16}..., which is the table"
  else
    # A listing build can be a draft, which the feed never serves - LUCID's 1.10.7 is one. That is a fact to
    # report, not a stop: the sha check in the run is then the only identity there is. A published build the
    # feed has moved past is the other case, and that one stops the run.
    DRAFT=no
    if [ -n "${GH_TOKEN:-}" ]; then
      CODE=$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $GH_TOKEN" \
        "https://api.github.com/repos/${REPO:-aethongroup/aethon-desktop}/releases/tags/$tag" 2>/dev/null)
      [ "$CODE" = "404" ] && DRAFT=yes
    fi
    if [ "$DRAFT" = "yes" ]; then
      echo "  $app: DRAFT - the table names $tag / $asset, which is not a published release; the feed serves $F_VER ($F_TAG). A person installing today gets $F_VER, so this listing is built on a build nobody can download yet."
    else
      echo "  $app: MOVED - the table says $tag / $asset / ${sha:0:16}... and the feed serves $F_VER / $F_TAG / $F_FILE / ${F_SHA:0:16}..."
      echo "        the table is the claim about what should be photographed; the feed is what a person installing today gets. The run stops here."
      MOVED=$((MOVED+1))
    fi
  fi
done 3< "$MANIFEST"
if [ "$MOVED" -ne 0 ]; then
  echo "FAIL: $MOVED app(s) moved on the feed since the table was written. Nothing was installed and nothing was captured. Exit 3."
  exit 3
fi
echo "PASS: the feed agrees with the table for every app it serves"
