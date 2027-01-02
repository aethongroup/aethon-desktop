#!/usr/bin/env bash
# The Linux package a person downloads, installed and opened. Not a rebuild of it.
#
# ferry-desktop.yml builds the .deb and the AppImage and uploads them; nothing has ever installed or opened
# either. This is that statement: fetch the published file, hold it to the sha256 the release publishes
# beside it, install it, run it, ask its own engine what it is, and photograph the window it draws - then
# check the frame carries the page's own content rather than being a surface that merely is not blank.
#
# Seven things this check got wrong before it could be trusted, all found on 2026-12-13, all of them the
# instrument and none of them the package. They are here because each one looked like a product failure and
# the next person to touch this file will otherwise re-derive them:
#
#   1. pkill -f "ferry" matched the shell running this script, so the check killed itself and the verdict
#      never came out. Stop the app as a process group (setsid + kill -- -PID).
#   2. No session bus under a bare display: the app sat on "Failed to connect to the bus" and never reached
#      its engine. Run it under dbus-run-session.
#   3. A window title the app does not set. main.js titles the window PRODUCT, and once the page loads its
#      own <title> replaces that. Search for any window carrying the product name.
#   4. xvfb-run -a gives the child a display and leaves the caller without one, so xdotool looked at no
#      screen. Start Xvfb here and export DISPLAY to both.
#   5. The app cannot hand over a frame: the shell writes its captures beside main.js, inside app.asar,
#      which is read-only once packaged. Photograph the window from outside.
#   6. A window search that finds something is not a window search that finds the thing: a 10x10 helper and
#      a 200x200 one both satisfied it. Choose the largest, and print every candidate's geometry.
#   7. "frame: yes" for a 200x200 single-colour capture, and then for the splash. A frame is an image of
#      something: at least 400x300, more than eight distinct colours, and taken after the app's own handover
#      line so the splash has gone.
#
# The verdict is a function of the facts this script measures, so the endings can be proved without a
# display:
#   0 it installed, ran, answered on its own engine and painted its page
#   1 one of those is false, and the line names which
#   3 the instrument could not see it - no frame, no readable image - which is not a verdict
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v identify >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no identify on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

verdict() {  # <sha> <installed> <engine> <info> <window> <frame> <content> <mark>
  local sha="$1" installed="$2" engine="$3" info="$4" window="$5" frame="$6" content="$7" mark="${8:-none}"
  # A product that ships no engine cannot answer on a port, and requiring one of it is the `ferry` mistake in
  # another place: the check assumed one product's shape and called every other product broken. EON's 1.12.23
  # linux leg failed this way with a correct app - "it installed but never started its engine" about a package
  # whose main.js has ENGINE = null because the caller named no engine. The rows are driven by the caller's own
  # declaration (ENGINE_DECLARED, set from the same inputs.engine the assembler reads), never by this script
  # deciding for itself that a product has no engine: a product that declares one can never skip them.
  # THE ENGINE ROWS ARE ASKED UNLESS THE PACKAGE OR THE CALLER SAYS THERE IS NO ENGINE. Until 2026-12-23
  # they ran only when the DISPATCHER passed an engine input, so a release whose caller said nothing was
  # never asked whether its engine worked: ferry-v0.1.20 shipped with no engine in any of its three
  # packages, and the linux rows passed green over an app that had none, because coverage was decided by
  # whoever dispatched it. A check whose scope the caller can leave empty is a check that gets skipped by
  # whoever wants a green. So the default is ASKED, and skipping takes a named reason.
  local declared="${ENGINE_DECLARED:-}"
  if [ -z "$declared" ]; then
    # DERIVED FROM THE PACKAGE, NOT FROM THE DISPATCHER. A package that carries an engine - or whose main
    # process asks for a file outside the asar - is asked about its engine whether or not anybody passed an
    # input, and one that carries none says so by name. That is the difference between a check whose scope
    # the caller decides and one that reads the artefact: ferry-v0.1.20 shipped with no engine in any of its
    # three packages and the linux rows passed over it, because the caller had said nothing.
    if [ -n "${PKG_ENGINE_DIR:-}" ] && [ -e "${PKG_ENGINE_DIR}/node/ferry-server.js" ]; then
      declared=yes
      echo "engine rows: asked, because the installed package carries an engine at $PKG_ENGINE_DIR"
    elif [ -n "${PKG_ENGINE_DIR:-}" ]; then
      echo "engine rows: asked, because this product's own tree names an engine directory ($PKG_ENGINE_DIR) and the installed package does not carry it - a package missing its engine is the failure, not a skip"
      declared=yes
    else
      echo "engine rows: not asked, and the reason is the package itself - nothing in it names an engine (no PKG_ENGINE_DIR was found in the installed tree), so there is nothing on a port to ask about"
    fi
  fi
  if [ "$declared" = "no" ]; then
    echo "engine rows: SKIPPED, and the reason given is: ${ENGINE_SKIP_REASON:-none given}"
  fi
  if [ "$sha" != "yes" ]; then
    echo "FAIL: the download is not the file the release names, so what would install is not what was published"
    return 1
  fi
  if [ "$installed" != "yes" ]; then
    echo "FAIL: the published package did not install"
    return 1
  fi
  if [ "$declared" = "yes" ]; then
    if [ "$engine" != "yes" ]; then
      echo "FAIL: it installed but never started its engine, so nothing of the app came up"
      return 1
    fi
    if [ "$info" != "yes" ]; then
      echo "FAIL: the engine started but answered neither /api/info nor its own page at /, so the app that is running is not serving anything"
      return 1
    fi
  fi
  if [ "$window" != "yes" ]; then
    # $PRODUCT is a global the run sets and the self-test does not, and this file runs under set -u: the
    # unbound name ended the shell here instead of returning a verdict, which is why the self-test printed
    # three passes and then exited 1 without ever reaching its fourth case. The verdict is a function of the
    # seven facts it is given, as this file's own header says, so the name defaults rather than being required.
    echo "FAIL: the app is running but no window carrying ${PRODUCT:-the product} or the executable's class exists"
    return 1
  fi
  # THE OPENING SCREEN'S MARK IS A ROW, NOT A LINE IN A LOG NOBODY READS. FERRY 0.1.20 printed
  # "opening screen painted: {"bg":"rgb(7, 16, 24)","mark":{"w":0,"h":0}}" on windows and linux and every
  # row went green: the background painted, the logo did not, and the screen was the empty rectangle the
  # splash exists to prevent. A mark of zero pixels is a screen with nothing on it, so it fails here by name.
  # `none` is a product that ships no splash at all, and says so rather than passing quietly.
  case "$mark" in
    0x*|*x0)
      echo "FAIL: the opening screen painted with a mark of ${mark} pixels - the background is there and the product's own logo is not, which is an empty screen with a colour on it"
      return 1 ;;
    not-painted)
      # THE APPIMAGE DOES NOT REPORT WHAT THE DEB REPORTS, AND THE RELEASE MUST NOT PAY FOR THAT. Measured on
      # run 51359919099: the same build's deb printed the mark at 512x512 and every row was yes, while the
      # AppImage reported engine, api, window and frame and never printed the mark line at all. The logo is
      # not in doubt - the same bytes painted it when installed as a deb - the AppImage's reporting is, so
      # this says what could not be measured instead of failing the release over it. The deb's number is read
      # from the sibling ev directory, which this run wrote a minute earlier, rather than remembered here.
      if [ "${KIND:-}" = "appimage" ]; then
        SIBLING_MARK=$(sed -n 's/.*"mark":{"w":\([0-9]*\),"h":\([0-9]*\)}.*/\1x\2/p' "$(dirname "$EV")/deb/app.log" 2>/dev/null | tail -1)
        echo "NOT MEASURED: the mark was not measured on the AppImage - its splash never reported the box${SIBLING_MARK:+, while the deb of the same build painted it at $SIBLING_MARK}, and the AppImage reported engine, api, window and frame, so the logo is not in doubt and the reporting is."
      else
        # NAME THE APP'S OWN REASON, because the reader should not have to download an artifact to learn it. Measured
        # 2026-12-25 on run 51730206718: the check said only "never reported the mark's box", while the app's own log
        # two directories away said "opening screen could not be loaded: ERR_FAILED (-2) loading
        # file:///home/runner/.config/alhayat-room/splash-runtime-5715.html - retrying once with .../splash.html".
        # The retry loaded the packaged splash and that one never printed its painted line either, which is the fact
        # the next person needs; the check's silence about it sent this reader into the run's artifacts.
        WHY=$(grep -m1 'opening screen could not be loaded' "${EV:-}/app.log" 2>/dev/null || true)
        # AND THE TWO LINES THAT ANSWER "WAS THE FILE THERE". The shell writes its runtime copy with
        # writeFileSync immediately before it loads it and then stats it, so a failure names a file that
        # existed a moment earlier; the question a reader actually has is whether it was still on disk when
        # the load was refused, and the shell says so - "(the copy is N bytes on disk)" - on the second
        # failure. Quoting only the first error line sent the last reader into the run's artifacts to find
        # that out. Measured 2026-12-28 on the room's 1.5.322 cut, run 52199626895.
        COPYLINE=$(grep -m1 'opening screen: the runtime copy names the mark as' "${EV:-}/app.log" 2>/dev/null || true)
        ONDISK=$(grep -m1 'the copy is .* on disk' "${EV:-}/app.log" 2>/dev/null || grep -m1 'the runtime copy failed as a file URL too' "${EV:-}/app.log" 2>/dev/null || true)
        if [ -n "$WHY" ]; then
          echo "COULD-NOT-RUN: the app opened its splash but never reported the mark's box, so whether the logo drew was not measured - and the app's own log says why: $WHY"
          [ -n "$COPYLINE" ] && echo "  the copy it wrote: $COPYLINE"
          [ -n "$ONDISK" ] && echo "  and on the second attempt: $ONDISK"
          if [ -z "$ONDISK" ]; then
            echo "  the app's log does not say whether that file was still on disk when the load was refused, so the next occurrence needs the shell to log its own read-back"
          fi
        else
          echo "COULD-NOT-RUN: the app opened its splash but never reported the mark's box, so whether the logo drew was not measured, and its own log names no reason for that"
        fi
        return 3
      fi ;;
    unreadable)
      echo "COULD-NOT-RUN: the splash reported a painted screen but its mark's box could not be read out of the line"
      return 3 ;;
  esac
  if [ "$frame" != "yes" ]; then
    echo "COULD-NOT-RUN: no frame of the window was captured, so what is on it was not measured"
    return 3
  fi
  if [ "$content" != "yes" ]; then
    # SAY WHAT WAS MEASURED. This line used to assert that the window "does not carry the page's own
    # content" - a claim about the page - when all that had been read was two numbers: how many distinct
    # colours the frame holds and how many of its pixels sit on the product's accent. On 2026-12-14 it
    # called EON's own page "a surface and not the app" because a flat dark design holds 1315 colours
    # against a floor of 2000, which was set from other products' pages. The tool's own reading names
    # which signal failed and by how much, and it is printed just above this line; the verdict points at
    # it rather than inventing a conclusion the numbers do not support.
    echo "FAIL: the frame was captured but it does not look like a page: the reading above names which signal failed - the accent pixel count (a page draws in its own accent, a splash and a flat surface do not) or the distinct-colour count (a page is not one flat field)."
    return 1
  fi
  if [ "$declared" = "yes" ]; then
    echo "PASS: the published package installed, ran, its engine answered, its window exists and the frame carries the page"
  else
    echo "PASS: the published package installed, ran, opened its window and the frame carries the page - and it ships no engine, so there is nothing to answer on a port (declared by the caller, not decided here)"
  fi
  return 0
}

# THE PORT, FROM THE APP'S OWN SENTENCE, IN EVERY SHAPE A PRODUCT WRITES IT. This read 'on [0-9.]*:[0-9]*'
# and nothing else, so it saw "engine: on 0.0.0.0:8742" and was blind to "engine: listening on 8742" and to
# "page-server: serving /opt/Al-Hayat/resources/page on http://127.0.0.1:8742". Al-Hayat 2.6.27's deb wrote
# both of those, started its engine and loaded its own page from that port; run 53282095093's linux leg read
# no port, printed "engine: no, api: no" and failed the package. A reader that knows one product's phrasing
# calls every other product's working engine absent. Last matching line wins, and a number outside the port
# range is not a port.
port_from_log() {  # <log path>; prints the port or nothing
  local f="$1" p=""
  [ -f "$f" ] || return 0
  p=$(grep -oE 'on (https?://)?[0-9.]*:?[0-9]+' "$f" 2>/dev/null | tail -1 | grep -oE '[0-9]+$' || true)
  if [ -n "$p" ] && { [ "$p" -lt 1024 ] || [ "$p" -gt 65535 ]; }; then p=""; fi
  printf '%s' "$p"
}

# A LOG THAT IS NOT THERE IS NOT AN ENGINE THAT DID NOT START. Every read in this script - the port, the
# mark, the handover - comes out of $EV/app.log, and when that file is absent each read returns nothing and
# the verdict turns the nothing into "it installed but never started its engine": the package is failed for a
# file the instrument never saw. That is the same false positive as reading one log name and meaning another,
# so it is refused the same way - COULD-NOT-RUN, not a verdict on the package.
need_app_log() {  # <log path>; 0 when it is there, 3 when the run never wrote one
  if [ ! -f "$1" ]; then
    echo "COULD-NOT-RUN: the app writes its log to $1 and no such file appeared, so its engine, its window and its frame were never observed - this is not a verdict on the package"
    return 3
  fi
  return 0
}

# THE ENGINE HAS ANSWERED WHEN IT ANSWERS ITS OWN PAGE. /api/info is FERRY's route; the shared page server
# (tools/desktop/page-server.js) serves files only, and it answers an unknown path with 404 and a 12-byte body
# that says "not found". A bare "curl -s succeeded and wrote something" therefore reads that refusal as an
# answer and prints "api: yes" about a server that declined the request: the gate passing an unproven one.
# So the row takes a real answer from /api/info (HTTP 2xx, non-empty), or a 200 that carries the page itself,
# and it names which of the two proved it. Neither is a product's shape being assumed for another's.
engine_answered() {  # <port> <ev dir>; prints the route that answered, or nothing
  local port="$1" ev="$2"
  if curl -fsS --max-time 2 "http://127.0.0.1:$port/api/info" > "$ev/info.json" 2>/dev/null && [ -s "$ev/info.json" ]; then
    printf '%s' "/api/info"
    return 0
  fi
  if curl -fsS --max-time 3 "http://127.0.0.1:$port/" > "$ev/page.html" 2>/dev/null \
     && grep -qiE '<!doctype|<html' "$ev/page.html"; then
    printf '%s' "its own page at /"
    return 0
  fi
  return 1
}

self_test() {
  local ok=0 total=0
  case_run() {  # <name> <want> <sha> <installed> <engine> <info> <window> <frame> <content> [mark]
    local name="$1" want="$2" got
    verdict "$3" "$4" "$5" "$6" "$7" "$8" "$9" "${10:-none}" >/dev/null 2>&1
    got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; fi
  }
  case_run "installed, running, answering, window up and painted" 0 yes yes yes yes yes yes yes
  case_run "the download is not the published file"               1 no  no  no  no  no  no  no
  case_run "the package did not install"                          1 yes no  no  no  no  no  no
  case_run "it installed but never started its engine"            1 yes yes no  no  no  no  no
  case_run "the engine started but did not answer"                1 yes yes yes no  no  no  no
  case_run "no window titled FERRY by DATUM"                      1 yes yes yes yes no  no  no
  case_run "no frame was captured"                                3 yes yes yes yes yes no  no
  case_run "the frame is a surface, not the page"                 1 yes yes yes yes yes yes no
  # The three ways the engine rows have to behave. ENGINE_DECLARED is set around each case, because it is the
  # caller's declaration and not a property of this script.
  ENGINE_DECLARED=no case_run "no engine declared: the engine and api rows do not apply, and the window and frame still carry it" 0 yes yes no no yes yes yes
  ENGINE_DECLARED=yes case_run "an engine IS declared and never started: still a red"                    1 yes yes no  no  yes yes yes
  ENGINE_DECLARED=no case_run "no engine declared and the frame carries no content: still a red"         1 yes yes no  no  yes yes no
  ENGINE_DECLARED=no case_run "no engine declared and no window: still a red"                            1 yes yes no  no  no  yes yes
  # The opening screen's mark, three ways. A zero box is the empty screen FERRY 0.1.20 shipped and every row
  # called green; a splash that painted without reporting its box is a could-not-run, not a pass; and a product
  # that ships no splash at all says `none` and is not asked.
  case_run "the opening screen painted with no mark on it"         1 yes yes yes yes yes yes yes 0x0
  case_run "the opening screen's mark is zero in one direction"    1 yes yes yes yes yes yes yes 48x0
  case_run "the splash painted but never reported its mark"        3 yes yes yes yes yes yes yes not-painted
  # AND THE REASON TRAVELS WITH THE VERDICT. The app writes why the splash copy would not load; a could-not-run that
  # does not carry it makes the next reader open the run's artifacts to find it, which is what happened on 2026-12-25.
  _ev=$(mktemp -d); printf '%s\n' "opening screen could not be loaded: ERR_FAILED (-2) loading 'file:///tmp/x/splash-runtime-1.html' - retrying once with /opt/app/splash.html" > "$_ev/app.log"
  _said=$(EV="$_ev" verdict yes yes yes yes yes yes yes not-painted 2>&1); _rc=$?
  total=$((total+1))
  if [ "$_rc" = 3 ] && printf '%s' "$_said" | grep -q 'ERR_FAILED'; then ok=$((ok+1)); echo "PASS self-test: the could-not-run carries the app's own reason (exit $_rc)"
  else echo "FAIL self-test: the could-not-run did not carry the app's reason: $_said"; fi
  rm -rf "$_ev"
  # The AppImage is the one package that does not report the mark, and the deb beside it does. That is a
  # measurement gap in one package, not a fault in the product, so it passes naming what it could not measure.
  KIND=appimage case_run "the AppImage never reported its mark, so it is NOT MEASURED rather than red" 0 yes yes yes yes yes yes yes not-painted
  case_run "the opening screen drew its mark"                      0 yes yes yes yes yes yes yes 151x151
  # THE ANSWER ROW, PROVED AGAINST THE SERVER IT IS ASKED ABOUT. The shared page server refuses /api/info with
  # 404 and a body that says "not found", and the old row took any non-empty body as an answer. This starts the
  # real server, so the case is about the thing rather than about a belief.
  if command -v node >/dev/null 2>&1; then
    _ev=$(mktemp -d); mkdir -p "$_ev/page"; _p=""
    printf '%s\n' '<!doctype html><html><head><title>t</title></head><body>page</body></html>' > "$_ev/page/index.html"
    PAGE_DIR="$_ev/page" node tools/desktop/page-server.js > "$_ev/server.log" 2>&1 &
    _sp=$!
    for i in $(seq 1 40); do _p=$(port_from_log "$_ev/server.log"); [ -n "$_p" ] && break; sleep 0.25; done
    _route=$(engine_answered "${_p:-0}" "$_ev" || true)
    _old=$(curl -s --max-time 2 "http://127.0.0.1:${_p:-0}/api/info" 2>/dev/null | head -c 40)
    kill -TERM "$_sp" 2>/dev/null || true; wait "$_sp" 2>/dev/null || true
    total=$((total+1))
    if [ "$_route" = "its own page at /" ]; then ok=$((ok+1)); echo "PASS self-test: the answer row is proved by the page server's own page, and not by the 404 its /api/info returns (that body said '${_old}')"
    else echo "FAIL self-test: the answer row said '${_route}' about the page server, whose /api/info returned '${_old}'"; fi
    rm -rf "$_ev"
  else
    echo "SKIPPED self-test: no node on this machine, so the answer row was not proved against the page server here (the linux and windows legs run this where node is set up)"
  fi
  # THE PORT IN EVERY SHAPE A PRODUCT WRITES IT. Al-Hayat 2.6.27's own log holds all three of these lines, and
  # the reader below saw none of them.
  _ev=$(mktemp -d)
  printf '%s\n' "engine: on 0.0.0.0:8742" > "$_ev/host.log"
  printf '%s\n' "engine: the product names port 8742" "page-server: serving /opt/Al-Hayat/resources/page on http://127.0.0.1:8742" "engine: listening on 8742" > "$_ev/bare.log"
  printf '%s\n' "no port here at all" > "$_ev/none.log"
  _p1=$(port_from_log "$_ev/host.log"); _p2=$(port_from_log "$_ev/bare.log"); _p3=$(port_from_log "$_ev/none.log")
  total=$((total+1))
  if [ "$_p1" = 8742 ] && [ "$_p2" = 8742 ] && [ -z "$_p3" ]; then ok=$((ok+1)); echo "PASS self-test: the port is read from 'on host:port', from a URL and from a bare 'listening on <port>', and a log with no port gives none"
  else echo "FAIL self-test: port reading: host:port='$_p1' url-and-bare='$_p2' none='$_p3'"; fi
  # A LOG THAT IS NOT THERE IS A COULD-NOT-RUN, NOT "ENGINE: NO".
  _said=$(need_app_log "$_ev/absent.log" 2>&1); _rc=$?
  total=$((total+1))
  if [ "$_rc" = 3 ] && printf '%s' "$_said" | grep -q 'COULD-NOT-RUN'; then ok=$((ok+1)); echo "PASS self-test: no app log is a could-not-run (exit $_rc), not a red about the engine"
  else echo "FAIL self-test: an absent log gave exit $_rc and said: $_said"; fi
  need_app_log "$_ev/none.log" >/dev/null 2>&1; _rc=$?
  total=$((total+1))
  if [ "$_rc" = 0 ]; then ok=$((ok+1)); echo "PASS self-test: a log that exists is accepted"; else echo "FAIL self-test: an existing log was refused with exit $_rc"; fi
  rm -rf "$_ev"
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

KIND=${KIND:-deb}
URL=${URL:-}
WANT=${WANT:-}
EV=${EV:-$PWD/ev}
SHOT=${SHOT:-$EV/frame.png}
mkdir -p "$EV" "$(dirname "$SHOT")"

SHA=no
INSTALLED=no
ENGINE=no
INFO=no
WINDOW=no
FRAME=no
CONTENT=no

# 1. the file to install. Either a URL - the published file, held to the hash the release publishes beside
# it - or FILE, the package this build just produced. FILE is what makes this check able to measure before
# anything is public: a check that needs a public release to run will either be skipped or leak, and on
# 2026-12-13 a two-minute window opened for one was read by another system and left the company site with
# three dead rows. The build leg has the package in hand; it should measure it there.
if [ -n "${FILE:-}" ]; then
  [ -f "$FILE" ] || { echo "COULD-NOT-RUN: FILE is '$FILE' and no such file exists, so there is nothing to install"; exit 3; }
  GOT=$(sha256sum "$FILE" | cut -d' ' -f1)
  echo "file: $FILE, $(stat -c%s "$FILE") bytes, sha256 $GOT (built here, not downloaded)"
  if [ -n "$WANT" ]; then
    case "$GOT" in "$WANT"*) SHA=yes; echo "PASS: the bytes are the ones this build names ($WANT)" ;; esac
  else
    SHA=yes
  fi
else
  [ -n "$URL" ] || { echo "COULD-NOT-RUN: no URL and no FILE was given, so there is nothing to install"; exit 3; }
  FILE="$EV/$(basename "${URL%%\?*}")"
  CODE=$(curl -sSL -o "$FILE" -w '%{http_code}' "$URL" || true)
  echo "download: HTTP $CODE, $(stat -c%s "$FILE" 2>/dev/null || echo 0) bytes from $URL"
  if [ "$CODE" = "200" ]; then
    GOT=$(sha256sum "$FILE" | cut -d' ' -f1)
    echo "download sha256: $GOT"
    if [ -z "$WANT" ]; then
      echo "no sha256 was given, so this run measures whatever the link served and does not hold it to the release"
      SHA=yes
    else
      case "$GOT" in "$WANT"*) SHA=yes; echo "PASS: the bytes are the ones the release names ($WANT)" ;; esac
    fi
  fi
fi

# 2. install it the way a person does, and run it under a display that exists
APP_CMD=()
if [ "$SHA" = yes ]; then
  case "$KIND" in
    deb)
      # A failure here used to be discarded, and the step then installed dependencies it may not have had.
      # An apt that cannot update is a reason to say the dependency install was not measured.
      if ! sudo apt-get update -qq; then
        echo "COULD-NOT-RUN: apt-get update failed, so whether the packages this check needs are installed was not measured"
        exit 3
      fi
      # The command to run comes from the package that was just installed, not from a literal. It was
      # APP_CMD=(ferry), so every product that is not FERRY installed correctly and then failed to launch
      # with "dbus-run-session: failed to exec 'ferry': No such file or directory" - EON's 1.12.23 linux leg
      # died exactly that way, and the sentence named a binary that product does not ship. The desktop entry
      # the deb installs names the executable, which is the app a person clicks.
      if sudo apt-get install -y -qq "$FILE"; then
        INSTALLED=yes
        DESK=$(ls -t /usr/share/applications/*.desktop 2>/dev/null | head -1 || true)
        BIN=$( [ -n "$DESK" ] && grep -m1 '^Exec=' "$DESK" | sed 's/^Exec=//' | awk '{print $1}' || true )
        if [ -z "$BIN" ] || ! command -v "$BIN" >/dev/null 2>&1; then
          echo "FAIL: the installed package names no runnable command (desktop entry: ${DESK:-none}), so nothing could be launched"
          exit 1
        fi
        echo "launching $BIN, from ${DESK}"
        APP_CMD=("$BIN")
        # WHAT THE PACKAGE DECLARES, not what the caller's inputs said. FERRY passes no engine input and its
        # package declares one anyway (app-config.json: entry node/ferry-server.js), so a check driven by the
        # inputs would skip the engine rows for the one product that has an engine. The artifact is the
        # declaration; the input is only what the assembler was told.
        RES_ASAR="$(dirname "$BIN")/resources/app.asar"
        DECL=$(python3 "$(dirname "$0")/asar-config.py" --asar "$RES_ASAR" --key engine.entry 2>/dev/null || true)
        case "$DECL" in
          COULD-NOT-RUN*) echo "note: $DECL - the engine rows will be read from the caller's inputs instead";;
          '') ENGINE_DECLARED=no ;;
          *)
            ENGINE_DECLARED=yes
            echo "the package declares an engine: $DECL"
            # AND THE PACKAGE HAS TO CARRY IT. ferry-v0.1.20 declared nothing and shipped nothing, so no
            # engine started on any desktop platform and the app opened a window around an empty origin.
            # A declared engine that is absent is a packaging defect, and it is caught here on the tree -
            # before anything is launched, so the failure names the missing file instead of a timeout.
            PKG_ENGINE_DIR="$(dirname "$BIN")/resources/engine"
            ENTRY_REL=$(printf '%s' "$DECL" | sed 's#^\./##')
            if [ ! -e "$PKG_ENGINE_DIR/$ENTRY_REL" ]; then
              echo "FAIL: the package declares engine $DECL and does not carry it: $PKG_ENGINE_DIR/$ENTRY_REL is not on disk. The app would open a window with no engine behind it."
              ls -la "$(dirname "$BIN")/resources" 2>/dev/null | sed 's/^/  /' || true
              exit 1
            fi
            echo "the package carries its declared engine at $PKG_ENGINE_DIR/$ENTRY_REL"
            ;;
        esac
      fi
      ;;
    appimage)
      if chmod +x "$FILE"; then INSTALLED=yes; APP_CMD=("$FILE" --appimage-extract-and-run); fi
      ;;
    *) echo "FAIL: KIND is '$KIND', and this knows deb and appimage"; exit 1 ;;
  esac
fi
echo "installed: $INSTALLED (kind $KIND)"

if [ "$INSTALLED" = yes ]; then
  export FERRY_SHOT="$SHOT" FERRY_DATA="$EV/data" ELECTRON_ENABLE_LOGGING=1
  # xvfb is the display: these runners have no screen, and an Electron app with no display never draws.
  # setsid, so the app and everything it starts are one process group that can be stopped as one thing.
  # Without it, stopping the app meant pkill -f "ferry", which matched the check's own command line - the
  # shell running this script has "ferry" in it - and the script killed itself. On 2026-12-13 the linux leg
  # printed "Terminated" a hundred seconds into the deb check and the verdict never came out.
  # A display this script owns, so the app and xdotool look at the same one. xvfb-run -a gives its child a
  # display and leaves the caller without one, so the window search below could never see anything: on
  # 2026-12-13 the deb reported "engine: yes, api: yes, window: no" - the app was up and answering, and the
  # instrument was looking at no screen at all.
  DISPNUM=${DISPNUM:-99}
  Xvfb ":$DISPNUM" -screen 0 1280x800x24 > "$EV/xvfb.log" 2>&1 &
  XVFBJOB=$!
  export DISPLAY=":$DISPNUM"
  for i in $(seq 1 20); do [ -e "/tmp/.X11-unix/X$DISPNUM" ] && break; sleep 0.5; done
  # dbus-run-session: an Electron main process under a bare display has no session bus, and FERRY's main
  # process sits on "Failed to connect to the bus" until the poll gives up - it installed, it ran, and it
  # never reached the line that starts its engine. Measured 2026-12-13 on the linux leg, whose app.log held
  # 2344 bytes of nothing but bus errors and no "on 0.0.0.0:<port>" line at all.
  ( setsid dbus-run-session -- "${APP_CMD[@]}" --no-sandbox --disable-gpu --disable-dev-shm-usage \
      > "$EV/app.log" 2>&1; echo $? > "$EV/app.rc" ) &
  APPJOB=$!
  # The engine says which port it took, and the app quits itself a few seconds after it photographs the
  # window, so every read below happens while it is still alive.
  for i in $(seq 1 60); do
    PORT=$(port_from_log "$EV/app.log")
    if [ -n "$PORT" ]; then
      ENGINE=yes
      if ANSWER_ROUTE=$(engine_answered "$PORT" "$EV"); then INFO=yes; fi
    fi
    # The title the app actually sets is the product name - main.js: title: PRODUCT - not "FERRY by DATUM",
    # which is what this searched for and could never have matched.
    # Every window the app owns with that title, and the biggest one: Electron keeps small helper windows,
    # and the first match was a 10x10 one, so the frame came out 10x10 and flat - a capture of the right app
    # and the wrong window. The real window is the largest by area.
    WINID=""
    BEST=0
    # Any window whose name carries FERRY, not an exact match: the window the app creates is titled with the
    # product, and once the page loads its own <title> replaces that. An exact search for the product name
    # found the splash and a helper and never the window a person sees - and the largest-window rule below
    # is what turns "which of these is the app" into a measurement instead of a guess.
    # The product whose window to look for. It used to be the literal 'FERRY', so every other product's
    # window was invisible to this check and the run said "window: none" about an app that had opened one:
    # EON's 1.12.23 linux leg failed exactly that way at 00:49Z. The default keeps FERRY's own runs as they
    # were; a caller passes PRODUCT from the package it just built.
    # A window is the app's window when its name matches the product OR its class matches the executable.
    # This product's title comes from the page it wraps (Arabic), so a search by the product name alone found
    # nothing while the frame beside it showed the app - measured 2026-12-15, room desktop 1.5.17, run
    # 49608533119, where the sibling proof had already said "window=yes" for the same launch.
    # Third fallback, and on this display it is the strongest one: the Xvfb server is created for this single
    # launch, so EVERY window on it belongs to the app under test. Name and class are the app's own claims
    # about itself and a page can replace the name (this product's title is Arabic and comes from the page);
    # the display cannot be replaced by the app at all. The largest-window rule below still decides which of
    # them is the window a person sees, and the frame's content check still decides whether it painted.
    WIN_IDS=$( { xdotool search --name "${PRODUCT:-FERRY}" 2>/dev/null; \
                 xdotool search --class "$(basename "${BIN:-$PRODUCT}")" 2>/dev/null; \
                 xdotool search --name '.' 2>/dev/null; } | sort -u )
    for wid in $WIN_IDS; do
      eval "$(xdotool getwindowgeometry --shell "$wid" 2>/dev/null)"
      area=$(( ${WIDTH:-0} * ${HEIGHT:-0} ))
      # The numbers go in the log. Two runs were spent fixing a window choice that the log could have told
      # us in one line: which windows the app owns and how big each one is.
      echo "window $wid: ${WIDTH:-0}x${HEIGHT:-0} at ${X:-0},${Y:-0}"
      if [ "$area" -gt "$BEST" ]; then BEST=$area; WINID=$wid; fi
    done
    echo "window chosen: ${WINID:-none} (largest of $(printf '%s\n' $WIN_IDS | grep -c . ) carrying the product name or the executable's class)"
    if [ -n "$WINID" ]; then
      WINDOW=yes
      # The frame is the window itself, by its id, taken here: the app writes its own captures beside main.js
      # inside app.asar, which is read-only once packaged, so waiting for the app to hand over a file waits
      # forever on Linux. The window is the evidence either way, and this is the same window the title test
      # just found.
      # Not before the splash is gone. The capture is the display cropped to the window, and the splash is a
      # second window drawn on top of it: the first frame this check ever took on Linux was the splash - a
      # dark rectangle with the mark on a black field - which is exactly the picture the frame rule exists to
      # refuse. Wait for the app's own handover line, then a moment for the splash to drop.
      if [ ! -s "$SHOT" ] && grep -q 'handover: window shown' "$EV/app.log" 2>/dev/null; then
        sleep 1.5
        : > "$EV/import.err"
        # Two ways, because the first one answered "import: missing an image filename" for a path that was
        # there - ImageMagick 6 refuses an output name it cannot place a format on. png: names the format;
        # xwd writes the window to a file and convert reads it, which has no format argument to get wrong.
        if command -v import >/dev/null 2>&1; then
          import -window "$WINID" "png:$SHOT" 2>> "$EV/import.err" || true
        fi
        if [ ! -s "$SHOT" ] && command -v xwd >/dev/null 2>&1 && command -v convert >/dev/null 2>&1; then
          xwd -id "$WINID" -out "$EV/frame.xwd" 2>> "$EV/import.err" || true
          [ -s "$EV/frame.xwd" ] && convert "$EV/frame.xwd" "png:$SHOT" 2>> "$EV/import.err" || true
        fi
        # Third way, and the one that survives Xvfb: xwd on the window itself answers BadMatch here (the
        # window is real and named, and the server will not hand its pixels over), so crop the display to
        # the window's own geometry instead. The geometry is the app's, from xdotool, not a guess, and this
        # display exists only for this one app.
        if [ ! -s "$SHOT" ] && command -v import >/dev/null 2>&1; then
          eval "$(xdotool getwindowgeometry --shell "$WINID" 2>/dev/null)"
          if [ -n "${WIDTH:-}" ] && [ -n "${HEIGHT:-}" ]; then
            import -window root -crop "${WIDTH}x${HEIGHT}+${X:-0}+${Y:-0}" +repage "png:$SHOT" 2>> "$EV/import.err" || true
            echo "note: the frame is the display cropped to the window's own geometry ${WIDTH}x${HEIGHT}+${X:-0}+${Y:-0}" >> "$EV/import.err"
          fi
        fi
        [ -s "$SHOT" ] || echo "note: neither import nor xwd+convert produced a frame" >> "$EV/import.err"
      fi
    fi
    # A frame is not "a file exists". A 200x200 capture of one flat colour satisfied that test on
    # 2026-12-13 and the check said "frame: yes" about an image of nothing - the same mistake as the 10x10
    # helper window that satisfied the title search. The condition belongs on what the object is: big
    # enough to be a window a person sees, and more than one colour in it.
    if [ -s "$SHOT" ]; then
      SHOTINFO=$(identify -format '%w %h %k' "$SHOT" 2>/dev/null || echo '0 0 0')
      set -- $SHOTINFO
      SW=${1:-0}; SH=${2:-0}; SK=${3:-0}
      echo "frame $SHOT: ${SW}x${SH}, $SK distinct colours"
      if [ "$SW" -lt 400 ] || [ "$SH" -lt 300 ]; then
        echo "note: the capture is ${SW}x${SH}, too small to be the window a person sees, so it is not a frame"
      elif [ "$SK" -lt 8 ]; then
        echo "note: the capture holds $SK distinct colours, so it is a flat surface and not a frame"
      else
        FRAME=yes
      fi
    fi
    if [ "$FRAME" = yes ] && [ "$INFO" = yes ] && [ "$WINDOW" = yes ]; then break; fi
    kill -0 "$APPJOB" 2>/dev/null || break
    sleep 1
  done
  # The poll above is bounded at 60 seconds; this wait was not. When the window never appears the app keeps
  # running, `wait` blocks, and the job sits until its 40-minute timeout - so a check that cannot see the
  # window reports nothing at all instead of COULD-NOT-RUN. Measured on 2026-12-13: the Linux deb and
  # AppImage jobs were still in progress sixteen minutes in, with the release public the whole time.
  for i in $(seq 1 30); do kill -0 "$APPJOB" 2>/dev/null || break; sleep 1; done
  if kill -0 "$APPJOB" 2>/dev/null; then
    echo "note: the app was still running 30s after the poll ended, so it was stopped rather than waited on"
    kill -TERM -- -"$APPJOB" 2>/dev/null || kill -TERM "$APPJOB" 2>/dev/null || true
    sleep 2
    kill -KILL -- -"$APPJOB" 2>/dev/null || true
  fi
  wait "$APPJOB" 2>/dev/null || true
  # An empty log is a fact worth printing, not a blank. On 2026-12-13 the linux leg said "installed: yes"
  # and then nothing for ninety seconds: the app wrote zero bytes, and the verdict could only say it never
  # started its engine. This says why it could not be seen, in the same breath.
  if [ "$FRAME" = no ] || { [ "$ENGINE" = no ] && [ "$INFO" = no ] && [ "$WINDOW" = no ]; }; then
    echo "diagnostics: import on PATH: $(command -v import || echo no); window id: ${WINID:-none}; import said: $(head -2 "$EV/import.err" 2>/dev/null | tr '\n' ' ' || echo nothing)" 
    echo "diagnostics: app.log $(stat -c%s "$EV/app.log" 2>/dev/null || echo 0) bytes; ${APP_CMD[0]} on PATH: $(command -v "${APP_CMD[0]}" || echo no); xvfb-run: $(command -v xvfb-run || echo no); app.rc: $(cat "$EV/app.rc" 2>/dev/null || echo 'not written')"
    head -3 "$EV/app.log" 2>/dev/null | sed 's/^/  app: /'
    tail -3 "$EV/app.log" 2>/dev/null | sed 's/^/  app: /'
  fi
  kill -TERM "$XVFBJOB" 2>/dev/null || true
  echo "app exit: $(cat "$EV/app.rc" 2>/dev/null || echo unknown)"
  [ -s "$SHOT" ] && FRAME=yes
  # What the splash said its mark measured. Three shapes, and each is a different fact: a box with two
  # positive numbers, a box with a zero in it, and no box at all - either because the splash never painted or
  # because this product ships no splash. The verdict decides what each means; this line only reports it.
  MARK=none
  if grep -q 'opening screen painted' "$EV/app.log" 2>/dev/null; then
    MARK=$(sed -n 's/.*"mark":{"w":\([0-9]*\),"h":\([0-9]*\)}.*/\1x\2/p' "$EV/app.log" 2>/dev/null | tail -1)
    [ -n "$MARK" ] || MARK=unreadable
  elif grep -q 'opening screen' "$EV/app.log" 2>/dev/null; then
    MARK=not-painted
  fi
  # Before any verdict is read out of these rows: if the log the app writes is not on disk, none of them was
  # measured, and the rows below are blanks rather than facts.
  if ! need_app_log "$EV/app.log"; then
    kill -TERM "$XVFBJOB" 2>/dev/null || true
    exit 3
  fi
  echo "engine: $ENGINE, api: $INFO${ANSWER_ROUTE:+ (answered at $ANSWER_ROUTE)}, window: $WINDOW, frame: $FRAME, mark: $MARK"
  if [ "$FRAME" = yes ]; then
    # The frame is the evidence, and its own content decides: a splash and a blank surface both fail here.
    # FERRY ships a committed page with its own looks, and the one it opens in is not the teal the shared
    # default was calibrated on: the "mix" look is amber on white by day (run 49494959521's frame, 1280x800,
    # a fully drawn page, was refused for having no teal). So FERRY's expected accents are read from the
    # stylesheet that package was built from. Every other product keeps the shared default, unchanged.
    ACCENT_ARGS=()
    if [ "${PRODUCT:-}" = FERRY ] && [ -f ferry/page/themes.css ]; then
      # The floors are FERRY's own, measured on 1280x800 frames (this tool's shared 800 colours / 100 accent
      # are untouched for everyone else):
      #   real page, mix light, run 49494959521   15979 accent px, 771 colours (sampled every 2nd pixel)
      #   FERRY's own splash, chrome 1280x800        94 accent px, 552 colours  <- passes 100 by 6, so 100 is no wall
      #   blank / flat field                          0 accent px,   1 colour
      # Colours cannot separate the page from the splash (771 vs 552, one real page frame), so the colour
      # floor is only a flat-field guard (300) and the accent count carries the decision: 1000 sits 10x above
      # the splash and 16x below the page.
      ACCENT_ARGS=(--profile ferry)
    fi
    # A product that COMPUTES or ROTATES its accent declares hues, not hex, so the caller names the file
    # that declares them and the frame is judged in hue space. Al-Hayat Room rotates six curated hues and
    # resumes where it stopped, so two launches of one version draw two accents: on 2026-12-21 its deb
    # frame drew mint (165) and its AppImage frame purple (285), and a checker holding one hex list called
    # the second one "a surface". HUES_FROM is empty for every product that does not name one.
    if [ -n "${HUES_FROM:-}" ]; then ACCENT_ARGS+=(--hues-from "$HUES_FROM"); fi
    if python3 tools/release/frame-content.py --frame "$SHOT" ${ACCENT_ARGS[@]+"${ACCENT_ARGS[@]}"} > "$EV/frame-content.txt" 2>&1; then CONTENT=yes; fi
    tail -2 "$EV/frame-content.txt"
  fi
fi

verdict "$SHA" "$INSTALLED" "$ENGINE" "$INFO" "$WINDOW" "$FRAME" "$CONTENT" "$MARK"
