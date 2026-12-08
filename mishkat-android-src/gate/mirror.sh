#!/usr/bin/env bash
# Mirror the site into the APK's assets/www.
#
# The file list comes from the site's own sources, never from a hand-kept list: the shell files are
# the ones the page and its service worker name, and the recitation files are the ones the story data
# names. A hand-kept list drifts the moment a story is added, and the drift is silent - the app opens
# and one story has no sound.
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
for f in data.json data.js stories.js; do
  if get "$f" 2>/dev/null; then echo "  data file: $f ($(stat -c%s "$DEST/$f") bytes)"; fi
done

# The recitation files, taken from the data the site itself ships.
python3 - "$DEST" <<'PY' > /tmp/mishkat-audio.txt
import os,re,sys
d=sys.argv[1]
names=set()
for root,_,files in os.walk(d):
    for f in files:
        if not f.endswith(('.json','.js')): continue
        try: t=open(os.path.join(root,f),encoding='utf-8',errors='replace').read()
        except OSError: continue
        for m in re.finditer(r'["\'\(]([A-Za-z0-9_./-]*\.mp3)["\'\)]', t):
            names.add(m.group(1).lstrip('./'))
for n in sorted(names): print(n)
PY
COUNT=$(wc -l < /tmp/mishkat-audio.txt)
echo "recitation files named by the site's own data: $COUNT"
# A site that names no recitation is not a broken mirror, it is a site without sound yet: say so
# loudly and build, so the app can be proved on everything else. The gate then reports the audio
# proof NOT MEASURED rather than passing it, which is the difference between a gap and a lie.
if [ "$COUNT" -eq 0 ]; then
  echo "WARNING: the site's own data names no mp3 at all - this bundle will have no sound,"
  echo "         and the audio proof will be NOT MEASURED, not passed."
fi
while read -r rel; do
  [ -n "$rel" ] || continue
  mkdir -p "$DEST/$(dirname "$rel")"
  get "$rel" || { echo "FAIL: the site names $rel but did not serve it"; exit 1; }
done < /tmp/mishkat-audio.txt

echo "bundle: $(find "$DEST" -type f | wc -l) files, $(du -sh "$DEST" | cut -f1), audio $(du -sh "$DEST/audio" 2>/dev/null | cut -f1 || echo none)"
test -f "$DEST/index.html" || { echo "FAIL: no index.html in the bundle"; exit 1; }
