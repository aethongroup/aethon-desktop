#!/usr/bin/env bash
# Which lines in a logcat window belong to the app under test, and which are just in the room.
#
# The rule, from PRISM Android run 48568931755 attempt 2 (2026-12-10): that gate printed "the app's own
# crash, from logcat" and "CAUSE (root): android.system.ErrnoException: open failed: ENOENT" from a pid
# that was Google Play Services - for an app whose process had never existed. The product was innocent and
# the machine was broken. An unscoped grep for "Caused by:" or "FATAL EXCEPTION" over the whole buffer will
# do that on any runner.
#
#   a line belongs to the app  iff  it comes from a pid the package owns at the time of the read,
#                                   or the line itself names the package.
#   everything else            is context: show it if it helps, attribute it to nobody, and never derive a
#                                   cause from it.
#
# usage:  . tools/release/gate/logcat-attribution.sh
#         app_lines "$log" "$out" "$PKG" "${ADB:-adb}"
#         surface_errors "$log"        # the emulator's own ability to draw
set -uo pipefail

app_lines() {
  local log="$1" out="$2" pkg="$3" adb="${4:-adb}" pids
  : > "$out"
  pids=$("$adb" shell pidof "$pkg" 2>/dev/null | tr -d '\r')
  if [ -n "$pids" ]; then
    grep -aE "^[0-9]{2}-[0-9]{2} [0-9:.]+ +($(printf '%s' "$pids" | tr ' ' '|')) +" "$log" >> "$out" 2>/dev/null || true
  fi
  grep -a -e "$pkg" "$log" >> "$out" 2>/dev/null || true
  sort -u -o "$out" "$out" 2>/dev/null || true
}

surface_errors() {
  local log="$1" n
  n=$(grep -a -c -E 'Failed to find ColorBuffer|invalid color buffer|Failed to bind to texture|eglCreateWindowSurface failed|Failed to create EGL' "$log" 2>/dev/null || true)
  echo "${n:-0}"
}

# A log window with one line from a foreign process carrying an exception and a root cause, one line that
# names the package without coming from it, and nothing from the app's own pid. The foreign exception must
# not survive app_lines, and the named line must.
if [ "${1:-}" = "--self-test" ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  cat > "$tmp/logcat.txt" <<'LOG'
12-10 14:55:58.410  5009  5009 W ChimeraUtils: Module com.google.android.gms.nearby missing resource
12-10 14:55:58.500  5009  5009 E AndroidRuntime: Caused by: android.system.ErrnoException: open failed: ENOENT
12-10 14:55:58.600  511  1778 W AlarmManager: Window length 1383505805528176128ms too long
12-10 14:55:59.000  1234  1234 I ActivityManager: Start proc 6001:dev.aethongroup.prism/u0a231 for activity
LOG
  printf '#!/bin/sh\necho ""\n' > "$tmp/adb"; chmod +x "$tmp/adb"
  app_lines "$tmp/logcat.txt" "$tmp/app.txt" dev.aethongroup.prism "$tmp/adb"
  ok=0; bad=0
  if grep -q 'ENOENT' "$tmp/app.txt"; then echo "  FAIL  the foreign process's exception survived attribution"; bad=$((bad+1)); else echo "  PASS  the foreign process's exception is not the app's"; ok=$((ok+1)); fi
  if grep -q 'Start proc 6001:dev.aethongroup.prism' "$tmp/app.txt"; then echo "  PASS  the line that names the package is the app's"; ok=$((ok+1)); else echo "  FAIL  a line naming the package was dropped"; bad=$((bad+1)); fi
  # The count is read once into a variable and the read is asserted on its own line: a comparison
  # against a command substitution that failed compares "" with 1, and "not equal" is the answer that
  # looks like a verdict rather than a broken instrument.
  n_att=$(wc -l < "$tmp/app.txt" 2>/dev/null || true)
  if [ -z "$n_att" ]; then echo "  FAIL  the attributed log could not be counted, so the count proves nothing"; bad=$((bad+1))
  elif [ "$n_att" -eq 1 ]; then echo "  PASS  exactly one line attributed"; ok=$((ok+1))
  else echo "  FAIL  $n_att lines attributed, wanted 1"; bad=$((bad+1)); fi
  printf '12-10 14:55:57.853  1  1 E SurfaceFlinger: Failed to find ColorBuffer: 116\n12-10 14:55:57.853  1  1 E SurfaceFlinger: Failed to bind to texture: invalid color buffer.\n' > "$tmp/surf.txt"
  n=$(surface_errors "$tmp/surf.txt")
  if [ "$n" = "2" ]; then echo "  PASS  two colour-buffer errors counted from the guest log"; ok=$((ok+1)); else echo "  FAIL  counted $n colour-buffer errors, wanted 2"; bad=$((bad+1)); fi
  echo "self-test: $ok passed, $bad failed"
  [ "$bad" -eq 0 ] || exit 1
  exit 0
fi
