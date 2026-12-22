#!/usr/bin/env bash
# The readings a replace check takes from a guest, in one place, so the mechanism probe and the per-product
# check cannot drift into reading the same phone two different ways.
#
# Every function here answers one question and prints one short string. None of them fails the caller: a
# reading that could not be taken prints "<unread>" or "could not be read", and the caller decides whether
# that makes its verdict "not measured" rather than "no".
set -u
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

wait_boot() { # up to 120s
  adb wait-for-device >/dev/null 2>&1
  local i
  for i in $(seq 1 60); do
    [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && return 0
    sleep 2
  done
  return 1
}

pkg_version() { # <pkg> -> versionName or empty
  adb shell dumpsys package "$1" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}'
}

data_size() { # <pkg> -> the app's data directory in KB, or <unread> when the guest will not let us look
  local kb
  kb=$(adb shell du -sk "/data/data/$1" 2>/dev/null | tr -d '\r' | awk '{print $1}' | head -1)
  case "${kb:-}" in ''|*[!0-9]*) printf '<unread>' ;; *) printf '%s' "$kb" ;; esac
}

pkg_uid() { # <pkg> -> the app's uid, the number the system's refusal names
  adb shell dumpsys package "$1" 2>/dev/null | tr -d '\r' | awk -F= '/userId=/{print $2; exit}' | awk '{print $1}'
}

top_line() { # the resumed-activity line, trimmed
  adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' | sed 's/^ *//'
}

front_pkg() { # the package in front, from the resumed activity; empty when nothing could be read
  top_line | grep -oE 'u0 [A-Za-z0-9_.]+/' | head -1 | sed -e 's/^u0 //' -e 's#/$##'
}

launch_app() { # <pkg> - open it the way the launcher does, without naming its activity
  # monkey's own words are kept. "No activities found to run" and "aborted" are the difference between a
  # guest that refused the launch and a build with no launcher entry, and until 2026-12-15 they were thrown
  # away, which left a 150-second launch timeout with nothing to read.
  adb shell monkey -p "$1" -c android.intent.category.LAUNCHER 1 > "${OUT:-/tmp}/launch-monkey.txt" 2>&1
}

logcat_now() { # <file> - everything the guest has logged since the last clear
  adb logcat -d -v threadtime > "$1" 2>/dev/null || true
}

wait_front() { # <pkg> <seconds> -> "yes after Ns" | "no after Ns" | "<unread>"
  local pkg="$1" secs="$2" i
  for i in $(seq 1 $((secs / 2))); do
    case "$(front_pkg)" in
      "$pkg") printf 'yes after %ss' "$((i * 2))"; return 0 ;;
    esac
    sleep 2
  done
  if [ -z "$(top_line)" ]; then printf '<unread>'; else printf 'no after %ss' "$secs"; fi
}

notif_count() { # <pkg> -> count, or "<unread>"
  local n
  n=$(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep -c "pkg=$1" || true)
  case "${n:-}" in ''|*[!0-9]*) printf '<unread>' ;; *) printf '%s' "$n" ;; esac
}

notif_shade() { # <pkg> -> the shade's own lines for this package, cut short
  adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep "pkg=$1" | head -2 | cut -c1-160 | tr '\n' ' '
}

notice_permission() { # <pkg> -> "granted" | "denied" | "<unread>"
  local g a
  g=$(adb shell dumpsys package "$1" 2>/dev/null | tr -d '\r' | grep -oE 'POST_NOTIFICATIONS: granted=(true|false)' | head -1)
  case "$g" in *granted=true*) printf 'granted'; return 0 ;; *granted=false*) printf 'denied'; return 0 ;; esac
  a=$(adb shell appops get "$1" POST_NOTIFICATION 2>/dev/null | tr -d '\r' | head -1)
  case "$a" in *allow*) printf 'granted' ;; *deny*) printf 'denied' ;; *) printf '<unread>' ;; esac
}

bal_reason() { # <logcat file> <app uid> -> the system's own sentence for a refused start, cut short
  local f="$1" uid="$2" r=""
  [ -s "$f" ] || { printf ''; return 0; }
  r=$(grep -a -m1 -E "Abort background activity starts from ${uid:-NEVERMATCH}\b" "$f" 2>/dev/null | sed -e 's/^.*\(Abort background activity starts from [0-9]*\).*/\1/' || true)
  [ -n "$r" ] || r=$(grep -a -m1 -oE 'Abort background activity starts from [0-9]+' "$f" 2>/dev/null || true)
  [ -n "$r" ] || r=$(grep -a -m1 -oE 'BAL_BLOCK[^ ]*|BackgroundActivityStart[^ ]*' "$f" 2>/dev/null || true)
  [ -n "$r" ] || r=$(grep -a -m1 -E 'Background activity start \[' "$f" 2>/dev/null | sed -e 's/^.*\(Background activity start \[[^]]*\]\).*/\1/' || true)
  printf '%s' "$(printf '%s' "$r" | cut -c1-120)"
}

fsi_reason() { # <logcat file> -> what the system said about a full-screen intent, cut short
  local f="$1" r=""
  [ -s "$f" ] || { printf ''; return 0; }
  r=$(grep -a -m1 -oE 'FULL_SCREEN_INTENT[^,;]*|full[- ]screen intent[^,;]*|USE_FULL_SCREEN_INTENT[^,;]*' "$f" 2>/dev/null || true)
  printf '%s' "$(printf '%s' "$r" | cut -c1-120)"
}

receiver_delivered() { # <logcat file> -> the receiver's own line, or empty
  grep -a -m1 -E 'MY_PACKAGE_REPLACED|PACKAGE_REPLACED' "$1" 2>/dev/null | cut -c1-160 | sed 's/^.*: //'
}

# Tap a node in the current screen whose package, text or description matches, and say whether it worked.
# Two readers on purpose: the package attribute is what the shade exposes, and a product's own text is what
# an icon carries. A tap that could not be aimed is reported, never counted as a tap that missed.
tap_node() { # <package> <text-or-desc> <tag> -> "tapped at x,y" | "not found" | "<unread>"
  local pkg="$1" label="$2" tag="$3" xml="$4" hit
  adb shell uiautomator dump "/sdcard/$tag.xml" >/dev/null 2>&1 || { printf '<unread>'; return 0; }
  adb pull "/sdcard/$tag.xml" "$xml" >/dev/null 2>&1 || { printf '<unread>'; return 0; }
  [ -s "$xml" ] || { printf '<unread>'; return 0; }
  hit=$(python3 - "$xml" "$pkg" "$label" <<'PY'
import re, sys
xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
pkg, label = sys.argv[2], sys.argv[3]
best = None
for m in re.finditer(r'<node[^>]*>', xml):
    t = m.group(0)
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', t)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 < 40 or y2 - y1 < 40:
        continue
    centre = ((x1 + x2) // 2, (y1 + y2) // 2)
    if pkg and ('package="%s"' % pkg) in t:
        best = centre
        if label and (label in t):
            break
        continue
    if label and (('text="%s"' % label) in t or ('content-desc="%s"' % label) in t):
        best = centre
        break
print("%d %d" % best if best else "")
PY
)
  [ -n "$hit" ] || { printf 'not found'; return 0; }
  adb shell input tap $hit >/dev/null 2>&1
  printf 'tapped at %s' "$hit"
}

expand_shade() { adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 2; }
collapse_shade() { adb shell cmd statusbar collapse >/dev/null 2>&1; sleep 1; }
go_home() { adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1; sleep 3; }
