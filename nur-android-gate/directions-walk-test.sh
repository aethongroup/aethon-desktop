#!/usr/bin/env bash
# The directions walk, against a stub device: it must pass when the eleven are there, fail naming the one
# that is missing, and say NOT MEASURED when Settings cannot be reached.
#
# Why this exists: every red of the night was an instrument that had never been proved to answer, and the
# ten directions are the one claim that cannot be made twice - if this walk cannot walk them, they are
# unmeasured, in those words. A stub device lets the walk be run to both answers before it costs a run.
#
#   bash nur-android-gate/directions-walk-test.sh     exit 0 every case behaved, 1 one did not
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WALK="$HERE/directions-walk.sh"
PN="$HERE/page-node.py"
FAILS=0
CASES=0
ok() { echo "PASS: $1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS + 1)); }

# --- the stub device -------------------------------------------------------------------------
# adb answers three things: a dump (whatever the state says is on the glass), a pull (that dump), and
# input (which moves the state the way the app would). sleep is stubbed out so a case costs no time.
make_stub() {  # $1 = dir
  local d="$1"
  mkdir -p "$d/bin" "$d/ev"
  cat > "$d/bin/sleep" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
  cat > "$d/bin/adb" <<'STUB'
#!/usr/bin/env bash
S="$STUB_DIR"
case "${1:-} ${2:-}" in
  "shell dumpsys")
    if [ "${3:-}" = "window" ]; then
      case "$(cat "$S/state" 2>/dev/null || echo home)" in
        launcher) echo "  mCurrentFocus=Window{2b0e0e2 u0 com.google.android.apps.nexuslauncher/com.android.quickstep.RecentsActivity}" ;;
        *)        echo "  mCurrentFocus=Window{3af9beb u0 com.aethon.nur/com.aethon.nur.MainActivity}" ;;
      esac
      exit 0
    fi
    exit 0 ;;
  "shell am")
    # the launcher's intent, the way a tap on the icon arrives: the app comes to the front
    echo home > "$S/state"
    exit 0 ;;
  "shell uiautomator")
    if [ -e "$S/empty_dumps" ]; then
      # the failure mode this case exists for: uiautomator cannot reach an idle state and writes nothing
      echo "ERROR: could not get idle state." >&2
      rm -f "$S/current.xml"
      exit 1
    fi
    case "$(cat "$S/state" 2>/dev/null || echo home)" in
      home)     cp "$S/home.xml" "$S/current.xml" ;;
      settings) cp "$S/settings.xml" "$S/current.xml" ;;
      launcher) cp "$S/launcher.xml" "$S/current.xml" ;;
      home*)    st=$(cat "$S/state"); cp "$S/home-${st#home}.xml" "$S/current.xml" ;;
    esac
    exit 0 ;;
  "pull "*)
    cp "$S/current.xml" "${3:-/dev/null}" 2>/dev/null || exit 1
    exit 0 ;;
  "shell input")
    if [ "${3:-}" = "tap" ]; then
      x="${4:-0}"; y="${5:-0}"
      st=$(cat "$S/state" 2>/dev/null || echo home)
      case "$st" in
        home|home*) [ "$x" = "125" ] && [ "$y" = "167" ] && echo settings > "$S/state" ;;
        settings)
          # the row's buttons are 90 wide from x=40; the tap that lands on one chooses it
          for n in 1 2 3 4 5 6 7 8 9 10 11; do
            [ "$x" -ge $(( 40 + (n - 1) * 90 )) ] && [ "$x" -lt $(( 40 + n * 90 )) ] && echo "$n" > "$S/chosen"
          done ;;
      esac
      exit 0
    fi
    if [ "${3:-}" = "keyevent" ] && [ "${4:-}" = "KEYCODE_BACK" ]; then
      st=$(cat "$S/state" 2>/dev/null || echo home)
      if [ "$st" = "settings" ] && [ -s "$S/chosen" ]; then
        echo "home$(cat "$S/chosen")" > "$S/state"
      fi
      exit 0
    fi
    exit 0 ;;
  "shell monkey") exit 0 ;;
  "exec-out screencap") printf 'PNG' > /dev/null; exit 0 ;;
  "shell settings"|"shell dumpsys") exit 0 ;;
esac
exit 0
STUB
  chmod +x "$d/bin/adb" "$d/bin/sleep"
}

home_xml() {  # $1 = path, $2 = include the Settings control (yes|no)
  # the package attribute is not decoration: it is how every reader here tells the app's tree from another
  # window's, and a fixture without it is a dump no real device produces
  {
    printf '<?xml version="1.0"?><hierarchy rotation="0"><node class="android.webkit.WebView" package="com.aethon.nur" bounds="[0,63][1080,1838]">'
    [ "${2:-yes}" = "yes" ] && printf '<node text="الإعدادات" class="android.widget.Button" package="com.aethon.nur" bounds="[65,107][186,228]" />'
    printf '<node text="نور" class="android.widget.TextView" package="com.aethon.nur" bounds="[288,984][792,1092]" />'
    printf '</node></hierarchy>'
  } > "$1"
}

settings_xml() {  # $1 = path, $2 = numbers to leave out (space separated)
  local out skip=" $2 "
  {
    printf '<?xml version="1.0"?><hierarchy rotation="0"><node class="android.webkit.WebView" bounds="[0,63][1080,1838]">'
    printf '<node text="الاتجاه" class="android.widget.TextView" package="com.aethon.nur" bounds="[900,300][1050,360]" />'
    for n in 1 2 3 4 5 6 7 8 9 10 11; do
      case "$skip" in *" $n "*) continue ;; esac
      printf '<node text="%s" class="android.widget.Button" package="com.aethon.nur" bounds="[%d,400][%d,500]" />' "$(arabic "$n")" $(( 40 + (n - 1) * 90 )) $(( 40 + n * 90 ))
    done
    printf '</node></hierarchy>'
  } > "$1"
}

arabic() {  # 11 -> ١١
  local s="$1" out="" i c
  for (( i = 0; i < ${#s}; i++ )); do
    c="${s:$i:1}"
    case "$c" in
      0) out="$out٠" ;; 1) out="$out١" ;; 2) out="$out٢" ;; 3) out="$out٣" ;; 4) out="$out٤" ;;
      5) out="$out٥" ;; 6) out="$out٦" ;; 7) out="$out٧" ;; 8) out="$out٨" ;; 9) out="$out٩" ;;
    esac
  done
  printf '%s' "$out"
}

run_case() {  # $1 = name, $2 = settings skip, $3 = home has settings (yes|no)
  local d="$TMP/$1"
  make_stub "$d"
  home_xml "$d/home.xml" "${3:-yes}"
  settings_xml "$d/settings.xml" "${2:-}"
  for n in 1 2 3 4 5 6 7 8 9 10 11; do
    printf '<?xml version="1.0"?><hierarchy rotation="0"><node class="android.webkit.WebView" package="com.aethon.nur" bounds="[0,63][1080,1838]"><node text="الإعدادات" class="android.widget.Button" package="com.aethon.nur" bounds="[65,107][186,228]" /><node text="اتجاه %s" class="android.widget.TextView" package="com.aethon.nur" bounds="[100,900][900,1000]" /></node></hierarchy>' "$n" > "$d/home-$n.xml"
  done
  echo home > "$d/state"
  : > "$d/chosen"
  CASES=$((CASES + 1))
  OUT=$(STUB_DIR="$d" PATH="$d/bin:$PATH" EV="$d/ev" PN="$PN" PKG=com.aethon.nur bash "$WALK" 2>&1)
  RC=$?
  printf '%s\n' "$OUT" > "$d/out.txt"
}

TMP=$(mktemp -d)

# 1. all eleven offered, all eleven drawn
run_case all ""
[ "$RC" = 0 ] && ok "a row with all eleven and eleven homes drawn passes (exit 0)" || bad "the walk did not pass on a device where all eleven answer (exit $RC)"
grep -q 'PASS: each of the eleven directions drew a home of its own' "$TMP/all/out.txt" \
  && ok "the pass names all eleven drawing a home of their own" || bad "the pass line did not name the eleven: $(tail -3 "$TMP/all/out.txt" | tr '\n' '|')"
grep -q 'PASS: Settings offers his ten directions and the immersive mushaf' "$TMP/all/out.txt" \
  && ok "the row is held to his numbering, not to a count" || bad "the numbering row did not pass on a correct row"
grep -q 'homes drawn after being chosen in Settings: 11 of 11' "$TMP/all/out.txt" \
  && ok "the count of homes drawn is printed" || bad "the count of homes drawn was not printed"

# 2. direction 7 missing from the row: the walk must say which one
run_case missing7 "7"
[ "$RC" = 1 ] && ok "a row missing direction 7 fails the walk (exit 1)" || bad "a missing direction did not fail the walk (exit $RC)"
grep -q 'FAIL: direction 7 is not in the row' "$TMP/missing7/out.txt" \
  && ok "the failure names direction 7" || bad "the failure did not name the missing direction: $(tail -3 "$TMP/missing7/out.txt" | tr '\n' '|')"
grep -q "offers '1 2 3 4 5 6 8 9 10 11'" "$TMP/missing7/out.txt" \
  && ok "the row prints what Settings actually offered" || bad "the row did not print what was offered"

# 3. Settings cannot be reached at all: not measured, not failed
run_case nosettings "" no
[ "$RC" = 3 ] && ok "a home with no Settings control is NOT MEASURED (exit 3), not a failure" || bad "an unreachable Settings screen was not called not-measured (exit $RC)"
grep -q 'NOT MEASURED: the Settings screen could not be opened' "$TMP/nosettings/out.txt" \
  && ok "the not-measured line says what could not be done" || bad "the not-measured line was missing: $(tail -2 "$TMP/nosettings/out.txt" | tr '\n' '|')"

# 4. the dump itself fails: the walk must say what uiautomator said and what was on the glass
d="$TMP/emptydump"
make_stub "$d"
home_xml "$d/home.xml" yes
settings_xml "$d/settings.xml" ""
: > "$d/empty_dumps"
echo home > "$d/state"
: > "$d/chosen"
OUT=$(STUB_DIR="$d" PATH="$d/bin:$PATH" EV="$d/ev" PN="$PN" PKG=com.aethon.nur bash "$WALK" 2>&1)
RC=$?
printf '%s\n' "$OUT" > "$TMP/emptydump/out.txt"
CASES=$((CASES + 1))
[ "$RC" = 3 ] && ok "a device whose dumps never land is NOT MEASURED (exit 3)" || bad "empty dumps did not end as not-measured (exit $RC)"
grep -q 'could not get idle state' "$TMP/emptydump/out.txt" \
  && ok "the run carries uiautomator's own message, so an empty tree is attributable" \
  || bad "the run did not say why the dumps were empty: $(head -2 "$TMP/emptydump/out.txt" | tr '\n' '|')"
grep -q 'the window in front was:' "$TMP/emptydump/out.txt" \
  && ok "the run says which window was in front when it saw nothing" \
  || bad "the run did not name the window in front"

# 5. the app is not the window in front when the walk starts: it must front the app, say so, and then walk
d="$TMP/behind"
make_stub "$d"
home_xml "$d/home.xml" yes
settings_xml "$d/settings.xml" ""
printf '<?xml version="1.0"?><hierarchy rotation="0"><node text="Phone" class="android.widget.TextView" package="com.google.android.apps.nexuslauncher" bounds="[65,1416][215,1585]" /><node text="Chrome" class="android.widget.TextView" package="com.google.android.apps.nexuslauncher" bounds="[665,1416][815,1585]" /></hierarchy>' > "$d/launcher.xml"
for n in 1 2 3 4 5 6 7 8 9 10 11; do
  printf '<?xml version="1.0"?><hierarchy rotation="0"><node class="android.webkit.WebView" bounds="[0,63][1080,1838]"><node text="الإعدادات" class="android.widget.Button" bounds="[65,107][186,228]" /><node text="اتجاه %s" class="android.widget.TextView" bounds="[100,900][900,1000]" /></node></hierarchy>' "$n" > "$d/home-$n.xml"
done
echo launcher > "$d/state"
: > "$d/chosen"
OUT=$(STUB_DIR="$d" PATH="$d/bin:$PATH" EV="$d/ev" PN="$PN" PKG=com.aethon.nur bash "$WALK" 2>&1)
RC=$?
printf '%s\n' "$OUT" > "$d/out.txt"
CASES=$((CASES + 1))
[ "$RC" = 0 ] && ok "a walk that starts behind the launcher still walks the eleven (exit 0)" || bad "the walk did not recover from the launcher being in front (exit $RC)"
grep -q 'the app is not the window in front' "$d/out.txt" \
  && ok "the run says the app was not in front before it started" \
  || bad "the run did not say the app was behind: $(head -3 "$d/out.txt" | tr '\n' '|')"
grep -q 'nexuslauncher' "$d/out.txt" \
  && ok "the run names the window that was in front instead of the app" \
  || bad "the run did not name the window in front"

rm -rf "$TMP"
echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS of $CASES case(s) did not behave as they say they do"; exit 1; fi
echo "PASS: $CASES planted case(s)"
