#!/usr/bin/env bash
# The panel gate's search for Start, driven with fake dumps. Run from the repo root:
#   bash tests/lucid-panel-start.sh
#
# Each row plants the fault it is meant to catch. Row 2 is the live shape from run 48330143558: the panel
# is taller than the screen, the first dump does not carry the Start button, and the gate reported "the
# panel does not offer Start" about a panel that offers it - judging the viewport instead of the panel.
# Row 3 is the other side: a panel that really never shows Start must go red, and must not tap anything.
set -u
PG=lucid-android-src/gate/panel-midtask-gate.sh
[ -f "$PG" ] || { echo "FAIL: $PG not found (run from the repo root)"; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
OUT="$TMP/out"
mkdir -p "$OUT"

extract() { # function-name file: from its definition to the line its braces close, so a one-line
  # function comes out as one line and a multi-line one is not cut at the first line that starts with a brace.
  awk -v n="$1" '
    $0 ~ "^"n"\\(\\) \\{" {p=1}
    p {print; d += gsub(/\{/,"{"); d -= gsub(/\}/,"}"); if (d <= 0) exit}
  ' "$2"; }
# tap_start asks three things besides the text: whose window is in front (wait_for_panel, dump_package) and
# whether the app can be put back before the tap (bring_panel_back, which is why a tap here cannot land on
# somebody else's screen). They are extracted too, or this file tests a tap_start that cannot run.
for f in tap_start panel_text wait_for_panel dump_package bring_panel_back; do
  extract "$f" "$PG" > "$TMP/$f.sh"
done
for f in tap_start panel_text wait_for_panel dump_package bring_panel_back; do
  [ -s "$TMP/$f.sh" ] || { echo "FAIL: could not extract $f from the gate"; exit 1; }
done

FAILS=0
fail() { FAILS=$((FAILS+1)); FAIL_MSG="$*"; }
note() { :; }
SWIPES=0
TAPS=0
TAP_AT=""
SWIPE_AT=""
WM_OUT="Physical size: 1080x2280"
adb_t() {
  case "$*" in
    *"wm size"*) printf '%s\n' "$WM_OUT" ;;
    *"input swipe"*) SWIPES=$((SWIPES+1)); SWIPE_AT="$*" ;;
    *"input tap"*) TAPS=$((TAPS+1)); TAP_AT="$*" ;;
    *"dumpsys window"*) printf '  mCurrentFocus=Window{1 u0 com.aethon.lucid/com.aethon.lucid.MainActivity}\n' ;;
    *) : ;;
  esac
}
sleep() { :; }                       # the gate waits a second between scrolls; keep the test instant
DUMP_N=0
QUEUE=()
dump_ui() { # write the next queued dump; the last one repeats; an empty queue fails like a bad read
  local src
  DUMP_N=$((DUMP_N+1))
  if [ "${#QUEUE[@]}" -eq 0 ]; then return 1; fi
  if [ "$DUMP_N" -le "${#QUEUE[@]}" ]; then src="${QUEUE[$((DUMP_N-1))]}"; else src="${QUEUE[$((${#QUEUE[@]}-1))]}"; fi
  case "$src" in none) return 1 ;; esac
  cp "$src" "$1"
}
# The gate declares its inputs once and uses them by name; this harness declares the ones its functions need.
PKG=com.aethon.lucid
LAST_PKG=""
TASK_WAIT="${TASK_WAIT:-90}"
PANEL_SETTLE="${PANEL_SETTLE:-1}"
harness_fail() { HARNESS=$((HARNESS+1)); HARNESS_MSG="$*"; }
must() { local what="$1"; shift; "$@" >/dev/null 2>&1 || { harness_fail "$what was refused"; return 1; }; }
. "$TMP/panel_text.sh"
. "$TMP/dump_package.sh"
. "$TMP/wait_for_panel.sh"
. "$TMP/bring_panel_back.sh"
. "$TMP/tap_start.sh"

# Two fixtures: the panel with Start below the fold (no Start node) and the panel scrolled to it.
cat > "$TMP/no-start.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node package="com.aethon.lucid" text="Phone control is on" bounds="[40,300][1040,360]" />
  <node package="com.aethon.lucid" text="The task: turn the Wi-Fi on" bounds="[40,900][1040,960]" />
  <node package="com.aethon.lucid" text="1.  Open Settings" bounds="[40,980][1040,1040]" />
</hierarchy>
XML
cat > "$TMP/with-start.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node package="com.aethon.lucid" text="The task: turn the Wi-Fi on" bounds="[40,900][1040,960]" />
  <node package="com.aethon.lucid" text="Start the task" bounds="[100,1700][980,1800]" />
</hierarchy>
XML

row() { # label want_rc want_swipes want_taps queue...
  local label="$1" want_rc="$2" want_swipes="$3" want_taps="$4"
  shift 4
  FAILS=0; FAIL_MSG=""; SWIPES=0; TAPS=0; TAP_AT=""; SWIPE_AT=""; DUMP_N=0; QUEUE=("$@")
  tap_start 412 >"$TMP/out.txt" 2>&1
  local rc=$?
  if [ "$rc" -ne "$want_rc" ]; then echo "FAIL $label -> exit $rc, expected $want_rc"; return; fi
  if [ "$SWIPES" -ne "$want_swipes" ]; then echo "FAIL $label -> $SWIPES swipe(s), expected $want_swipes"; return; fi
  if [ "$TAPS" -ne "$want_taps" ]; then echo "FAIL $label -> $TAPS tap(s), expected $want_taps"; return; fi
  case "$label" in
    "Start on the first read"*)
      case "$TAP_AT" in *"540 1750") ;; *) echo "FAIL $label -> tapped '$TAP_AT', expected the Start rect's centre"; return ;; esac ;;
    "never shown"*)
      case "$FAIL_MSG" in *"never showed 'Start the task'"*) ;; *) echo "FAIL $label -> red without saying the panel never showed Start: $FAIL_MSG"; return ;; esac ;;
    "unreadable"*)
      case "$FAIL_MSG" in *"could not read the panel"*) ;; *) echo "FAIL $label -> red without saying the read failed: $FAIL_MSG"; return ;; esac ;;
  esac
  echo "ok   $label -> exit $rc, $SWIPES swipe(s), $TAPS tap(s)"
}

row "Start on the first read: taps, no scroll"      0 0 1 "$TMP/with-start.xml"
row "never shown in 4 reads: red, and no tap"       1 4 0 "$TMP/no-start.xml"
row "unreadable dumps: red, and no tap"             1 0 0 none

echo
# The live shape, and the one that would have caught 9 December: absent, then present after a scroll.
FAILS=0; FAIL_MSG=""; SWIPES=0; TAPS=0; TAP_AT=""; SWIPE_AT=""; DUMP_N=0; QUEUE=("$TMP/no-start.xml" "$TMP/with-start.xml")
tap_start 412 >"$TMP/out.txt" 2>&1; rc=$?
case "$TAP_AT" in *"540 1750") ON_RECT=yes ;; *) ON_RECT=no ;; esac
if [ "$rc" -eq 0 ] && [ "$SWIPES" -eq 1 ] && [ "$TAPS" -eq 1 ] && [ "$ON_RECT" = yes ]; then
  echo "ok   Start below the fold then found: one scroll, one tap on it -> exit 0"
else
  echo "FAIL Start below the fold then found -> exit $rc, $SWIPES swipe(s), $TAPS tap(s) at '$TAP_AT'"
  FAILS=$((FAILS+1))
fi


echo
# The display override decides the swipe space. Run 48333306370 read the physical size while the display was
# overridden to 360x800, so every swipe started at x=540 on a 360-wide screen and did nothing at all.
FAILS=0; FAIL_MSG=""; SWIPES=0; TAPS=0; TAP_AT=""; SWIPE_AT=""; DUMP_N=0; QUEUE=("$TMP/no-start.xml" "$TMP/with-start.xml")
WM_OUT="Physical size: 1080x2280
Override size: 360x800"
tap_start 412 >"$TMP/out.txt" 2>&1; rc=$?
case "$SWIPE_AT" in
  *"180 "*) echo "ok   swipe starts at x=180 on a 360-wide override, not at the physical 540" ;;
  *) echo "FAIL swipe on a 360-wide override started at '$SWIPE_AT', expected x=180"; FAILS=$((FAILS+1)) ;;
esac
WM_OUT="Physical size: 1080x2280"

# Whose screen the dump is. This is the check that would have stopped the "no setup block" pass on a Settings
# dump: the mid-task read at 412 in run 48333306370 was com.android.settings, and nothing noticed.
cat > "$TMP/settings.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" package="com.android.settings" text="Wi-Fi" bounds="[0,0][1080,120]" />
</hierarchy>
XML
extract dump_package "$PG" > "$TMP/dump_package.sh"
. "$TMP/dump_package.sh"
for row in "panel:$TMP/with-start.xml:com.aethon.lucid" "settings:$TMP/settings.xml:com.android.settings"; do
  label=${row%%:*}; rest=${row#*:}; file=${rest%%:*}; want=${rest##*:}
  got=$(dump_package "$file")
  if [ "$got" = "$want" ]; then echo "ok   dump_package reads $label as $got"; else echo "FAIL dump_package read $label as '$got', expected '$want'"; FAILS=$((FAILS+1)); fi
done
echo
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS row(s) wrong"; exit 1; fi
echo "PASS: Start is found below the fold, a panel that never shows it goes red without a tap, and an unreadable panel goes red without a tap"
