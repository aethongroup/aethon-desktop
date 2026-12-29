#!/usr/bin/env bash
# The rule this asserts: the APK ships the payload this build fetched.
#
# It used to be asserted through the page's <meta name="build">, compared with the live
# stamp in live-pins.json. That could never pass: the step before rewrites that meta with
# this APK's own build (sync-builds.mjs writes "<version>+<hash8>"), so the gate demanded
# a value the build had just replaced. Run 48184111599 failed a good APK on it - "the
# packaged page says build 1.12.8+e9adb951, the payload fetched was 0.83" - and every
# earlier EON run that reached this step died on a bug in this gate instead of the build.
#
# So the comparison is on the payload's own bytes, for the files the stamping step does
# not touch, and separately on the page naming this APK's build. index.html and sw.js are
# rewritten by the stamp step on purpose, so they are judged by their own rules elsewhere
# (the worker's cache name and precache list, the page's ?v= hashes).
#
#   payload-check.sh <live-pins.json> <apk-file> apk <version>
#   payload-check.sh <live-pins.json> <tree-dir> tree
#   payload-check.sh --selftest <tree-dir> <live-pins.json>
#
# The self-test is the point of Main's rule: a gate gets one run against something known
# to be right before it is allowed to fail a build. It checks the tree the payload was
# fetched into - which is right by construction - and requires a pass, then flips one byte
# and requires a red. If the gate cannot tell those apart, it says so and the build is not
# blamed for it.
set -euo pipefail
cd "$(dirname "$0")/../.."

FILES="eon.js eon.css eon-open.js federation-crypto.js"

pin() {  # pin <name> -> the sha256 live-pins.json recorded for that file
  python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get(sys.argv[2],"") or "")' "$1" "$2"
}

bytes_of() {  # bytes_of <kind> <source> <name> -> the file's bytes
  case "$1" in
    apk)  unzip -p "$2" "assets/public/$3" 2>/dev/null || true ;;
    tree) cat "$2/$3" 2>/dev/null || true ;;
  esac
}

if [ "${1:-}" = "--selftest" ]; then
  TREE=${2:?tree dir}; PINS=${3:?pins}
  if ! bash "$0" "$PINS" "$TREE" tree > /tmp/payload-selftest-good.txt 2>&1; then
    echo "GATE BROKEN: payload-check rejects the tree the payload was fetched into, which is"
    echo "             right by construction. The build is not at fault. Its own verdict:"
    sed 's/^/    /' /tmp/payload-selftest-good.txt; exit 1
  fi
  BAD=$(mktemp -d)
  cp -a "$TREE"/. "$BAD"/
  python3 - "$BAD/eon.js" <<'PY'
import sys
p = sys.argv[1]
b = bytearray(open(p, 'rb').read())
b[-1] = b[-1] ^ 0xFF
open(p, 'wb').write(bytes(b))
PY
  if bash "$0" "$PINS" "$BAD" tree > /tmp/payload-selftest-bad.txt 2>&1; then
    echo "GATE BROKEN: payload-check accepts a payload with one byte flipped, so it is not"
    echo "             comparing the bytes. The build is not at fault."
    exit 1
  fi
  echo "SELFTEST PASS: the gate passes the payload's own bytes and fails one byte flipped."
  exit 0
fi

PINS=${1:?live-pins.json}; SRC=${2:?apk or tree}; KIND=${3:?apk|tree}; VERSION=${4:-}
test -f "$PINS" || { echo "FAIL: no live-pins.json at $PINS"; exit 1; }

STAMP=$(pin "$PINS" stamp)
test -n "$STAMP" || { echo "FAIL: live-pins.json records no stamp for the payload fetched"; exit 1; }
echo "payload fetched: build $STAMP"

RC=0
for F in $FILES; do
  WANT=$(pin "$PINS" "$F")
  if [ -z "$WANT" ]; then
    echo "  SKIP $F: live-pins.json recorded no hash for it"
    continue
  fi
  GOT=$(bytes_of "$KIND" "$SRC" "$F" | sha256sum | cut -d' ' -f1)
  if [ "$GOT" = "$WANT" ]; then
    echo "  PASS $F sha256 $GOT"
  else
    echo "  FAIL $F: the payload fetched has $WANT, this carries ${GOT:-nothing}"
    RC=1
  fi
done

# The page has to be able to say which build it is, and for an APK that build is this
# APK's own - the stamp step writes "<version>+<hash8>". In the tree, before stamping,
# any build identity is enough; the stamped value is checked by sync-builds.mjs --check.
META=$( { if [ "$KIND" = apk ]; then unzip -p "$SRC" assets/public/index.html; else cat "$SRC/index.html"; fi; } 2>/dev/null \
  | grep -oE '<meta name="build" content="[^"]*"' | head -1 || true)
if [ -z "$META" ]; then
  echo "  FAIL the page carries no build identity at all"
  RC=1
elif [ "$KIND" = apk ]; then
  GOTSTAMP=$(printf '%s' "$META" | sed 's/.*content="//;s/"$//')
  # THE WIDTH IS THE PRODUCT'S, FROM THE ONE DECLARATION. This line typed {8} and refused EON's own correct
  # twelve-hex stamp on 2026-12-29 (run 52501040669): the stamper had just been taught to read
  # tools/release/content-id.json, and this reader had not, so the package was refused for agreeing with the
  # record. A reader that carries a width is a second declaration of one fact.
  ID_HEX=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); p=d.get("products") or {}; print(p.get("eon", d.get("hex","")))' \
    "$(dirname "$0")/../../tools/release/content-id.json" 2>/dev/null || true)
  if ! printf '%s' "$ID_HEX" | grep -qE '^[0-9]+$'; then
    echo "  FAIL the content id's width could not be read from tools/release/content-id.json, so whether the page names this APK's build was not measured"
    RC=1
  elif printf '%s' "$GOTSTAMP" | grep -qE "^${VERSION//./\\.}\+[0-9a-f]{${ID_HEX}}$"; then
    echo "  PASS the page names this APK's build: $GOTSTAMP (${ID_HEX} hex, as tools/release/content-id.json declares for eon)"
  else
    echo "  FAIL the page says build $GOTSTAMP, which is not this APK's build (${VERSION:-no version given}+<${ID_HEX} hex>)"
    RC=1
  fi
else
  echo "  PASS the page carries a build identity: $META"
fi

if [ "$RC" -eq 0 ]; then
  echo "PASS: the APK ships the payload that was fetched, and says which build it is"
fi
exit "$RC"
