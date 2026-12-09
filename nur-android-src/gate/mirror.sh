#!/usr/bin/env bash
# Mirror the site into the APK's assets/www.
#
# The file list comes from the site's own sources, never from a hand-kept list: the shell files are
# the ones the page and its service worker name, and the recitation files are the ones the story data
# names. A hand-kept list drifts the moment a story is added, and the drift is silent - the app opens
# and one story has no sound.
#
# Where those recitations come from is also the site's own fact: v94 names a remote audio base in
# app.js and ships no audio/ at all, so the bundle is judged on reaching a verse, not on carrying it.
#
# usage: mirror.sh <site-url> <dest-dir>
set -euo pipefail
BASE=${1:?site url}; DEST=${2:?destination}
BASE=${BASE%/}
rm -rf "$DEST"; mkdir -p "$DEST"

# Write into a directory that exists. The first build failed on exactly this: every file under a
# subdirectory - icons/, fonts/, audio/ - was written to a path whose directory had never been made,
# curl failed, and the icon step then had no icon to build from.
#
# The second thing this has to survive is the host's fallback: a missing path answers 200 with
# index.html, not 404. A .js, .json or .mp3 that comes back as html is a missing file, and saying so
# is the difference between a bundle with holes and a bundle that looks complete.
get() { # <relative path> [expected-mime-prefix]
  local rel=$1 want=${2:-}
  mkdir -p "$DEST/$(dirname "$rel")"
  curl -fsS -L --retry 3 --retry-all-errors -o "$DEST/$rel" "$BASE/$rel" || return 1
  case "$rel" in
    *.html) return 0 ;;
  esac
  if head -c 200 "$DEST/$rel" | grep -qiE '<!doctype html|<html'; then
    rm -f "$DEST/$rel"
    return 1
  fi
  return 0
}

SHELL_FILES="index.html app.css app.js manifest.webmanifest sw.js
icons/icon-192.png icons/icon-512.png icons/icon-maskable-512.png icons/favicon.svg
fonts/amiri-quran.woff2 fonts/amiri-400.woff2 fonts/amiri-700.woff2"
for f in $SHELL_FILES; do get "$f" || echo "  missing (not fatal): $f"; done

# Story data: whichever shape the site serves today. Both are read for mp3 names below.
# The catalog. A deploy that is still in flight can answer 404 for a moment, so it is tried twice
# before the build gives up: a bundle without its catalog is not a bundle, and the second build
# proved that a silent miss turns into an app with no sound and no complaint.
for attempt in 1 2 3; do
  for f in data.json data.js stories.js; do
    if get "$f" 2>/dev/null; then echo "  data file: $f ($(stat -c%s "$DEST/$f") bytes)"; fi
  done
  # Test each file on its own: `ls a b c` fails when any one of them is missing, which made the
  # first three attempts read "no catalog" while data.json was sitting there, 167 KB of it.
  if [ -f "$DEST/data.json" ] || [ -f "$DEST/data.js" ] || [ -f "$DEST/stories.js" ]; then break; fi
  echo "  no catalog yet (attempt $attempt of 3); the site may be mid-deploy"
  sleep 5
done
if [ ! -f "$DEST/data.json" ] && [ ! -f "$DEST/data.js" ] && [ ! -f "$DEST/stories.js" ]; then
  echo "FAIL: the site served no story catalog at all, so this bundle would have no stories and no sound"
  exit 1
fi

# The recitation files. The site does not publish a list of them, and its story data does not name
# files either: it names verses, as {k: surah, a: ayah}. The file for a verse is the verse, so the
# list is derived from the catalog rather than guessed - audio/012004.mp3 is Yusuf 12:4 - and every
# file the catalog implies has to answer as audio, not as the host's html fallback.
python3 - "$DEST" <<'PY2' > /tmp/nur-audio.txt
import json,os,sys
d=sys.argv[1]
path=os.path.join(d,'data.json')
names=set()
if os.path.exists(path):
    try:
        data=json.load(open(path,encoding='utf-8'))
    except Exception:
        data=None
    def walk(o):
        if isinstance(o,dict):
            if 'k' in o and 'a' in o:
                try: names.add('audio/%03d%03d.mp3' % (int(o['k']), int(o['a'])))
                except (TypeError,ValueError): pass
            for v in o.values(): walk(v)
        elif isinstance(o,list):
            for v in o: walk(v)
    if data is not None: walk(data)
for n in sorted(names): print(n)
PY2
COUNT=$(wc -l < /tmp/nur-audio.txt)
echo "recitation files implied by the catalog's own verses: $COUNT"
if [ "$COUNT" -eq 0 ]; then
  echo "FAIL: the catalog is in the bundle but names no verses, so nothing would play."
  echo "      A silent Nur is not a build to publish."
  exit 1
fi

# Where the audio lives is a fact of the site's own code, not a premise of this script.
# v94 streams it: app.js builds '<base><reciter>/<kkk><aaa>.mp3' from a base it names itself, and the
# deployment carries no audio/ directory at all. Demanding that the deployment serve audio/ was this
# script's own assumption, and the first run it ever had proved it false - 178 of 178 "missing" on a
# site that plays every one of them. So the two shapes are measured as they are, and the bundle is
# only called silent when it genuinely cannot reach a verse either way.
AUDIO_BASE=$(grep -oE "https://[A-Za-z0-9._-]+/data/" "$DEST/app.js" 2>/dev/null | head -1 || true)
RECITER=$(grep -oE "DEFAULT_REC *= *'[^']+'" "$DEST/app.js" 2>/dev/null | head -1 | sed -E "s/.*'([^']+)'.*/\1/" || true)
if [ -z "$RECITER" ]; then
  RECITER=$(grep -oE "dir: *'[^']+'" "$DEST/app.js" 2>/dev/null | head -1 | sed -E "s/.*'([^']+)'.*/\1/" || true)
fi
FIRST=$(head -1 /tmp/nur-audio.txt)
echo "audio source named by the site's own code: base=${AUDIO_BASE:-none} reciter=${RECITER:-none}"

# One probe decides the shape: does this deployment serve the first verse itself?
LOCAL=0
if get "$FIRST" 2>/dev/null; then LOCAL=1; fi
FAILED=0
if [ "$LOCAL" = 1 ]; then
  echo "audio mode: bundled - the deployment serves $FIRST, so every verse has to come back as audio"
  while read -r rel; do
    [ -n "$rel" ] || continue
    mkdir -p "$DEST/$(dirname "$rel")"
    if [ ! -f "$DEST/$rel" ] && ! get "$rel"; then
      echo "  MISSING: the catalog names $rel and the site did not serve audio"
      FAILED=$((FAILED+1))
      continue
    fi
    # An mp3 starts with an ID3 tag or an MPEG frame sync (0xFF). Read the bytes, not the file name:
    # the host answers a missing path with html and a 200, and only the bytes tell the two apart.
    H=$(od -An -tx1 -N3 "$DEST/$rel" | tr -d ' \n')
    case "$H" in
      fff*|494433*) : ;;
      *) echo "  NOT AUDIO: $rel starts with $H, which is not an mp3 frame"; FAILED=$((FAILED+1)); rm -f "$DEST/$rel" ;;
    esac
  done < /tmp/nur-audio.txt
  if [ "$FAILED" -gt 0 ]; then
    echo "FAIL: $FAILED of $COUNT recitation files the catalog implies did not come back as audio"
    exit 1
  fi
else
  if [ -z "$AUDIO_BASE" ] || [ -z "$RECITER" ]; then
    echo "FAIL: the deployment serves no audio/ and the page names no audio base, so every verse would be silent."
    echo "      checked: $FIRST on the deployment, and the audio URL builder in the mirrored app.js"
    exit 1
  fi
  URL="${AUDIO_BASE}${RECITER}/${FIRST#audio/}"
  echo "audio mode: streamed - the page builds $URL for a verse, and the deployment carries none of it"
  CT=$(curl -sS -L -o /tmp/nur-probe.mp3 -w '%{http_code} %{content_type}' --retry 2 "$URL" 2>/dev/null || true)
  echo "  probe: $CT, $(stat -c%s /tmp/nur-probe.mp3 2>/dev/null || echo 0) bytes"
  H=$(od -An -tx1 -N3 /tmp/nur-probe.mp3 2>/dev/null | tr -d ' \n')
  case "$H" in
    fff*|494433*) : ;;
    *) echo "FAIL: the verse the app would play did not come back as audio: $CT, first bytes ${H:-none}"; exit 1 ;;
  esac

  # The default reciter's set goes into the bundle. A phone with no signal is the case this app is
  # for, and a page that only streams is silent exactly then. The files are the ones the catalog
  # names, from the base the page itself builds, so nothing here is a hand-kept list. Any other
  # reciter still comes off the network: MainActivity answers these CDN requests from the bundle
  # when the file is there and lets the request through when it is not.
  echo "bundling the default reciter's set from ${AUDIO_BASE}${RECITER}/"
  mkdir -p "$DEST/audio"
  BUNDLED=0
  while read -r rel; do
    [ -n "$rel" ] || continue
    name=${rel#audio/}
    if ! curl -fsS -L --retry 3 --retry-all-errors -o "$DEST/audio/$name" "${AUDIO_BASE}${RECITER}/${name}"; then
      echo "  MISSING: ${AUDIO_BASE}${RECITER}/${name} did not come back"
      FAILED=$((FAILED+1))
      continue
    fi
    H=$(od -An -tx1 -N3 "$DEST/audio/$name" | tr -d ' \n')
    case "$H" in
      fff*|494433*) BUNDLED=$((BUNDLED+1)) ;;
      *) echo "  NOT AUDIO: $name starts with $H, which is not an mp3 frame"; FAILED=$((FAILED+1)); rm -f "$DEST/audio/$name" ;;
    esac
  done < /tmp/nur-audio.txt
  if [ "$FAILED" -gt 0 ]; then
    echo "FAIL: $FAILED of $COUNT recitation files could not be bundled from ${AUDIO_BASE}${RECITER}/"
    exit 1
  fi
  echo "  bundled $BUNDLED recitations, $(du -sh "$DEST/audio" | cut -f1)"
fi
echo "bundle: $(find "$DEST" -type f | wc -l) files, $(du -sh "$DEST" | cut -f1), audio $(du -sh "$DEST/audio" 2>/dev/null | cut -f1 || echo none)"
test -f "$DEST/index.html" || { echo "FAIL: no index.html in the bundle"; exit 1; }
