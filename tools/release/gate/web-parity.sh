#!/bin/sh
# AND ONE MORE THING WEARS IT. The phone dock and the desktop dock are two components that agree on the pins
# and disagree on the label: the phone's pin labels are display:none at 844x364 (site.html, the rule beside
# #mdock.shell-bar .tb-pin .tb-lab). So a change to the desktop label does not reach the phone dock, and a
# check that reads one of them says nothing about the other. Found 2026-12-14 while measuring dock-label
# contrast: at the desktop size the phone dock rendered five pins and zero visible labels, and the labels the
# gate measures came from the desktop shell. Compare like with like, and name which dock a reading came from.
#
# Two different things wear the same word "parity", and conflating them deleted an app.
#
# A WRAPPER's payload is a snapshot of its site, so the payload must equal what the site serves today:
#
#   web-parity.sh <site-url> <payload-dir>            check only: fail if the bundle is not the site's build
#   web-parity.sh <site-url> <payload-dir> --sync     fetch the site's page into the payload dir first
#
# An APP's payload is its own program. It has its own index.html and its own modules, and the site is a
# different surface for a different place. For that one the job is not "equal the site" but "carries the
# build it says it carries":
#
#   web-parity.sh --own-page <payload-dir>            the payload keeps its own page; every local file
#                                                    that page references must be present
#
# Why the second mode exists: on 2026-12-08 the sync path was pointed at IDENT's Android payload, which
# is an app, and it dropped app.js, i18n.js, engine.js, catalog.js, ota.js and sentrix-open.js because
# "the site's page is one self-contained file". That was true of the stale "Sentrix" strings in a split
# payload and false of the engine: engine.js is the offline executor the app runs with no network. Two
# APKs shipped without it. A gate that makes a native app equal a web console is a gate that deletes the
# app; the fix for a stale string is the string, not the module that carries it.
#
# The stamp in the wrapper modes is the page's own <meta name="build">, which every product site carries.
# A site that serves no stamp cannot be pinned, and that is a failure too: an unpinnable site is how a
# bundle drifts.
set -e

# --self-test: every refusal below is proved by a case, and each case names the rule it expects.
#
# This gate had twelve refusals and no case that made any of them happen, which is the shape that let its
# sibling pass on Chrome's first-run screen. The wrong input here is the right shape with the wrong content:
# a real payload directory against a real page, differing in exactly one thing - a missing file, a build that
# moved, bytes that moved under a stamp that did not. The site is a loopback server, so the case measures this
# script and not the internet.
if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  bad=0
  # The server is started after the directories exist: a --directory that is not there answers 404 for
  # everything, which would make every case below a site-status case and prove none of them.
  mkdir -p "$T/site" "$T/ok" "$T/nopage" "$T/noref" "$T/missingref" "$T/diffbuild" "$T/diffbytes" "$T/nostamp"
  PORT=""
  for p in 8731 8732 8733 8734 8735 8736 8737 8738 8739 8740; do
    (python3 -m http.server "$p" --bind 127.0.0.1 --directory "$T/site" >/dev/null 2>&1 &) 
    sleep 0.4
    if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$p/"; then PORT=$p; break; fi
  done
  [ -n "$PORT" ] || { echo "SELF-TEST: no loopback port would answer, so nothing was measured"; exit 3; }
  SITE="http://127.0.0.1:$PORT"
  case_() {  # name expected-slug command...
    want=$1; shift
    # `out=$(cmd); rc=$?` dies here under set -e, because the failing substitution is itself the command.
    out=$("$@" 2>&1) && rc=0 || rc=$?
    if [ "$rc" = 0 ]; then echo "SELF-TEST FAIL: $want was accepted, so that rule refuses nothing"; bad=$((bad+1)); return; fi
    if ! printf '%s' "$out" | grep -qF "FAIL [$want]"; then
      echo "SELF-TEST FAIL: refused, but not by [$want], so this case proves nothing about it: $(printf '%s' "$out" | grep -m1 FAIL)"; bad=$((bad+1)); return
    fi
    echo "case ok      [$want]"
  }
  printf '<!DOCTYPE html><html><head><meta name="build" content="vAAAAAAA"></head><body><script src="engine.js"></script></body></html>' > "$T/site/index.html"
  printf 'engine
' > "$T/site/engine.js"
  cp "$T/site/index.html" "$T/ok/index.html"; cp "$T/site/engine.js" "$T/ok/engine.js"
  printf '<!DOCTYPE html><html><head><meta name="build" content="vBBBBBBB"></head><body><script src="engine.js"></script></body></html>' > "$T/diffbuild/index.html"
  printf 'engine
' > "$T/diffbuild/engine.js"
  printf '<!DOCTYPE html><html><head><meta name="build" content="vAAAAAAA"></head><body><script src="engine.js"></script><!-- two bytes --></body></html>' > "$T/diffbytes/index.html"
  printf 'engine
' > "$T/diffbytes/engine.js"
  printf '<!DOCTYPE html><html><head><meta name="build" content="vAAAAAAA"></head><body><script src="gone.js"></script></body></html>' > "$T/missingref/index.html"
  printf '<!DOCTYPE html><html><head><meta name="build" content="vAAAAAAA"></head><body>no local file</body></html>' > "$T/noref/index.html"
  mkdir -p "$T/site/nostamp"
  printf '<!DOCTYPE html><html><head></head><body>no stamp</body></html>' > "$T/site/nostamp/index.html"

  case_ no-payload-dir "$0" "$SITE" "$T/nothing-here"
  case_ no-page "$0" --own-page "$T/nopage"
  case_ missing-refs "$0" --own-page "$T/missingref"
  case_ no-refs "$0" --own-page "$T/noref"
  case_ site-status "$0" "$SITE/not-there" "$T/ok"
  case_ no-site-stamp "$0" "$SITE/nostamp" "$T/ok"
  case_ build-differs "$0" "$SITE" "$T/diffbuild"
  case_ bytes-differ "$0" "$SITE" "$T/diffbytes"

  out=$("$0" "$SITE" "$T/ok" 2>&1) || { echo "SELF-TEST FAIL: the honest payload was refused: $out"; bad=$((bad+1)); }
  printf '%s' "$out" | grep -q 'PASS: the bundled payload is the build the site serves' || { echo "SELF-TEST FAIL: the honest payload did not pass: $out"; bad=$((bad+1)); }
  echo "case ok      the honest payload passes"
  pkill -f "http.server $PORT" 2>/dev/null || true
  [ "$bad" = 0 ] && { echo "web-parity self-test: 9 of 9 cases behave"; exit 0; }
  echo "web-parity self-test: $bad case(s) wrong"; exit 1
fi

if [ "$1" = "--own-page" ]; then
  MODE=own-page
  DIR=$2
  [ -n "$DIR" ] || { echo "usage: web-parity.sh --own-page <payload-dir>"; exit 1; }
else
  SITE=$1; DIR=$2; MODE=${3:-check}
  [ -n "$SITE" ] && [ -n "$DIR" ] || { echo "usage: web-parity.sh <site-url> <payload-dir> [--sync] | web-parity.sh --own-page <payload-dir>"; exit 1; }
fi
[ -d "$DIR" ] || { echo "FAIL [no-payload-dir]: no payload directory at $DIR"; exit 1; }

if [ "$MODE" = "own-page" ]; then
  PAGE=$DIR/index.html
  [ -f "$PAGE" ] || { echo "FAIL [no-page]: no $PAGE in the payload, so this package cannot say which build it carries"; exit 1; }
  # Every local file the app's own page asks for has to be in the payload. This is the check that would
  # have caught the deleted engine: the page references engine.js, and the payload no longer had it.
  refs=0
  missing=0
  for r in $(grep -oE '(src|href)="[^"]+"' "$PAGE" | sed 's/.*="//;s/"$//' | sort -u); do
    case "$r" in
      http://*|https://*|//*|data:*|'#'*) continue ;;
    esac
    refs=$((refs + 1))
    if [ ! -f "$DIR/${r#/}" ]; then
      echo "FAIL [missing-ref]: the page references $r and the payload has no such file"
      missing=$((missing + 1))
    fi
  done
  [ "$missing" = 0 ] || { echo "FAIL [missing-refs]: $missing file(s) the app's own page needs are missing from $DIR, so the package would open without them"; exit 1; }
  [ "$refs" -gt 0 ] || { echo "FAIL [no-refs]: the page at $PAGE references no local file at all, which is not an app payload"; exit 1; }
  OWN_SHA=$(sha256sum "$PAGE" | cut -d' ' -f1)
  OWN_BYTES=$(stat -c%s "$PAGE")
  # WHERE THE BUILD LINE GOES, and why it is not simply the payload directory.
  #
  # The APK needs assets/build.txt inside its payload - ident-verify.sh reads it out of the zip and compares
  # it with the page's own sha256 - so the ident build passes --write-build-line and the file lands where the
  # package needs it. Everything else gets a temporary file, because a check that writes into the tree it
  # measures has a second run that measures something different from its first, and on 2026-12-21 running
  # this gate on this repository left an untracked build.txt behind.
  OUTDIR=$DIR
  if [ "${3:-}" != "--write-build-line" ] && [ "${2:-}" != "--write-build-line" ]; then
    OUTDIR=$(mktemp -d)
  fi
  printf 'site=app\nbuild=own-page/%s\nsha256=%s\nbytes=%s\nfetched=%s\n' \
    "$(printf '%s' "$OWN_SHA" | cut -c1-7)" "$OWN_SHA" "$OWN_BYTES" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$OUTDIR/build.txt"
  echo "PASS: the payload carries its own page - $refs local file(s) referenced, all present; page sha256 $OWN_SHA ($OWN_BYTES bytes)"
  echo "      build line written to $OUTDIR/build.txt: build=own-page/$(printf '%s' "$OWN_SHA" | cut -c1-7)"
  exit 0
fi
TMP=$(mktemp -d)
# A timeout or a rate limit is not a parity verdict. Read the status and split it: no answer at all
# (429, 5xx, a connection that never opened) is COULD-NOT-RUN, and a site that answers 404 is a real red,
# because that is the site telling us the page is not there.
code=$(curl -sS --retry 3 --retry-delay 5 --max-time 90 -o "$TMP/index.html" -w '%{http_code}' "$SITE/") || code=000
case "$code" in
  2*) ;;
  429|5*|000) echo "COULD-NOT-RUN: could not read $SITE - it answered $code after three retries; that is the network, not a parity verdict"; exit 3 ;;
  *) echo "FAIL [site-status]: $SITE answered HTTP $code"; exit 1 ;;
esac
stamp() { tr -d '\n' < "$1" 2>/dev/null | grep -oE '<meta name="build" content="[^"]*"' | head -1 | sed 's/.*content="//;s/"$//'; }
LIVE=$(stamp "$TMP/index.html")
[ -n "$LIVE" ] || { echo "FAIL [no-site-stamp]: $SITE serves no <meta name=\"build\"> stamp, so a bundled copy cannot be pinned to it"; exit 1; }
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
      *) rm -f "$DIR/$name"; echo "FAIL [ref-status]: the page references $p and the site answered HTTP $pcode for it"; exit 1 ;;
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
  echo "FAIL [build-differs]: the bundled payload is build '${BUNDLED:-none}' and the site serves '$LIVE'"
  echo "      the app would open a page the site no longer serves; re-run with --sync to bundle the live build"
  exit 1; }
# The stamp is a label the page writes for itself, and it has been observed not to change across two
# deploys while the page grew by thousands of bytes. So the stamp is not the proof: the bytes are. A
# package whose page hashes differently from the page the site serves is refused here, whatever its
# stamp says.
BUNDLED_SHA=$(sha256sum "$DIR/index.html" | cut -d' ' -f1)
echo "bundled sha256: $BUNDLED_SHA"
[ "$BUNDLED_SHA" = "$LIVE_SHA" ] || {
  echo "FAIL [bytes-differ]: the bundled page hashes to $BUNDLED_SHA ($(stat -c%s "$DIR/index.html") bytes) and the site serves $LIVE_SHA ($LIVE_BYTES bytes), so the package carries a page the site does not serve."
  echo "      The build stamp matched, which is exactly why the hash is the check: the stamp stays put while the bytes move."
  exit 1; }
echo "PASS: the bundled payload is the build the site serves ($LIVE, sha256 $LIVE_SHA, $LIVE_BYTES bytes)"
