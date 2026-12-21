#!/usr/bin/env bash
# The PRISM no-op decision compares the bytes it would upload with the bytes the site serves, not the build id.
#
# Why: the id is a hash of the source file list and every file the deploy generates sits outside it, so
# "the same id" has twice been read as "the same site" - on 2026-12-21 it published nothing while 98 language
# packs were missing, and later the same day it called itself a no-op while the tree had started writing
# `repository` into /version.json and the served document had no such field. The second one is the case a
# presence check can never catch: the file was live, it just was not this file.
#
# The block under test is the real one, extracted from deploy-prism.sh by its own markers, and run against a
# local server that serves a fixture tree. If the markers move, this test fails rather than passing quietly.
set -uo pipefail
cd "$(dirname "$0")/.." && cd ..
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok()  { echo "PASS: $*"; PASS=$((PASS+1)); }
bad() { echo "FAIL: $*"; FAIL=$((FAIL+1)); }

S=tools/release/deploy-prism.sh
awk '/^      _differs=""; _checked=0; _ndiff=0$/{f=1} f{print} f&&/^        exit 0$/{g=1} g&&/^      fi$/{exit}' "$S" > "$T/block.sh"
if ! grep -q 'sha256sum' "$T/block.sh" || ! grep -q 'LIVE_BASE' "$T/block.sh"; then
  bad "the comparison block could not be extracted from deploy-prism.sh (its markers moved)"
  echo "---- $PASS passed, $FAIL failed"; exit 1
fi

mkdir -p "$T/site/i18n" "$T/served"
printf '{"product":"prism","build":"v7ccba8a","version":"1.0.150","repository":"aethongroup/aethon-desktop"}\n' > "$T/site/version.json"
printf 'console.log("af")\n' > "$T/site/i18n/af.js"
printf '<html>prism</html>\n' > "$T/site/index.html"
cp -r "$T/site/." "$T/served/"

PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
( cd "$T/served" && exec python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 ) &
SRV=$!
sleep 1.2
BASE="http://127.0.0.1:$PORT"

run_block() { # <out-dir>  -> prints NOOP or DIFFERS:<list>
  ( set -uo pipefail; OUT="$1"; LIVE_BASE="$BASE"; B=v7ccba8a; PV=1.0.150; SKIP_UPLOAD=1
    eval "$(cat "$T/block.sh")" 2>&1
    echo "REACHED_END SKIP_UPLOAD=$SKIP_UPLOAD" ) | tail -2
}

out=$(run_block "$T/site")
case "$out" in
  *"no-op: the site already publishes"*) ok "an identical tree is a no-op, decided by the bytes" ;;
  *) bad "an identical tree was not a no-op: $out" ;;
esac

printf '{"product":"prism","build":"v7ccba8a","version":"1.0.150"}\n' > "$T/served/version.json"
out=$(run_block "$T/site")
case "$out" in
  *version.json*"bytes differ"*) ok "a served document missing a field the tree writes is a deploy, and it names the file" ;;
  *) bad "a changed document was not detected: $out" ;;
esac
case "$out" in
  *"REACHED_END SKIP_UPLOAD=0"*) ok "and it sets the upload on rather than exiting as a no-op" ;;
  *) bad "the block exited instead of uploading: $out" ;;
esac
cp "$T/site/version.json" "$T/served/version.json"

rm -f "$T/served/i18n/af.js"
out=$(run_block "$T/site")
case "$out" in
  *"i18n/af.js(http 404)"*) ok "a file the site does not serve at all is a deploy, and it names the path and the code" ;;
  *) bad "a missing file was not detected: $out" ;;
esac

# A Pages control file is not a served asset: it is configuration, Pages answers 404 for it, and counting it
# as a difference would make every push a deploy for ever (measured on run 50812032007).
printf 'console.log("af")\n' > "$T/served/i18n/af.js"
printf 'x\n' > "$T/site/_headers"
out=$(run_block "$T/site")
case "$out" in
  *"no-op: the site already publishes"*) ok "a Pages control file (_headers) is not compared, so it cannot make every push a deploy" ;;
  *) bad "a control file was counted as a difference: $out" ;;
esac
rm -f "$T/site/_headers"

mkdir -p "$T/served/sub"
printf 'canonical
' > "$T/served/sub/page.html"
printf 'canonical
' > "$T/site/sub-page.html"
mkdir -p "$T/site/sub"; mv "$T/site/sub-page.html" "$T/site/sub/page.html"

kill "$SRV" 2>/dev/null || true
wait "$SRV" 2>/dev/null || true
echo "---- $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
