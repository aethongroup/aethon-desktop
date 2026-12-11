#!/usr/bin/env bash
# Mirror the site into the APK's assets/www, driven by the site's own manifest.
#
# The list of files is the manifest's, and nothing else: every path it names is fetched from the
# deployment, and every fetched file has to hash to the sha256 the manifest gives it. The version of
# this script that kept a hand-kept shell list beside the manifest is why 1.0.2 shipped 12 files of
# the 289 the manifest describes - a shell, three fonts, four icons - with a stamp inside the APK
# that described the cut rather than the package.
#
# One addition to the manifest's tree is named and counted separately: the default reciter's
# recitations, which the deployment streams rather than ships, and which the app carries so a phone
# with no signal still plays. Their list is derived from the story data the manifest itself names,
# and every one of them is written to the audio list this script is given, so the build can compare
# the package against the manifest plus exactly those files.
#
# usage: mirror.sh <site-url> <dest-dir> <manifest.json> <audio-list-out>
set -euo pipefail
BASE=${1:?site url}; DEST=${2:?destination}; MANIFEST=${3:?manifest json}; AUDIO_LIST=${4:?audio list out}
BASE=${BASE%/}
rm -rf "$DEST"; mkdir -p "$DEST"
: > "$AUDIO_LIST"

python3 - "$MANIFEST" > /tmp/nur-manifest.txt <<'PY'
import json, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))
for e in d['files']:
    print("%s\t%d\t%s" % (e['path'], e['bytes'], e['sha256']))
PY

EXPECTED=$(wc -l < /tmp/nur-manifest.txt)
EXPECTED_BYTES=$(python3 - "$MANIFEST" <<'PYB'
import json, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))
print(d.get('bytes') or d['build']['bytes'])
PYB
)
STAMP=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1],encoding='utf-8'))['build']['stamp'])" "$MANIFEST")
echo "the manifest describes $EXPECTED files, $EXPECTED_BYTES bytes, at $STAMP"

# A 429 or a timeout from the host is not "the bundle is not the tree the manifest describes". Those are
# the network's answer, and a run that could not measure must not print a verdict about the bundle, so a
# network failure is counted separately and ends the run as COULD-NOT-RUN (exit 3) with its reason.
MISSING=""; MISMATCH=""; FETCHED=0; NETFAIL=""
while IFS=$'\t' read -r path bytes sha; do
  # AAPT strips a .gz suffix and stores the decompressed bytes for every asset, with no switch to
  # disable it (frameworks/base/tools/aapt/Package.cpp, processFile). The page asks for these eight
  # by their .gz name and inflates them itself, so the name AAPT must leave alone is <path>.bin:
  # one rule in the wrapper's asset loader maps a request for <path> to <path>.bin, and no generated
  # map can drift from the manifest.
  OUT=$path
  case "$path" in *.gz) OUT="$path.bin";; esac
  mkdir -p "$DEST/$(dirname "$OUT")"
  # A request with no ceiling is an unbounded wait, and on 10 Dec one of them ate the night: this step
  # had run in 5m39s every time before, then sat in the same step for more than thirteen minutes with no
  # new output. `--retry` only retries a request that FAILED - a server that accepts the connection and
  # never answers is not a failure, it is a wait, and there was nothing here to end it. The ceilings are
  # per request, not for the step: a slow file still gets two minutes and two retries, and a stalled one
  # now ends and names itself instead of holding the job until its 90-minute timeout.
  code=$(curl -sS -L --connect-timeout 10 --max-time 120 --retry 2 --retry-delay 2 -o "$DEST/$OUT" -w '%{http_code}' "$BASE/$path") || code=000
  case "$code" in
    2*) : ;;
    429|5*|000) rm -f "$DEST/$OUT"; NETFAIL="$NETFAIL $path($code)"; continue ;;
    *) rm -f "$DEST/$OUT"; MISSING="$MISSING $path($code)"; continue ;;
  esac
  got=$(sha256sum "$DEST/$OUT" | cut -d' ' -f1)
  gotb=$(stat -c%s "$DEST/$OUT")
  if [ "$got" != "$sha" ] || [ "$gotb" != "$bytes" ]; then
    MISMATCH="$MISMATCH $path"; continue
  fi
  FETCHED=$((FETCHED+1))
done < /tmp/nur-manifest.txt

if [ -n "$MISSING" ] || [ -n "$MISMATCH" ]; then
  echo "FAIL: the bundle is not the tree the manifest describes: $FETCHED of $EXPECTED files came back with the manifest's own sha256"
  if [ -n "$MISSING" ]; then
    echo "  not served ($(echo $MISSING | wc -w)):"
    for p in $(echo $MISSING | tr ' ' '\n' | head -10); do echo "    $p"; done
  fi
  if [ -n "$MISMATCH" ]; then
    echo "  served but not the manifest's bytes ($(echo $MISMATCH | wc -w)):"
    for p in $(echo $MISMATCH | tr ' ' '\n' | head -10); do echo "    $p"; done
  fi
  exit 1
fi
if [ -n "$NETFAIL" ]; then
  echo "COULD-NOT-RUN: $(echo $NETFAIL | wc -w) manifest file(s) could not be fetched for a network reason, so this run says nothing about the bundle:"
  for p in $(echo $NETFAIL | tr ' ' '\n' | head -10); do echo "    $p"; done
  echo "  The files that did come back carried the manifest's own sha256 ($FETCHED of $EXPECTED). Retry when the host is not rate-limiting."
  exit 3
fi
echo "  all $EXPECTED manifest files came back with the manifest's own sha256 and byte count"

# The verses the app will play, read from the story data the manifest names - never from a file the
# manifest does not describe. Each story file carries its verses as {"k": surah, "a": ayah}, and the
# file for a verse is the verse: audio/012004.mp3 is Yusuf 12:4.
python3 - "$DEST" > /tmp/nur-audio.txt <<'PY2'
import json, os, sys
root = sys.argv[1]
names = set()
def walk(o):
    if isinstance(o, dict):
        if 'k' in o and 'a' in o:
            try:
                names.add('audio/%03d%03d.mp3' % (int(o['k']), int(o['a'])))
            except (TypeError, ValueError):
                pass
        for v in o.values():
            walk(v)
    elif isinstance(o, list):
        for v in o:
            walk(v)
data_dir = os.path.join(root, 'data')
for name in sorted(os.listdir(data_dir)) if os.path.isdir(data_dir) else []:
    if not name.endswith('.json'):
        continue
    try:
        walk(json.load(open(os.path.join(data_dir, name), encoding='utf-8')))
    except Exception as e:
        print("could not read %s: %s" % (name, e), file=sys.stderr)
for n in sorted(names):
    print(n)
PY2
COUNT=$(wc -l < /tmp/nur-audio.txt)
echo "recitation files implied by the story data the manifest names: $COUNT"
if [ "$COUNT" -eq 0 ]; then
  echo "FAIL: the story data names no verses, so nothing would play and this is not a build to publish"
  exit 1
fi

# Where the recitations live is a fact of the site's own code: v94 streams them from a base app.js
# builds, and the deployment carries no audio/ at all.
AUDIO_BASE=$(grep -oE "https://[A-Za-z0-9._-]+/data/" "$DEST/app.js" 2>/dev/null | head -1 || true)
RECITER=$(grep -oE "DEFAULT_REC *= *'[^']+'" "$DEST/app.js" 2>/dev/null | head -1 | sed -E "s/.*'([^']+)'.*/\1/" || true)
if [ -z "$RECITER" ]; then
  RECITER=$(grep -oE "dir: *'[^']+'" "$DEST/app.js" 2>/dev/null | head -1 | sed -E "s/.*'([^']+)'.*/\1/" || true)
fi
if [ -z "$AUDIO_BASE" ] || [ -z "$RECITER" ]; then
  echo "FAIL: the page names no audio base or no default reciter, so every verse would be silent offline"
  echo "      checked the URL builder in the mirrored app.js: base=${AUDIO_BASE:-none} reciter=${RECITER:-none}"
  exit 1
fi
echo "bundling the default reciter's set from ${AUDIO_BASE}${RECITER}/"
# The app answers a verse from the bundle only for the reciter it actually carries, so it has to be
# told which one that is. Written beside the audio list, which the build already hands to the stamp
# step, and never as a constant in the shell: a constant drifts from the site's DEFAULT_REC and then
# the app streams the one voice it already holds on the device.
printf '%s\n' "$RECITER" > "${AUDIO_LIST}.reciter"
mkdir -p "$DEST/audio"
BUNDLED=0; BAD=0; NETFAILED=0
# The set above is a set: the story data implies N DISTINCT verses and each is fetched exactly once, so
# there is no re-fetch to remove here. What was wrong was the shape of the loop - 578 files, 83 MB,
# strictly one connection at a time, from a host that is not the deployment - which is why this one step
# was 13 minutes of a 22-step run. Three changes, none of them a timeout on the whole step:
#   1. a file already in the bundle with a real mp3 header is not fetched again, so a re-run resumes
#      instead of re-downloading what it already has;
#   2. the remaining files are fetched eight at a time instead of one, each with its own ceiling;
#   3. every file's outcome is written to a result line, so the counts below are read from what actually
#      happened rather than from a counter the loop increments when it feels like it.
# xargs is given the work list on stdin, so no filename is ever word-split or glob-expanded.
TODO=/tmp/nur-audio-todo.txt
RESULTS=/tmp/nur-audio-results.txt
: > "$TODO"
: > "$RESULTS"
while read -r rel; do
  [ -n "$rel" ] || continue
  if [ -s "$DEST/$rel" ]; then
    H=$(od -An -tx1 -N3 "$DEST/$rel" | tr -d ' \n')
    case "$H" in
      fff*|494433*) BUNDLED=$((BUNDLED+1)); printf '%s\t%s\n' "$rel" "$(sha256sum "$DEST/$rel" | cut -d' ' -f1)" >> "$AUDIO_LIST"; continue ;;
      *) rm -f "$DEST/$rel" ;;
    esac
  fi
  printf '%s\n' "$rel"
done < /tmp/nur-audio.txt > "$TODO"
echo "  already in the bundle: $BUNDLED recitation(s); to fetch: $(wc -l < "$TODO")"
export AUDIO_BASE RECITER DEST AUDIO_LIST RESULTS
fetch_recitation() {
  rel=$1
  [ -n "$rel" ] || return 0
  name=${rel#audio/}
  mkdir -p "$DEST/$(dirname "$rel")"
  code=$(curl -sS -L --connect-timeout 10 --max-time 180 --retry 2 --retry-delay 2 -o "$DEST/$rel" -w '%{http_code}' "${AUDIO_BASE}${RECITER}/${name}") || code=000
  case "$code" in
    2*) : ;;
    429|5*|000) rm -f "$DEST/$rel"; printf 'NETFAIL %s %s\n' "$rel" "$code" >> "$RESULTS"; return 0 ;;
    *) rm -f "$DEST/$rel"; printf 'MISSING %s %s\n' "$rel" "$code" >> "$RESULTS"; return 0 ;;
  esac
  H=$(od -An -tx1 -N3 "$DEST/$rel" | tr -d ' \n')
  case "$H" in
    fff*|494433*) printf 'OK %s\t%s\n' "$rel" "$(sha256sum "$DEST/$rel" | cut -d' ' -f1)" >> "$RESULTS" ;;
    *) printf 'NOTAUDIO %s %s\n' "$rel" "$H" >> "$RESULTS"; rm -f "$DEST/$rel" ;;
  esac
}
export -f fetch_recitation
xargs -r -P 8 -d '\n' -I{} bash -c 'fetch_recitation "$1"' _ {} < "$TODO"
# One more ask for whatever answered nothing, before any of it is called a missing file or an
# unmeasured run. Run 48661913993 (1.0.6, 22:23Z) died here with exit 3 on a single file out of 578:
# everyayah.com answered 000 to sixteen attempts in a row for 094001.mp3 while the other 577 came down
# fine, so the bundle was never at fault and the run measured nothing. A person who gets no answer
# asks once more, one file at a time, instead of concluding the host is down from a parallel burst.
if grep -q '^NETFAIL ' "$RESULTS" 2>/dev/null; then
  echo "  $(grep -c '^NETFAIL ' "$RESULTS") file(s) answered nothing on the first pass; asking again one at a time before this run is called unmeasured"
  grep '^NETFAIL ' "$RESULTS" | awk '{print $2}' > /tmp/nur-audio-netfail.txt
  sed -i '/^NETFAIL /d' "$RESULTS"
  xargs -r -P 1 -d '\n' -I{} bash -c 'fetch_recitation "$1"' _ {} < /tmp/nur-audio-netfail.txt
fi
while read -r kind rel sha; do
  case "$kind" in
    OK) BUNDLED=$((BUNDLED+1)); printf '%s\t%s\n' "$rel" "$sha" >> "$AUDIO_LIST" ;;
    MISSING) echo "  MISSING: ${AUDIO_BASE}${RECITER}/${rel#audio/} answered $sha, so the file is not served"; BAD=$((BAD+1)) ;;
    NETFAIL) echo "  NETWORK: ${AUDIO_BASE}${RECITER}/${rel#audio/} answered $sha, which is not the file being absent"; NETFAILED=$((NETFAILED+1)) ;;
    NOTAUDIO) echo "  NOT AUDIO: $rel starts with $sha, which is not an mp3 frame"; BAD=$((BAD+1)) ;;
  esac
done < "$RESULTS"
if [ "$BAD" -gt 0 ]; then
  echo "FAIL: $BAD of $COUNT recitation files the story data implies could not be bundled"
  exit 1
fi
if [ "$NETFAILED" -gt 0 ]; then
  echo "COULD-NOT-RUN: $NETFAILED of $COUNT recitation files failed on the network, not on the bundle."
  echo "  Nothing here says the recitations are missing; the host rate-limited us or stopped answering."
  exit 3
fi
echo "  bundled $BUNDLED recitations, $(du -sh "$DEST/audio" | cut -f1)"

test -f "$DEST/index.html" || { echo "FAIL: no index.html in the bundle"; exit 1; }
echo "bundle: $(find "$DEST" -type f | wc -l) files ($EXPECTED from the manifest, $BUNDLED recitations), $(du -sh "$DEST" | cut -f1)"
