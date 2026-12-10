#!/bin/sh
# Keeps an app's bundled web payload identical to the build its site serves, so "the app is not like
# the web" is a failed build instead of a surprise on the phone.
#
#   web-parity.sh <site-url> <payload-dir>            check only: fail if the bundle is not the site's build
#   web-parity.sh <site-url> <payload-dir> --sync     fetch the site's page into the payload dir first
#
# The stamp is the page's own <meta name="build">, which every product site carries. A site that serves
# no stamp cannot be pinned, and that is a failure too: an unpinnable site is how a bundle drifts.
set -e
SITE=$1; DIR=$2; MODE=${3:-check}
[ -n "$SITE" ] && [ -n "$DIR" ] || { echo "usage: web-parity.sh <site-url> <payload-dir> [--sync]"; exit 1; }
[ -d "$DIR" ] || { echo "FAIL: no payload directory at $DIR"; exit 1; }
TMP=$(mktemp -d)
# A timeout or a rate limit is not a parity verdict. Read the status and split it: no answer at all
# (429, 5xx, a connection that never opened) is COULD-NOT-RUN, and a site that answers 404 is a real red,
# because that is the site telling us the page is not there.
code=$(curl -sS --retry 3 --retry-delay 5 --max-time 90 -o "$TMP/index.html" -w '%{http_code}' "$SITE/") || code=000
case "$code" in
  2*) ;;
  429|5*|000) echo "COULD-NOT-RUN: could not read $SITE - it answered $code after three retries; that is the network, not a parity verdict"; exit 3 ;;
  *) echo "FAIL: $SITE answered HTTP $code"; exit 1 ;;
esac
stamp() { tr -d '\n' < "$1" 2>/dev/null | grep -oE '<meta name="build" content="[^"]*"' | head -1 | sed 's/.*content="//;s/"$//'; }
LIVE=$(stamp "$TMP/index.html")
[ -n "$LIVE" ] || { echo "FAIL: $SITE serves no <meta name=\"build\"> stamp, so a bundled copy cannot be pinned to it"; exit 1; }
LIVE_SHA=$(sha256sum "$TMP/index.html" | cut -d' ' -f1)
LIVE_BYTES=$(stat -c%s "$TMP/index.html")
BUNDLED=$(stamp "$DIR/index.html")
echo "site:           $SITE"
echo "site build:     $LIVE"
echo "site sha256:    $LIVE_SHA ($LIVE_BYTES bytes)"
echo "bundled build:  ${BUNDLED:-none}"
if [ "$MODE" = "--sync" ]; then
  cp "$TMP/index.html" "$DIR/index.html"
  # The wrapper serves the payload from one host, so the page's own absolute paths (/icon-192.png,
  # /manifest.webmanifest) resolve inside the app as long as those files are in the payload too.
  refs=$(grep -oE '(src|href)="/[^"]+"' "$DIR/index.html" | sed 's/.*="//;s/"$//' | sort -u || true)
  for p in $refs; do
    name=$(basename "$p")
    case "$p" in
      *.png|*.webmanifest|*.js|*.css|*.json|*.svg|*.ico|*.webp|*.jpg) : ;;
      *) echo "  skip $p (not a payload file the app can open)"; continue ;;
    esac
    pcode=$(curl -sS --retry 3 --retry-delay 5 --max-time 90 -o "$DIR/$name" -w '%{http_code}' "$SITE$p") || pcode=000
    case "$pcode" in
      2*) ;;
      429|5*|000) rm -f "$DIR/$name"; echo "COULD-NOT-RUN: $p answered $pcode after three retries; that is the network, so this payload was not compared"; exit 3 ;;
      *) rm -f "$DIR/$name"; echo "FAIL: the page references $p and the site answered HTTP $pcode for it"; exit 1 ;;
    esac
    echo "  fetched $p -> $name ($(stat -c%s "$DIR/$name") bytes)"
  done
  # The site's page is one self-contained file. These were the old split payload; leaving them in the
  # APK ships dead code that also still says "Sentrix" in user-visible strings the site has since fixed.
  for old_file in app.js i18n.js engine.js catalog.js ota.js sentrix-open.js; do
    [ -f "$DIR/$old_file" ] && { rm -f "$DIR/$old_file"; echo "  dropped $old_file (the live build is one file)"; }
  done
  printf 'site=%s\nbuild=%s\nsha256=%s\nbytes=%s\nfetched=%s\n' \
    "$SITE" "$LIVE" "$LIVE_SHA" "$LIVE_BYTES" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$DIR/build.txt"
  echo "--- payload build line written to $DIR/build.txt"
  cat "$DIR/build.txt"
  BUNDLED=$LIVE
fi
[ "$BUNDLED" = "$LIVE" ] || {
  echo "FAIL: the bundled payload is build '${BUNDLED:-none}' and the site serves '$LIVE'"
  echo "      the app would open a page the site no longer serves; re-run with --sync to bundle the live build"
  exit 1; }
# The stamp is a label the page writes for itself, and it has been observed not to change across two
# deploys while the page grew by thousands of bytes. So the stamp is not the proof: the bytes are. A
# package whose page hashes differently from the page the site serves is refused here, whatever its
# stamp says.
BUNDLED_SHA=$(sha256sum "$DIR/index.html" | cut -d' ' -f1)
echo "bundled sha256: $BUNDLED_SHA"
[ "$BUNDLED_SHA" = "$LIVE_SHA" ] || {
  echo "FAIL: the bundled page hashes to $BUNDLED_SHA ($(stat -c%s "$DIR/index.html") bytes) and the site serves $LIVE_SHA ($LIVE_BYTES bytes), so the package carries a page the site does not serve."
  echo "      The build stamp matched, which is exactly why the hash is the check: the stamp stays put while the bytes move."
  exit 1; }
echo "PASS: the bundled payload is the build the site serves ($LIVE, sha256 $LIVE_SHA, $LIVE_BYTES bytes)"
