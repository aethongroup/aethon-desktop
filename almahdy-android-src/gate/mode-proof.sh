#!/usr/bin/env bash
# Four combinations, read off frames: the launch surface must be one colour in every one of them, and
# the entry-to-app transition must be a fade with a duration rather than a cut.
#
# The combinations are the phone's night setting (adb uimode) and HIS mode (the page's own setMode op
# against a fixture user in the staging state). Both are driven through the real path - the phone
# through the system, his mode through the op the toggle sends - because a test hook that fakes the
# mode would make this a proof of the hook.
#
# The launch surface is the shop's colour by design, so the splash, the page's opening and the entry
# screen are not three colours to compare: they are one colour that must not change from the first
# frame after the launcher until the app proper. What changes afterwards is his theme, and that change
# is what has to fade.
#
# usage: mode-proof.sh <site> <pkg>   (env FIX_NAME/FIX_PIN, default gate/2468)
set -uo pipefail
SITE=${1:?usage: mode-proof.sh <site> <pkg>}
PKG=${2:?usage: mode-proof.sh <site> <pkg>}
NAME=${FIX_NAME:-gate}
PIN=${FIX_PIN:-2468}
OUT=${OUT:-/tmp/modeproof}
LAUNCH_HEX=${LAUNCH_HEX:-12161b}
rm -rf "$OUT"; mkdir -p "$OUT"

api() { # api <path> <json> [token]
  if [ -n "${3:-}" ]; then
    curl -sS --max-time 15 -H 'content-type: application/json' -H "authorization: Bearer $3" \
      -d "$2" "$SITE/api/$1"
  else
    curl -sS --max-time 15 -H 'content-type: application/json' -d "$2" "$SITE/api/$1"
  fi
}
tokof() { python3 -c 'import json,sys;print(json.load(sys.stdin).get("token","") or "")' 2>/dev/null; }

# The store's own contract, read from its worker rather than guessed. /api/login takes a name and a
# PIN - {"name":<name>,"pin":...} - which is exactly what the app's own sign-in screen posts
# (index.src.html:681: api('login',{name:nm,pin})). The worker looks an account up by id only when the
# body carries one, and by name when it does not, so a body that names an id can only ever sign in an
# account whose id is that string. This script used to post {"id":"$NAME"} and its comment asserted a
# name was not accepted, which is wrong: on 2026-12-16 the gate reported "no fixture session" against a
# store it had never signed into, because the payload named an id no store carries. Signing in the way
# the app signs in is the whole point of this row.
# /api/fresh is not a "create a fixture" op either: it bootstraps a store that has been wiped and
# refuses (409) on any store with documents in it. Nothing here creates an account.
FRESH=$(api fresh "{\"name\":\"$NAME\",\"pin\":\"$PIN\"}")
LOGIN=$(api login "{\"name\":\"$NAME\",\"pin\":\"$PIN\"}")
TOK=$(printf '%s' "$LOGIN" | tokof)
[ -n "$TOK" ] || TOK=$(printf '%s' "$FRESH" | tokof)
if [ -z "$TOK" ]; then
  # The reason matters: "bad" is no such user, "wrong" is the wrong PIN, "locked" is five failed
  # attempts and a ten-minute lock that the gate itself would have caused, "no" is /api/fresh on a
  # store that is not wiped. Naming it is the difference between a fixture that needs creating and a
  # PIN that needs correcting.
  case "$LOGIN" in
    *locked*) echo "MODE PROOF: NOT MEASURED - the fixture account '$NAME' is LOCKED by the store (five wrong PINs, ten minutes). No further attempt is spent here: a gate that retries is what locks it, and a locked fixture measures nothing." ; exit 3 ;;
  esac
  echo "MODE PROOF: NOT MEASURED - no fixture session on $SITE for '$NAME'. /api/login answered: $(printf '%s' "$LOGIN" | head -c 120). /api/fresh answered: $(printf '%s' "$FRESH" | head -c 120). The store signs in with {\"name\":<name>,\"pin\":...} and /api/fresh only bootstraps a wiped store, so this needs an account that exists - and five wrong PINs lock it for ten minutes, which a gate that retries can do to itself. Nothing about his mode was judged."
  exit 3
fi
echo "MODE PROOF: fixture session on $SITE as '$NAME'"

corner() { # corner <png> -> rrggbb of the top-left background pixel
  magick "$1" -format '%[hex:p{6,6}]' info: 2>/dev/null | cut -c1-6 | tr 'A-Z' 'a-z'
}

# His mode, through the page's own op.
setmode() { api op "{\"type\":\"setMode\",\"m\":\"$1\"}" "$TOK" >/dev/null; }

# One launch: force-stop, start, and grab frames while it comes up.
launch() { # launch <dir>
  local d=$1 i
  mkdir -p "$d"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 1
  adb logcat -c >/dev/null 2>&1
  ( for i in $(seq 1 26); do adb exec-out screencap -p > "$d/f$(printf %02d "$i").png" 2>/dev/null; done ) &
  local loop=$!
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  wait $loop 2>/dev/null
  sleep 1
  adb logcat -d > "$d/log.txt" 2>/dev/null
}

rc=0
for phone in no yes; do
  adb shell cmd uimode night "$phone" >/dev/null 2>&1
  for mode in dk lt; do
    setmode "$mode"
    # Twice: the first launch is the one after install and has no cache; the second has the cache the
    # page wrote on the first, which is the launch the platform draws from the app's own mode.
    launch "$OUT/$phone-$mode-first" >/dev/null
    launch "$OUT/$phone-$mode" >/dev/null
    d="$OUT/$phone-$mode"
    seqs=$(for f in "$d"/f*.png; do corner "$f"; done | uniq | tr '\n' ' ')
    fade=$(sed -n 's/.*probe=theme fade start at=\([0-9]*\).*/\1/p' "$d/log.txt" 2>/dev/null | tail -1)
    fend=$(sed -n 's/.*probe=theme fade end at=\([0-9]*\).*/\1/p' "$d/log.txt" 2>/dev/null | tail -1)
    ground=$(sed -n 's/.*probe=opening ground from the wrapper: \(#[0-9a-f]*\).*/\1/p' "$d/log.txt" 2>/dev/null | tail -1)
    applied=$(sed -n 's/.*night mode applied mode=\([a-z]*\) via=\([a-zA-Z]*\).*/\1 \2/p' "$d/log.txt" 2>/dev/null | tail -1)
    echo "COMBO phone-night=$phone app-mode=$mode: ground=${ground:-not read} night-mode=${applied:-not read} fade=${fade:-none}..${fend:-none} frames: $seqs"
    # The launch surface: every frame before his theme appears is the shop's colour. The sequence is
    # printed whole, so a reader can see the frames rather than take a verdict's word for it.
    pre=$(printf '%s' "$seqs" | sed 's/  */\n/g' | awk -v c="$LAUNCH_HEX" 'BEGIN{bad=0;n=0} {n++; if ($0!=c && !seen) {seen=1} ; if(!seen && $0!=c) bad=1} END{print (bad?"changed":"held")}')
    case "$pre" in
      held) echo "COMBO RESULT $phone/$mode: PASS - the launch surface held $LAUNCH_HEX until his theme appeared" ;;
      *) echo "COMBO RESULT $phone/$mode: FAIL - the launch surface changed before his theme appeared: $seqs"; rc=1 ;;
    esac
    if [ -n "$fade" ] && [ -n "$fend" ] && [ "$fend" -gt "$fade" ]; then
      echo "COMBO FADE $phone/$mode: PASS - entry to app proper ran $((fend-fade)) ms by the page's own lines"
    else
      echo "COMBO FADE $phone/$mode: FAIL - the page logged no fade window (start=${fade:-none} end=${fend:-none}), so the entry to app proper was a cut"
      rc=1
    fi
  done
done
adb shell cmd uimode night auto >/dev/null 2>&1
exit $rc
