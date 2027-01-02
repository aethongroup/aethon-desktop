#!/usr/bin/env bash
# Does the .deb this leg built actually start, for a person, on a machine that is not root?
#
# The package can install perfectly and still not run: chrome-sandbox at 0755 makes Electron refuse to
# start with "The SUID sandbox helper binary was found, but is not configured correctly". Every check this
# lane had launched the app with --no-sandbox, which is precisely the flag that hides this, so four
# published products passed every gate and none of them opened on a current Ubuntu.
#
# So this launches the way a person does - the command from the desktop entry the package installed, no
# --no-sandbox - under a display that exists, and photographs the window. Then it plants the defect on
# purpose: chmod 0755 on the installed helper, launch again, and require that launch to fail. If the second
# launch works, this machine cannot see the defect and the pass above means nothing, so it says so instead.
#
#   deb-sandbox-proof.sh --deb FILE --ev DIR --product NAME
#   exit 0 proved, 1 failed, 3 could not measure
set -uo pipefail

DEB= ; EV= ; PRODUCT=
while [ $# -gt 0 ]; do
  case "$1" in
    --deb) DEB="$2"; shift 2 ;;
    --ev) EV="$2"; shift 2 ;;
    --product) PRODUCT="$2"; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$DEB" ] && [ -n "$EV" ] && [ -n "$PRODUCT" ] || { echo "usage: deb-sandbox-proof.sh --deb FILE --ev DIR --product NAME"; exit 2; }
[ -f "$DEB" ] || { echo "FAIL: no package at $DEB"; exit 1; }
mkdir -p "$EV"

SUDO=
_uid=$(id -u)
[ -n "$_uid" ] || { echo "COULD-NOT-RUN: id -u answered nothing, so whether this proof runs as root is unknown"; exit 3; }
[ "$_uid" = 0 ] || SUDO=sudo

# 1. install it the way a person does
if ! $SUDO apt-get update -qq; then echo "COULD-NOT-RUN: apt-get update failed, so the install was not measured"; exit 3; fi
if ! $SUDO apt-get install -y -qq "$DEB" > "$EV/install.log" 2>&1; then
  echo "FAIL: the package did not install; see $EV/install.log"
  tail -20 "$EV/install.log" | sed 's/^/  /'
  exit 1
fi
echo "installed $(basename "$DEB")"

# 2. the mode the postinst left behind, read off the installed tree
SB=$(ls /opt/*/chrome-sandbox 2>/dev/null | head -1)
[ -n "$SB" ] || { echo "FAIL: no chrome-sandbox under /opt after the install"; exit 1; }
MODE=$(stat -c %a "$SB")
OWNER=$(stat -c '%U:%G' "$SB")
echo "installed helper: $SB owner $OWNER mode $MODE"
[ "$MODE" = 4755 ] || { echo "FAIL: $SB is $MODE after a real install, so the app it belongs to cannot start"; exit 1; }
# 4755 owned by anyone but root is worse than 0755: it makes a SUID binary out of a file an ordinary user can
# replace. The package archive records the file as 0/0 and dpkg extracts it that way, so this is expected to
# hold without the after-install script saying so - the point of reading it here is that the day it stops
# holding, the proof says so instead of a note somewhere claiming it was fine.
[ "$OWNER" = root:root ] || { echo "FAIL: $SB is owned by $OWNER, so a 4755 helper is a SUID binary an ordinary user can replace - worse than the 0755 this fix was written for"; exit 1; }

# Which command does this package actually install?
#
# This used to be `awk '{print $1}'` on the desktop entry's Exec line, which reads "/opt/Al-Hayat" out of
# Exec=/opt/Al-Hayat Room/al-hayat-room and then reports COULD-NOT-RUN because a directory is not a
# command. Measured 2026-12-15 on run 49571721827: the linux leg of the Al-Hayat Room desktop release
# exited 3 for a package that had installed perfectly, and the finalize job behind it then had no asset
# to publish. A name with a space in it is not an edge case; it is this product.
#
# So the desktop entry is only a hint. The package's own file list is the answer: dpkg -L names every
# file it installed, and the command is the executable one it puts in a bin directory.
resolve_app_bin() { # resolve_app_bin <desktop-entry-or-empty> <package-or-empty>
  local desk=$1 pkg=$2 exec_line cand f
  if [ -n "$desk" ]; then
    exec_line=$(grep -m1 '^Exec=' "$desk" 2>/dev/null | sed 's/^Exec=//' || true)
    # Field codes (%U, %F, %i...) are not part of the command.
    exec_line=$(printf '%s' "$exec_line" | sed 's/[[:space:]]*%[a-zA-Z]//g')
    # A quoted command keeps its spaces; an unquoted one is the whole line, because the path itself may
    # carry spaces. Both are tried as a path before falling back to the package.
    for cand in "$(printf '%s' "$exec_line" | sed 's/^["'"'"']//; s/["'"'"']$//')" "$(printf '%s' "$exec_line" | sed 's/^["'"'"']//; s/["'"'"']$//' | cut -d' ' -f1)"; do
      [ -n "$cand" ] && [ -x "$cand" ] && { printf '%s\n' "$cand"; return 0; }
    done
  fi
  if [ -n "$pkg" ]; then
    dpkg -L "$pkg" 2>/dev/null | while IFS= read -r f; do
      case "$f" in
        */chrome-sandbox|*.so|*.so.*|*.pak|*.bin|*/locales/*|*/resources/*) continue ;;
      esac
      if [ -f "$f" ] && [ -x "$f" ]; then printf '%s\n' "$f"; break; fi
    done | head -1
    return 0
  fi
  return 0
}

DESK=$(ls -t /usr/share/applications/*.desktop 2>/dev/null | head -1 || true)
PKG=$( [ -n "$DESK" ] && dpkg -S "$DESK" 2>/dev/null | cut -d: -f1 | head -1 || true)
BIN=$(resolve_app_bin "$DESK" "$PKG")
# Two different things were one line: a package that names no command, and a runner that does not have the
# command the package names. The first is a defect in the package; the second is this machine, and the fleet's
# scheme says so - 0 pass, 1 fail, 3 could-not-measure. It used to exit 1 for both, so a runner without the
# app installed reported the package as broken.
[ -n "$BIN" ] || { echo "FAIL: the package names no runnable command (desktop entry: ${DESK:-none}, package: ${PKG:-unknown})"; exit 1; }
[ -x "$BIN" ] || { echo "COULD-NOT-RUN: the package names $BIN, which is not installed on this machine, so whether it launches was not measured"; exit 3; }
echo "launching $BIN from $DESK, with no --no-sandbox"

DISPNUM=${DISPNUM:-97}
Xvfb ":$DISPNUM" -screen 0 1280x800x24 > "$EV/xvfb.log" 2>&1 &
XVFBJOB=$!
export DISPLAY=":$DISPNUM"
for i in $(seq 1 20); do [ -e "/tmp/.X11-unix/X$DISPNUM" ] && break; sleep 0.5; done

shoot() { # <png> -> 0 if a frame was written
  local out="$1"
  if command -v import >/dev/null 2>&1; then import -window root "$out" 2>/dev/null && [ -s "$out" ] && return 0; fi
  if command -v scrot >/dev/null 2>&1; then scrot -o "$out" 2>/dev/null && [ -s "$out" ] && return 0; fi
  if command -v xwd >/dev/null 2>&1 && command -v convert >/dev/null 2>&1; then
    xwd -root -silent 2>/dev/null | convert xwd:- "$out" 2>/dev/null && [ -s "$out" ] && return 0
  fi
  return 1
}

launch() { # <tag> -> starts the app, waits for a window, photographs it; sets WINDOW and SHOT
  # Split, not one `local` line: bash expands every word of the local command before it assigns any of them,
  # so `local tag="$1" log="$EV/app-$tag.log"` read an unset global $tag under set -u and died at that line
  # (run 49248057577, "line 72: tag: unbound variable") before the app was ever started.
  local tag
  local log
  local png
  tag="$1"
  log="$EV/app-$tag.log"
  png="$EV/frame-$tag.png"
# A window is the app's window whether or not its title is the product name. The title of this product's
# window comes from the page it wraps (Arabic "الحياة"), so a search by the product name finds nothing while
# the frame beside it shows the app - measured 2026-12-15 on room desktop 1.5.16, run 49606655235, where the
# app's own log said "handover: window shown after 575ms, visible=true" and the shot was the login screen.
# The class is the executable's own name, which electron sets for every product.
window_present() {
  command -v xdotool >/dev/null 2>&1 || return 1
  [ -n "$(xdotool search --name "$PRODUCT" 2>/dev/null | head -1)" ] && return 0
  [ -n "$(xdotool search --class "$(basename "$BIN")" 2>/dev/null | head -1)" ] && return 0
  return 1
}
  WINDOW=no; SHOT=no
  # Software rendering, forced, for the same reason LUCID's leg forces it: Xvfb has no GPU, and Electron's GPU
  # process dies on this image with "GPU process launch failed: error_code=1002" and then
  # "FATAL:gpu_data_manager_impl_private.cc(423)] GPU process isn't usable. Goodbye." - which kills the renderer
  # and leaves a window with nothing in it. Measured 2026-12-14 on Nur 1.12.25's linux leg (run 49378729480,
  # ev/sandbox/app-first.log): window shown after 1572ms, "page finished loading", then the renderer killed and
  # the frame empty. That was read as a product defect; it is the harness, so the launch asks for software
  # rendering and the log records the flags it ran with.
  local gl_flags="--disable-gpu --use-gl=swiftshader --disable-software-rasterizer=0"
  export AETHON_NOGPU=1
  echo "launch flags: $gl_flags (AETHON_NOGPU=1)"
  ( setsid dbus-run-session -- "$BIN" $gl_flags > "$log" 2>&1; echo $? > "$EV/app-$tag.rc" ) &
  local job=$!
  for i in $(seq 1 40); do
    # The window the app sets its own product name on, the way the lane's other check finds it.
    if window_present; then WINDOW=yes; break; fi
    if grep -q 'SUID sandbox helper' "$log" 2>/dev/null; then break; fi
    sleep 0.5
  done
  # Wait for the PAGE, not just for a window. The app shows a splash first, and the frame taken two seconds
  # after the window appeared was the splash - a logo on a dark background, which the content checker passes
  # because it has colour in it. Measured on run 49255099468: the frame I reported as the Home screen was the
  # opening screen, and the shell's own log had said "page finished loading" and "handover: window shown"
  # before the shot was taken.
  # The rescue: if the GPU process died anyway - the flags above are a request, not a guarantee - start it once
  # more. The Windows leg has the same step for the same reason; a dead GPU process is the harness, and a run
  # that ends there measures nothing while looking like a product failure.
  if grep -qE "GPU process isn't usable|GPU process launch failed" "$log" 2>/dev/null; then
    echo "GPU rescue: the GPU process died, so this launch is restarted in software mode"
    pkill -f "$BIN" 2>/dev/null || true
    sleep 2
    ( setsid dbus-run-session -- "$BIN" --disable-gpu --use-gl=swiftshader --disable-software-rasterizer=0 --in-process-gpu > "$log.rescue" 2>&1; echo $? > "$EV/app-$tag.rc" ) &
    log="$log.rescue"
    for i in $(seq 1 40); do
      if window_present; then WINDOW=yes; break; fi
      sleep 0.5
    done
  fi
  local loaded=no
  for i in $(seq 1 30); do
    if grep -q 'page finished loading' "$log" 2>/dev/null && grep -q 'handover: window shown' "$log" 2>/dev/null; then loaded=yes; break; fi
    sleep 1
  done
  if [ "$loaded" = yes ]; then echo "page loaded: $(grep -m1 'handover: window shown' "$log")"; else echo "note: the app's log never said the page finished loading in 30s, so this frame may be the opening screen"; fi
  sleep 2
  if shoot "$png"; then SHOT=yes; fi
  # The full path, not the basename: 'eon' appears in the runner's own paths, and a pkill on the bare name is
  # how the other check killed the shell that was running it.
  pkill -f "$BIN" 2>/dev/null || true
  kill "$job" 2>/dev/null || true
  # Wait for the window to actually go before the next launch looks for one. In run 49248740510 the first
  # app was stopped with SIGTERM and its window was still on the display when the control launch searched,
  # so the control row read "window=yes" about a window that belonged to the fixed launch. The control's
  # decisive signal is the error line, but a field that reports the previous launch's window is a fact
  # nobody can use, so this clears it and says so when it cannot.
  local gone=no
  for i in $(seq 1 20); do
    if ! window_present; then gone=yes; break; fi
    sleep 0.5
  done
  [ "$gone" = yes ] || echo "note: $PRODUCT's window was still on the display 10s after the launch was stopped, so the next launch's window field may describe this one"
  LAST_LOG="$log"
}

launch first
SANDBOX_ERR=no
grep -q 'SUID sandbox helper' "$LAST_LOG" && SANDBOX_ERR=yes
echo "first launch: window=$WINDOW frame=$SHOT sandbox-error=$SANDBOX_ERR log=$LAST_LOG"
if [ "$SANDBOX_ERR" = yes ]; then
  echo "FAIL: the installed package cannot start:"
  grep -m2 'SUID sandbox helper' "$LAST_LOG" | sed 's/^/  /'
  exit 1
fi
[ "$WINDOW" = yes ] || { echo "FAIL: nothing drew a window in 20s; the app may have exited. Last lines of $LAST_LOG:"; tail -20 "$LAST_LOG" | sed 's/^/  /'; exit 1; }
[ "$SHOT" = yes ] || { echo "COULD-NOT-RUN: a window appeared but no screenshot tool could write a frame (import, scrot, xwd+convert all unavailable)"; exit 3; }
SIZE=$(stat -c %s "$EV/frame-first.png")
# A frame that exists is not a frame that shows anything: an all-black 1280x800 PNG is a few hundred bytes and
# would pass a size test. The lane's own content checker judges it.
# FERRY's page is amber by day and the shared default is teal, so FERRY is judged by its own profile: accents read
# from the stylesheet the package was built from, floors measured on its frames. Everyone else: the shared default.
PROFILE_ARGS=()
# A product whose accents live in a stylesheet the checker cannot find by itself: NUR's app.css names no
# html[data-style] look, so the shared default judged its amber page against teal and refused it.
if [ -n "${ACCENTS_FROM:-}" ]; then PROFILE_ARGS+=(--accents-from "$ACCENTS_FROM"); fi
# A product whose accent is computed or rotated cannot be read as hex: pass the file that declares
# its hues (a stylesheet's --h/--accent, or a palette file's h: entries) and the frame is judged in
# hue space. Al-Hayat Room rotates six hues, so two launches of one version draw two accents.
if [ -n "${HUES_FROM:-}" ]; then PROFILE_ARGS+=(--hues-from "$HUES_FROM"); fi
if [ "$PRODUCT" = FERRY ] && [ -f ferry/page/themes.css ]; then PROFILE_ARGS=(--profile ferry); fi
if ! python3 "$(dirname "$0")/frame-content.py" --frame "$EV/frame-first.png" ${PROFILE_ARGS[@]+"${PROFILE_ARGS[@]}"} > "$EV/frame-content.txt" 2>&1; then
  echo "FAIL: the window was photographed but the frame has no content in it (see $EV/frame-content.txt):"
  tail -5 "$EV/frame-content.txt" | sed 's/^/  /'
  exit 1
fi
echo "PASS: the installed package opened a window and the frame carries content: $EV/frame-first.png ($SIZE bytes)"
tail -3 "$EV/frame-content.txt" | sed 's/^/  frame: /'

# 3. the planted control: the same launch, with the defect put back on purpose
echo "planting the defect: chmod 0755 $SB"
$SUDO chmod 0755 "$SB" || { echo "COULD-NOT-RUN: could not change the installed helper's mode, so the control was not run"; exit 3; }
launch control
CTRL_ERR=no
grep -q 'SUID sandbox helper' "$LAST_LOG" && CTRL_ERR=yes
echo "control launch: window=$WINDOW sandbox-error=$CTRL_ERR"
$SUDO chmod 4755 "$SB" || true
if [ "$CTRL_ERR" = yes ]; then
  echo "PASS: with chrome-sandbox at 0755 the same launch fails with the SUID sandbox error, so this proof can see the defect"
  kill "$XVFBJOB" 2>/dev/null || true
  exit 0
fi
echo "COULD-NOT-RUN: with chrome-sandbox at 0755 the app still opened (window=$WINDOW), so this machine cannot tell the two states apart and the pass above proves nothing"
kill "$XVFBJOB" 2>/dev/null || true
exit 3
