#!/usr/bin/env bash
# Does this APK carry any self-update code at all?
#
# The question exists because run 49351989930 answered it the hard way. The in-app update proof installed
# 1.10.38 as its "older build" and tapped Update; the tree it read was 1.10.38's own home screen with no
# update row anywhere on it, and the verdict said "COULD-NOT-RUN: a tap that missed or a row that was never
# there". Neither was true. 1.10.38 was built before any updater existed in the app - its commit
# (59ad741e9) carries no LucidUpdatePlugin and no SelfUpdater, and "1.10.39: the phone can update itself" is
# the first that does. A baseline that cannot update itself can never move, so a proof pointed at one
# measures the choice of baseline and blames the tap.
#
# The classes are looked for in the dex, not in the APK's name and not in a version number: the build that
# first carries the updater and the build that first ships it are not the same fact.
#
# usage: apk-has-updater.sh APK
#   exit 0  the APK carries updater code, and the class that was found is printed
#   exit 3  it carries none, or the APK could not be read - printed with which of the two it is
set -u

read_dex() { # <apk>  -> "present <class>" | "absent" | "unreadable <why>"
  python3 - "$1" <<'PY'
import sys, zipfile
try:
    z = zipfile.ZipFile(sys.argv[1])
except Exception as e:
    print("unreadable %s" % (e.__class__.__name__)); raise SystemExit
for name in z.namelist():
    if not name.endswith(".dex"):
        continue
    try:
        blob = z.read(name)
    except Exception as e:
        print("unreadable %s in %s" % (e.__class__.__name__, name)); raise SystemExit
    # The class names are a LIST of the products' own updater classes, not one product's: LUCID's plugin,
    # the SelfUpdater some builds carry, Al-Hayat's own com.datum.alhayat.Updater, and NUR's own
    # com.aethon.nur.Updater. Measured 2026-12-14: every Al-Hayat APK, including the 2.5.0 fixture this file
    # used as its "no updater" case, carries Lcom/datum/alhayat/Updater; with checkUpdate, so the list without
    # it answered "carries no updater code" for a build that can update itself - and that refusal, not a tap,
    # is what stopped the in-app proof. Measured 2026-12-15 on the published nur-android-v1.0.8 APK: its dex
    # carries Lcom/aethon/nur/Updater; and REQUEST_INSTALL_PACKAGES, so without it the same wrong refusal
    # would have been made about NUR, which can update itself.
    for cls in (b"LucidUpdatePlugin", b"SelfUpdater", b"Lcom/datum/alhayat/Updater;", b"Lcom/aethon/nur/Updater;"):
        if cls in blob:
            print("present %s" % cls.decode()); raise SystemExit
print("absent")
PY
}

selftest() {
  local T FAILS=0 CASES=0 out rc
  T=$(mktemp -d) || { echo "COULD-NOT-RUN: no temporary directory"; return 3; }
  FIX="$(dirname "${BASH_SOURCE[0]}")/../android/self-update/alhayat/AlHayat-2.5.0-vc16.apk"
  if [ ! -f "$FIX" ]; then
    echo "COULD-NOT-RUN: the fixture APK is not at $FIX, so neither answer can be made to fire"
    rm -rf "$T"; return 3
  fi
  # The AlHayat 2.5.0 fixture was this file's case for "an APK with no updater code", and that was wrong:
  # its dex carries Lcom/datum/alhayat/Updater; with checkUpdate (measured 2026-12-14). It is now the case
  # for the bug that stopped the in-app proof - a product's own updater class must be recognised, not only
  # LUCID's plugin name.
  CASES=$((CASES+1))
  out=$(bash "${BASH_SOURCE[0]}" "$FIX" 2>&1); rc=$?
  if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q 'datum/alhayat/Updater'; then
    echo "PASS: a build whose own updater class is com.datum.alhayat.Updater is accepted (exit 0, named it)"
  else
    echo "FAIL: the AlHayat fixture carries its own updater and was not recognised - exit $rc, said: $(printf '%s' "$out" | tail -1)"; FAILS=$((FAILS+1))
  fi
  # planted fault 1, rebuilt: an APK whose dex carries none of the classes must still be refused, and this
  # one is synthetic so the case can never drift into asserting something untrue about a real build.
  CASES=$((CASES+1))
  python3 - "$FIX" "$T/none.apk" <<'PY'
import sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst, "w") as b:
    for it in a.infolist():
        if it.filename.endswith(".dex"):
            continue
        b.writestr(it, a.read(it.filename))
    b.writestr("classes.dex", b"\x00dex\n035\x00com/example/NothingToSeeHere\x00")
PY
  out=$(bash "${BASH_SOURCE[0]}" "$T/none.apk" 2>&1); rc=$?
  if [ "$rc" -eq 3 ] && printf '%s' "$out" | grep -q 'carries no updater'; then
    echo "PASS: an APK whose dex carries none of the updater classes is refused (exit 3)"
  else
    echo "FAIL: an APK with no updater class - exit $rc, said: $(printf '%s' "$out" | tail -1)"; FAILS=$((FAILS+1))
  fi
  # planted fault 2: the same APK with a dex that does carry the class must pass, so the check is not a
  # constant "no". Built by copying the fixture and adding one dex member holding the class name.
  CASES=$((CASES+1))
  # The real dexes are dropped, so the only updater class in this fixture is the one planted: the base APK
  # carries Al-Hayat's own Updater too, and a case that planted LUCID's name into it would be asserting which
  # of two classes the reader happens to reach first rather than that the planted one is recognised.
  python3 - "$FIX" "$T/has.apk" <<'PY'
import sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst, "w") as b:
    for it in a.infolist():
        if it.filename.endswith(".dex"):
            continue
        b.writestr(it, a.read(it.filename))
    b.writestr("classes99.dex", b"\x00dex\n035\x00com/aethon/capacitor/update/LucidUpdatePlugin\x00")
PY
  out=$(bash "${BASH_SOURCE[0]}" "$T/has.apk" 2>&1); rc=$?
  if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q 'LucidUpdatePlugin'; then
    echo "PASS: an APK whose dex carries the class is accepted (exit 0, named LucidUpdatePlugin)"
  else
    echo "FAIL: an APK whose dex carries the class - exit $rc, said: $(printf '%s' "$out" | tail -1)"; FAILS=$((FAILS+1))
  fi
  # NUR's own updater class, in a case of its own: a product added to the list above is only taught to the
  # reader until something asserts the reader names it. The NUR APK is 161 MB, so it is not a fixture here;
  # the case plants the class in a dex member the same way planted fault 2 plants LUCID's, and asserts the
  # answer names NUR's class rather than merely exiting 0.
  CASES=$((CASES+1))
  python3 - "$FIX" "$T/nur.apk" <<'PY'
import sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst, "w") as b:
    for it in a.infolist():
        if it.filename.endswith(".dex"):
            continue
        b.writestr(it, a.read(it.filename))
    b.writestr("classes98.dex", b"\x00dex\n035\x00Lcom/aethon/nur/Updater;\x00")
PY
  out=$(bash "${BASH_SOURCE[0]}" "$T/nur.apk" 2>&1); rc=$?
  if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q 'aethon/nur/Updater'; then
    echo "PASS: an APK whose dex carries com.aethon.nur.Updater is accepted (exit 0, named it)"
  else
    echo "FAIL: an APK whose dex carries NUR's updater class - exit $rc, said: $(printf '%s' "$out" | tail -1)"; FAILS=$((FAILS+1))
  fi
  # planted fault 3: bytes that are not an APK are "could not look", never "it has none"
  CASES=$((CASES+1))
  printf 'not an apk\n' > "$T/text.apk"
  out=$(bash "${BASH_SOURCE[0]}" "$T/text.apk" 2>&1); rc=$?
  if [ "$rc" -eq 3 ] && printf '%s' "$out" | grep -q 'could not read'; then
    echo "PASS: a file that is not an APK says it could not look (exit 3)"
  else
    echo "FAIL: a file that is not an APK - exit $rc, said: $(printf '%s' "$out" | tail -1)"; FAILS=$((FAILS+1))
  fi
  rm -rf "$T"
  echo
  if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS of $CASES cases did not behave as they say they do"; return 1; fi
  echo "PASS: all $CASES cases"
}

[ "${1:-}" = "--selftest" ] && { selftest; exit $?; }
[ -n "${1:-}" ] || { echo "COULD-NOT-RUN: no APK given"; exit 3; }
[ -f "$1" ] || { echo "COULD-NOT-RUN: no APK at $1"; exit 3; }
R=$(read_dex "$1")
case "$R" in
  present\ *) echo "updater: $R - $1 can update itself"; exit 0 ;;
  absent)     echo "COULD-NOT-RUN: $1 carries no updater code (none of LucidUpdatePlugin, SelfUpdater, com.datum.alhayat.Updater or com.aethon.nur.Updater in any dex), so no tap in it could ever move the version"; exit 3 ;;
  *)          echo "COULD-NOT-RUN: could not read $1 - ${R#unreadable }"; exit 3 ;;
esac
