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
# The recitations are a published payload now, not a per-build crawl of the host the site streams
# from. One tarball and one manifest, both assets on a release in this repository, so the build's own
# token reads them: nothing here needs a second credential that could rotate away at 2am, and a build
# that has to be handed a secret to reproduce itself is a build that breaks the night the secret does.
#
# This replaced 925 files fetched from everyayah.com one connection at a time - 16m21s of a 16m48s
# step on the 1.0.7 attempt - and it does not fall back to it. A missing payload fails the build and
# says so, because a build that silently takes a different path when the payload is absent is a build
# that ships a different app depending on the weather.
# 980, not 925: the 13 Yusuf acts (nur-web v223) added 55 verses, so the stories recite 980 and the
# 925 payload fails this script's own verse check with 55 verses named - a red at this step whatever
# the emulator gate does. The 980 payload is release nur-audio-980-v1: 980 files, 141.1 MB of audio,
# tarball 148,684,800 bytes sha256 4fc421a0032a1ce537cd411eb19562022cde5ee27d485fe1be29c04876ba1594 (reproducible: built twice from fresh downloads with --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner and both builds hashed the same),
# verified row by row against audio-manifest-64k.tsv before it was published. Members sit at the tar's
# top level, so the unpack below lands them at audio/<verse>.mp3.
AUDIO_RELEASE=${NUR_AUDIO_RELEASE:-nur-audio-980-v2}
AUDIO_TARBALL=nur-audio-980-64kbps.tar
AUDIO_MANIFEST=audio-manifest-64k.tsv
AUDIO_DIR=/tmp/nur-audio-release
# The payload is published in two halves, and this is why. nur-audio-980-v2 was cut when the stories
# recited 980 verses. Nine stories added since then recite 118 more, so a package built from that one
# release alone would carry 118 verses fewer than the page says it needs, and those verses would fall
# back to the network on a phone with no signal - the exact thing the packaged audio exists to prevent.
# The 118 are their own release rather than a re-cut of the 980 so that the published bytes stay the
# published bytes: nur-audio-extra-118-v1 carries only the new files, and its manifest carries every
# row (1,098) so this script still verifies the whole payload in one pass, base half included.
AUDIO_EXTRA_RELEASE=${NUR_AUDIO_EXTRA_RELEASE:-nur-audio-extra-118-v1}
AUDIO_EXTRA_TARBALL=nur-audio-extra-118-64kbps.tar
AUDIO_EXTRA_DIR=/tmp/nur-audio-extra
REPO=${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}
echo "recitation payload: release $AUDIO_RELEASE of $REPO"
# gh without a token calls the API anonymously, from an address shared with every other runner on the
# host. Run 48807174521 got "HTTP 403: API rate limit exceeded" and the build stopped for a reason that
# had nothing to do with the app. A missing token is named here, once, instead of surfacing as a 403.
if [ -z "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]; then
  echo "FAIL: neither GH_TOKEN nor GITHUB_TOKEN is in this step's environment, so reading the payload would be"
  echo "      an anonymous API call and the red would be a rate limit rather than the build. Give the step"
  echo "      GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}."
  exit 1
fi
rm -rf "$AUDIO_DIR"; mkdir -p "$AUDIO_DIR"
if ! GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}" gh release download "$AUDIO_RELEASE" --repo "$REPO" \
      --pattern "$AUDIO_TARBALL" --pattern "$AUDIO_MANIFEST" --dir "$AUDIO_DIR" --clobber; then
  echo "FAIL: the recitation payload could not be read from release $AUDIO_RELEASE of $REPO."
  echo "      This build does not fall back to crawling everyayah.com: that crawl is what this"
  echo "      replaced. Publish the payload, or name the release in NUR_AUDIO_RELEASE."
  exit 1
fi
for f in "$AUDIO_TARBALL" "$AUDIO_MANIFEST"; do
  [ -s "$AUDIO_DIR/$f" ] || { echo "FAIL: release $AUDIO_RELEASE carried no $f"; exit 1; }
done
mkdir -p "$DEST/audio"
tar -xf "$AUDIO_DIR/$AUDIO_TARBALL" -C "$DEST/audio"
echo "  payload unpacked: $(find "$DEST/audio" -name '*.mp3' | wc -l) recitation file(s)"

# The second half. Same rule as the first: it comes from a published release, never from a crawl, and a
# missing payload fails the build by name instead of quietly shipping a package with holes in its audio.
rm -rf "$AUDIO_EXTRA_DIR"; mkdir -p "$AUDIO_EXTRA_DIR"
if ! GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}" gh release download "$AUDIO_EXTRA_RELEASE" --repo "$REPO" \
      --pattern "$AUDIO_EXTRA_TARBALL" --pattern "$AUDIO_MANIFEST" --dir "$AUDIO_EXTRA_DIR" --clobber; then
  echo "FAIL: the second half of the recitation payload could not be read from release $AUDIO_EXTRA_RELEASE of $REPO."
  echo "      The stories recite 1,098 verses; without these 118 the package is 118 verses short of what it promises."
  exit 1
fi
for f in "$AUDIO_EXTRA_TARBALL" "$AUDIO_MANIFEST"; do
  [ -s "$AUDIO_EXTRA_DIR/$f" ] || { echo "FAIL: release $AUDIO_EXTRA_RELEASE carried no $f"; exit 1; }
done
tar -xf "$AUDIO_EXTRA_DIR/$AUDIO_EXTRA_TARBALL" -C "$DEST/audio"
echo "  payload unpacked: $(find "$DEST/audio" -name '*.mp3' | wc -l) recitation file(s) in both halves"
# The manifest is the authority, not the tarball's listing and not a count: every line has to be
# present, the right size and the right hash, and every verse the story data implies has to be in the
# payload, or the build fails with the files named. That last part is the one a checksum cannot say:
# a payload can be perfectly intact and still be missing the verse a story plays.
python3 - "$AUDIO_EXTRA_DIR/$AUDIO_MANIFEST" "$DEST" "$AUDIO_LIST" /tmp/nur-audio.txt <<'PYAUDIO'
import hashlib, io, os, sys
manifest, dest, audio_list, implied = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
rows = []
for line in io.open(manifest, encoding='utf-8'):
    if line.startswith('#') or not line.strip():
        continue
    verse, size, sha = line.rstrip('\n').split('\t')
    rows.append((verse, int(size), sha))
if not rows:
    print('FAIL: the recitation manifest carries no rows, so nothing could be checked')
    sys.exit(1)
bad = []
have = set()
with io.open(audio_list, 'a', encoding='utf-8') as out:
    for verse, size, sha in rows:
        rel = 'audio/%s.mp3' % verse
        p = os.path.join(dest, rel)
        if not os.path.exists(p):
            bad.append('%s is not in the payload' % rel)
            continue
        got = os.path.getsize(p)
        if got != size:
            bad.append('%s is %d bytes, the manifest says %d' % (rel, got, size))
            continue
        h = hashlib.sha256(open(p, 'rb').read()).hexdigest()
        if h != sha:
            bad.append('%s has sha256 %s, the manifest says %s' % (rel, h[:12], sha[:12]))
            continue
        have.add(rel)
        out.write('%s\t%s\n' % (rel, h))
# One line per file, not two: a verse already named above is not named again as "played by a story",
# which reads like a second and different fault.
implied_rows = [ln.strip() for ln in io.open(implied, encoding='utf-8') if ln.strip()]
named = set(b.split(' ')[0] for b in bad)
for rel in implied_rows:
    if rel not in have and rel not in named:
        bad.append('%s is played by a story and is not in the payload' % rel)
print('  manifest rows: %d, implied by the stories: %d, disagreements: %d'
      % (len(rows), len(implied_rows), len(bad)))
if bad:
    print('FAIL: the recitation payload does not match what this app plays:')
    for b in bad[:10]:
        print('      ' + b)
    if len(bad) > 10:
        print('      ... %d more' % (len(bad) - 10))
    sys.exit(1)
PYAUDIO
[ "$?" -eq 0 ] || exit 1
# One voice is packaged. A build whose default reciter is another one would hold this voice and stream
# the one it names, which is the shell bug in another coat.
if [ "$RECITER" != "Alafasy_64kbps" ]; then
  echo "FAIL: the page's default reciter is $RECITER and the published payload is Alafasy_64kbps."
  echo "      Publish a payload for $RECITER or change the default; do not package one voice under another."
  exit 1
fi
printf '%s\n' "$RECITER" > "${AUDIO_LIST}.reciter"
BUNDLED=$(wc -l < "$AUDIO_LIST")
echo "  bundled $BUNDLED recitations from the payload, each verified against its manifest row"
# Which route supplied the audio, in one line, with both counts. There is no host route left in this
# script - the crawl was removed when the payload became the source - so the second number is a standing
# zero, printed so that a fallback cannot come back without showing itself here on the build that used it.
ON_DISK=$(find "$DEST/audio" -name '*.mp3' 2>/dev/null | wc -l | tr -d ' ' || true)
FROM_HOST=0
if [ "$ON_DISK" -gt "$BUNDLED" ]; then FROM_HOST=$((ON_DISK - BUNDLED)); fi
echo "  route: payload - ${BUNDLED} file(s) from release ${AUDIO_RELEASE:-unknown}, ${FROM_HOST} from everyayah.com"

test -f "$DEST/index.html" || { echo "FAIL: no index.html in the bundle"; exit 1; }
echo "bundle: $(find "$DEST" -type f | wc -l) files ($EXPECTED from the manifest, $BUNDLED recitations), $(du -sh "$DEST" | cut -f1)"
