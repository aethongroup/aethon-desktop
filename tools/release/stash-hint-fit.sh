#!/usr/bin/env bash
# The hint-fit row, on a device, against the published STASH build.
#
# What it measures: the app's own hint strings, read out of the assets of the build under test, measured on the
# device at the app's own text size with the device's font scale applied; the field's width and height read from
# the app's own EditText bounds in the same run; and where the buttons under the field end up, so a hint that
# fits but pushes the action off the screen is not called a pass.
#
# What it does not measure: the app's own draw. The hint wraps to four lines, so the width reported is the width
# the string would take on one line, and the lines it needs is that width against the field's width.
#
# Nothing is shrunk and nothing is changed. Six locales, two scales; the default scale is the control.
set -uo pipefail

APK=${APK:?APK is the published STASH apk to measure}
SRC=${SRC:?SRC is the stash-android-src checkout at the published tag}
HERE=${HERE:-$(cd "$(dirname "$0")" && pwd)}
PLAT=${PLAT:?PLAT is android.jar}
BT=${BT:?BT is the build-tools directory}
OUT=${OUT:-$PWD/hintfit}
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
# fi, hu, el, ta, ml and ja are the six the wrapping question was asked about; ka was already here from the
# first run and stays, because dropping a locale from a list is how a row stops being measured.
LOCALES="fi hu el ta ml ja ka"
FAILS=0; NM=0
say() { echo "$*" | tee -a "$OUT/probe.txt"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }
nm() { say "NOT MEASURED: $*"; NM=$((NM+1)); }

say "--- the build under test"
say "apk $(basename "$APK") $(stat -c%s "$APK") bytes sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
CERT=$(keytool -printcert -jarfile "$APK" 2>/dev/null | sed -n 's/.*SHA256: *//p' | head -1)
say "signing certificate SHA-256: ${CERT:-unreadable}"

say ""
say "--- the hint strings, out of the assets of this build"
H=$OUT/harness; rm -rf "$H"; mkdir -p "$H/src/app/hintfit" "$H/classes" "$H/dex"
if ! python3 - "$SRC" "$LOCALES" "$H/src/app/hintfit/Measure.java" "$HERE/hintfit/Measure.java" <<'PY'
import sys, os, io
src, locales, out, tpl = sys.argv[1], sys.argv[2].split(), sys.argv[3], sys.argv[4]
rows = []
for loc in locales:
    p = os.path.join(src, 'app', 'assets', 'locales', loc + '.properties')
    if not os.path.exists(p):
        print('FAIL: the build under test has no %s, so its %s hint is unknown' % (p, loc)); sys.exit(1)
    val = None
    for line in io.open(p, encoding='utf-8'):
        if line.startswith('home.paste_hint='):
            val = line.split('=', 1)[1].rstrip('\n'); break
    if val is None:
        print('FAIL: %s carries no home.paste_hint' % p); sys.exit(1)
    esc = ''.join(('\\\\' if c == '\\' else (c if ord(c) < 128 else '\\u%04x' % ord(c))) for c in val).replace('"', '\\"')
    rows.append('        {"%s", "%s"}' % (loc, esc))
    print('%s: %s' % (loc, val))
body = ',\n'.join(rows)
s = io.open(tpl, encoding='utf-8').read()
s = s.replace('static final String[][] HINTS = {};', 'static final String[][] HINTS = {\n' + body + '\n    };')
io.open(out, 'w', encoding='utf-8').write(s)
PY
then
  fail "the hint strings could not be read out of this build's assets"
fi

say ""
say "--- the measure harness"
[ -f "$H/src/app/hintfit/Measure.java" ] || { say "COULD-NOT-RUN: no Measure.java was generated"; exit 3; }
cat > "$H/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="app.hintfit">
  <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34"/>
  <application android:label="hintfit">
    <activity android:name=".Measure" android:exported="true"/>
  </application>
</manifest>
XML
"$BT/aapt2" link -o "$H/base.apk" -I "$PLAT" --manifest "$H/AndroidManifest.xml" > "$OUT/aapt2.log" 2>&1 \
  || { say "COULD-NOT-RUN: aapt2 link failed"; tail -5 "$OUT/aapt2.log"; exit 3; }
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLAT" -d "$H/classes" \
  "$H/src/app/hintfit/Measure.java" > "$OUT/javac.log" 2>&1 \
  || { say "COULD-NOT-RUN: javac failed on the harness"; tail -20 "$OUT/javac.log"; exit 3; }
"$BT/d8" --lib "$PLAT" --min-api 24 --output "$H/dex" "$H/classes/app/hintfit/Measure.class" > "$OUT/d8.log" 2>&1 \
  || { say "COULD-NOT-RUN: d8 failed on the harness"; tail -10 "$OUT/d8.log"; exit 3; }
( cd "$H/dex" && zip -q "$H/base.apk" classes.dex ) || { say "COULD-NOT-RUN: classes.dex did not go into the apk"; exit 3; }
"$BT/zipalign" -f -p 4 "$H/base.apk" "$H/aligned.apk" >/dev/null 2>&1 || { say "COULD-NOT-RUN: zipalign failed"; exit 3; }
keytool -genkeypair -keystore "$H/harness.jks" -storetype PKCS12 -alias h -keyalg RSA -keysize 2048 -validity 365 \
  -dname "CN=hintfit" -storepass harness -keypass harness > "$OUT/keytool.log" 2>&1 \
  || { say "COULD-NOT-RUN: the harness keystore was not made"; exit 3; }
"$BT/apksigner" sign --ks "$H/harness.jks" --ks-pass pass:harness --key-pass pass:harness \
  --out "$H/hintfit.apk" "$H/aligned.apk" > "$OUT/apksigner.log" 2>&1 \
  || { say "COULD-NOT-RUN: the harness apk was not signed"; tail -5 "$OUT/apksigner.log"; exit 3; }
say "harness built: $(stat -c%s "$H/hintfit.apk") bytes"

adb shell settings put global window_animation_scale 0 >/dev/null 2>&1
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1
adb uninstall app.hintfit >/dev/null 2>&1
adb install -r "$H/hintfit.apk" > "$OUT/install-harness.txt" 2>&1
grep -q Success "$OUT/install-harness.txt" || { say "COULD-NOT-RUN: the harness did not install: $(tail -2 "$OUT/install-harness.txt")"; exit 3; }
adb uninstall com.aethon.stash >/dev/null 2>&1
adb install -r "$APK" > "$OUT/install-stash.txt" 2>&1
grep -q Success "$OUT/install-stash.txt" || { say "COULD-NOT-RUN: the published apk did not install: $(tail -2 "$OUT/install-stash.txt")"; exit 3; }
# The first run of 1.1.1 measured a permission dialog instead of the field: at scale 1.0 the dump carried
# ALLOW and DON'T ALLOW and no EditText, so the control row was not a control at all. The dialog is the
# notification ask, so it is answered before anything is measured - this row is about the field, not about
# the ask, and the ask has its own gate.
adb shell pm grant com.aethon.stash android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell appops set com.aethon.stash POST_NOTIFICATION allow >/dev/null 2>&1 || true

# The package installer keeps its own window in front after an install on this image, and a BACK press does
# not always take it away: the 18:18 run still had CANCEL and INSTALL on the 1.0 screen. Stopping the installer
# packages is what actually clears it, before anything is measured.
for pk in com.android.packageinstaller com.google.android.packageinstaller com.android.permissioncontroller; do
  adb shell am force-stop "$pk" >/dev/null 2>&1 || true
done

# The layout, read off the screen at one scale: the field's own bounds, the screen, and every clickable node
# that has a label, so the buttons under the field can be compared between the two scales.
dump_layout() {
  local tag=$1
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r' > "$OUT/ui-$tag.xml"
  python3 - "$OUT/ui-$tag.xml" "$tag" <<'PY'
import sys, re, xml.etree.ElementTree as ET
p, tag = sys.argv[1], sys.argv[2]
try:
    root = ET.parse(p).getroot()
except Exception as e:
    print('DUMP-UNREADABLE %s (%s)' % (tag, e)); sys.exit(0)
def bounds(n):
    m = re.match(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', n.get('bounds', ''))
    return tuple(int(x) for x in m.groups()) if m else None
b = bounds(root)
if b: print('SCREEN %d %d' % (b[2] - b[0], b[3] - b[1]))
for n in root.iter('node'):
    cls = n.get('class', ''); bb = bounds(n)
    if not bb: continue
    if cls == 'android.widget.EditText':
        print('FIELD %d %d %d %d' % bb)
    if n.get('clickable') == 'true':
        label = (n.get('text') or n.get('content-desc') or '').strip()
        if label:
            print('BUTTON %s %d %d %d %d' % (label.replace(' ', '_'), bb[0], bb[1], bb[2], bb[3]))
    # The two things the first pair of screenshots showed and this table did not carry: where the Recent
    # block ends against the navigation bar, and whether the chips row is cut mid-chip.
    t = (n.get('text') or '').strip()
    if t == 'Recent':
        print('RECENT %d %d %d %d' % bb)
    if t.startswith('One link'):
        print('EMPTYLINE %d %d %d %d' % bb)
parent = {c: p for p in root.iter() for c in p}
for n in root.iter('node'):
    if (n.get('text') or '').strip() == 'Home':
        p2 = parent.get(parent.get(n))
        bb2 = bounds(p2) if p2 is not None else None
        if bb2:
            print('NAV %d %d %d %d' % bb2)
        break
# The chips: a wrapping Flow since 15 December (they used to be a HorizontalScrollView). Found by class, and
# if the row is a scroll view again the old shape is read instead, so the row measures whichever it finds.
for n in root.iter('node'):
    cls = n.get('class', '')
    if cls.endswith('Flow') or cls == 'android.widget.HorizontalScrollView':
        vbb = bounds(n)
        kids = [c for c in n if bounds(c)]
        if vbb and kids:
            right = max(bounds(c)[2] for c in kids)
            lbb = bounds(kids[-1])
            print('CHIPS view %d %d content %d %d last %d %d'
                  % (vbb[0], vbb[2], vbb[0], right, lbb[0], lbb[2]))
        break
PY
}

for scale in 1.0 1.3; do
  say ""
  say "--- at font scale $scale"
  adb shell settings put system font_scale "$scale" >/dev/null 2>&1
  adb shell am force-stop com.aethon.stash >/dev/null 2>&1
  sleep 1
  adb logcat -c >/dev/null 2>&1
  adb shell am start -n com.aethon.stash/.MainActivity >/dev/null 2>&1
  sleep 8
  # The install leaves the package installer's own dialog in front on this image: the run at 18:02 dumped
  # CANCEL and INSTALL at 1.0 and found no field at all, so the pair could not be formed and the gate said so.
  # Whatever is in front that is not the app is dismissed, and the app is brought back, before the dump.
  for _ in 1 2 3; do
    if adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 -E 'mCurrentFocus' | grep -q 'com.aethon.stash'; then break; fi
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
    sleep 1
    adb shell am start -n com.aethon.stash/.MainActivity >/dev/null 2>&1
    sleep 2
  done
  dump_layout "$scale" | tee -a "$OUT/layout-$scale.txt"
  adb exec-out screencap -p > "$OUT/screen-$scale.png" 2>/dev/null || say "NOT MEASURED: no screenshot at scale $scale"
  [ -s "$OUT/screen-$scale.png" ] || say "NOT MEASURED: the screenshot at scale $scale is empty"
  # The same screen in each locale, so the wrap can be looked at and not only computed. Per-app locale is an
  # API 33 command; where the device refuses it the row is named as not measured rather than skipped quietly.
  for loc in $LOCALES; do
    if adb shell cmd locale set-app-locales com.aethon.stash --locales "$loc" >/dev/null 2>&1; then
      adb shell am force-stop com.aethon.stash >/dev/null 2>&1
      sleep 1
      adb shell am start -n com.aethon.stash/.MainActivity >/dev/null 2>&1
      sleep 5
      dump_layout "$scale-$loc" | tee -a "$OUT/layout-$scale-$loc.txt"
      adb exec-out screencap -p > "$OUT/screen-$scale-$loc.png" 2>/dev/null || true
    else
      nm "the device refused a per-app locale ($loc) at scale $scale, so that row was not photographed"
      break
    fi
  done
  # Six of the seven per-locale images came out byte-identical on 15 December 2026: the command reported
  # success and the app went on drawing English, so "a screenshot per locale" was one screenshot repeated.
  # Identical images are the app not following the locale, and that is a row nobody measured, not a pass.
  if [ -s "$OUT/screen-$scale.png" ]; then
    plain=$(md5sum "$OUT/screen-$scale.png" | cut -d' ' -f1)
    same=0; seen=0
    for loc in $LOCALES; do
      f="$OUT/screen-$scale-$loc.png"
      [ -s "$f" ] || continue
      seen=$((seen + 1))
      [ "$(md5sum "$f" | cut -d' ' -f1)" = "$plain" ] && same=$((same + 1))
    done
    if [ "$seen" -gt 0 ] && [ "$same" = "$seen" ]; then
      nm "every per-locale screen at scale $scale is the same image as the plain one ($same of $seen), so the app did not follow the per-app locale and those rows were not photographed"
    fi
  fi
  adb shell cmd locale set-app-locales com.aethon.stash --locales "" >/dev/null 2>&1 || true
  adb shell am force-stop com.aethon.stash >/dev/null 2>&1
  adb shell am start -n com.aethon.stash/.MainActivity >/dev/null 2>&1
  sleep 4
  # After the locale is cleared the app is back on its default screen, and this is the dump the pairs use:
  # the earlier one ran before the per-locale pass and could catch a dialog instead of the app.
  dump_layout "$scale" | tee -a "$OUT/layout-$scale.txt"
  adb exec-out screencap -p > "$OUT/screen-$scale.png" 2>/dev/null || true
  adb shell am force-stop com.aethon.stash >/dev/null 2>&1
  adb logcat -c >/dev/null 2>&1
  adb shell am start -n app.hintfit/.Measure >/dev/null 2>&1
  sleep 4
  adb logcat -d -s HINTFIT > "$OUT/hintfit-$scale.txt" 2>&1
  grep -a 'HINTFIT' "$OUT/hintfit-$scale.txt" | sed 's/^.*HINTFIT *: *//' | sed 's/^/    /' | tee -a "$OUT/probe.txt"
done

say ""
say "--- the pairs"
PAIRS=$(python3 - "$OUT" "$LOCALES" <<'PY'
import sys, os, re
out, locales = sys.argv[1], sys.argv[2].split()
def read(scale):
    field = None; buttons = []; screen = None
    p = os.path.join(out, 'layout-%s.txt' % scale)
    # A dump this run never wrote is "not measured", not a traceback: until 2026-12-15 a missing
    # layout file ended this block in FileNotFoundError, so the one sentence a reader needs was a
    # Python stack and the adapter had nothing of the gate's own to carry.
    if not os.path.exists(p):
        return None, [], None, {}
    for line in open(p, encoding='utf-8', errors='replace'):
        f = line.split()
        if not f: continue
        if f[0] == 'FIELD': field = tuple(int(x) for x in f[1:5])
        elif f[0] == 'BUTTON': buttons.append((f[1], tuple(int(x) for x in f[2:6])))
        elif f[0] == 'SCREEN': screen = (int(f[1]), int(f[2]))
    widths = {}
    hp = os.path.join(out, 'hintfit-%s.txt' % scale)
    if not os.path.exists(hp):
        return field, buttons, screen, widths
    for line in open(hp, encoding='utf-8', errors='replace'):
        m = re.search(r'locale=(\S+) widthPx=(\d+)', line)
        if m: widths[m.group(1)] = int(m.group(2))
    return field, buttons, screen, widths
data = {s: read(s) for s in ('1.0', '1.3')}
f10, b10, s10, w10 = data['1.0']
f13, b13, s13, w13 = data['1.3']
if not f10 or not f13:
    print('NOT MEASURED: the field was not in the dump at one of the two scales, so no pair can be formed')
    sys.exit(3)
fw10, fh10 = f10[2] - f10[0], f10[3] - f10[1]
fw13, fh13 = f13[2] - f13[0], f13[3] - f13[1]
print('field: %d x %d px at 1.0, %d x %d px at 1.3' % (fw10, fh10, fw13, fh13))
if s10: print('screen: %d x %d' % s10)
print('%-4s %8s %8s %7s %7s %6s' % ('loc', 'w@1.0', 'w@1.3', 'field', 'lines', 'verdict'))
bad = []
nowidth = 0
for loc in locales:
    a = w10.get(loc); b = w13.get(loc)
    if b is None:
        nowidth += 1
        print('%-4s %8s %8s %7d %7s %6s' % (loc, a if a else '-', '-', fw13, '-', 'NO WIDTH'))
        continue
    lines = -(-b // fw13) if fw13 else 0
    verdict = 'ok' if lines <= 2 else 'OVERFLOW'
    if lines > 2: bad.append(loc)
    print('%-4s %8s %8d %7d %7d %6s' % (loc, a if a else '-', b, fw13, lines, verdict))
print()
print('buttons under the field, at 1.0 and at 1.3 (y1,y2 of their bounds):')
for label, bb in b10:
    print('  %-24s 1.0: y %d..%d' % (label, bb[1], bb[3]))
for label, bb in b13:
    print('  %-24s 1.3: y %d..%d' % (label, bb[1], bb[3]))
if s13:
    off = [l for l, bb in b13 if bb[3] > s13[1]]
    print('off-screen at 1.3: %s' % (', '.join(off) if off else 'none'))
if bad:
    print('OVERFLOW at 1.3 (more than two lines): %s' % ', '.join(bad))
if nowidth:
    # A locale whose width this run never read has not been judged, and "NO WIDTH" in a table under a
    # PASS line is a green nobody earned. The gate says so and exits 3.
    print('NOT MEASURED: %d of %d locale(s) had no width at 1.3, so their fit was not judged' % (nowidth, len(locales)))
    sys.exit(3)
PY
); PAIRS_RC=$?
printf '%s\n' "$PAIRS" | tee -a "$OUT/probe.txt"
# Below the field: the Recent block against the navigation bar, and the chips row against its own viewport.
# Both were visible in the 1.3 screenshot and absent from the table on 2026-12-15, which is how a report can
# carry a picture and still miss what the picture shows.
BELOW=$(python3 - "$OUT" <<'PY'
import sys, os
out = sys.argv[1]
def rows(scale):
    d = {}
    p = os.path.join(out, 'layout-%s.txt' % scale)
    if not os.path.exists(p):
        return None
    for line in open(p, encoding='utf-8', errors='replace'):
        f = line.split()
        if not f: continue
        if f[0] in ('RECENT', 'NAV', 'EMPTYLINE'):
            d[f[0]] = tuple(int(x) for x in f[1:5])
        elif f[0] == 'CHIPS' and len(f) >= 10:
            # CHIPS view <x1> <x2> content <x1> <x2> last <x1> <x2> - read by position in the line, and a
            # line that does not carry all six numbers is not a chips row.
            d['CHIPS'] = {'view': (int(f[2]), int(f[3])), 'content': (int(f[5]), int(f[6])),
                          'last': (int(f[8]), int(f[9]))}
        elif f[0] == 'SCREEN':
            d['SCREEN'] = (int(f[1]), int(f[2]))
    return d
a, b = rows('1.0'), rows('1.3')
if a is None or b is None:
    print('NOT MEASURED: a layout dump is missing, so nothing below the field was compared')
    sys.exit(3)
bad = 0
print('below the field, at 1.0 and at 1.3:')
for s, d in (('1.0', a), ('1.3', b)):
    nav = d.get('NAV'); rec = d.get('RECENT'); emp = d.get('EMPTYLINE')
    if not nav or not rec:
        print('  %s: NOT MEASURED - no navigation bar or no Recent row in the dump' % s); bad += 1; continue
    print('  %s: Recent ends y=%d, navigation bar starts y=%d, gap %d px; the line under Recent: %s'
          % (s, rec[3], nav[1], nav[1] - rec[3], ('y %d..%d' % (emp[1], emp[3])) if emp else 'ABSENT'))
nav13 = b.get('NAV'); rec13 = b.get('RECENT')
if nav13 and rec13:
    if nav13[1] - rec13[3] < 0:
        print('FAIL: at 1.3 the Recent block runs under the navigation bar (%d px past its top)' % (rec13[3] - nav13[1])); bad += 1
    elif a.get('EMPTYLINE') and not b.get('EMPTYLINE'):
        print('FAIL: at 1.3 the line under the Recent heading is gone (it is at y %d..%d at 1.0), so the block was pushed into the bar'
              % (a['EMPTYLINE'][1], a['EMPTYLINE'][3])); bad += 1
    else:
        print('ok: the Recent block clears the navigation bar at 1.3')
for s, d in (('1.0', a), ('1.3', b)):
    c = d.get('CHIPS')
    if not c:
        print('  %s: NOT MEASURED - no chips row in the dump' % s); continue
    v1, v2 = c['view']; k1, k2 = c['content']; l1, l2 = c['last']
    print('  %s: chips viewport %d..%d (%d px), content %d..%d (%d px), last chip %d..%d (%d px)'
          % (s, v1, v2, v2 - v1, k1, k2, k2 - k1, l1, l2, l2 - l1))
    # Cut, not merely full: the content reaches the viewport's own right edge and the last chip ends exactly
    # there. At 1.0 the content stops 79 px short of that edge and the last chip is whole; at 1.3 the same
    # chip is narrower than at 1.0 while its text is larger, which is a chip with its right side taken off.
    if k2 >= v2 and l2 >= v2:
        prev = a.get('CHIPS') or b.get('CHIPS')
        was = prev['last'][1] - prev['last'][0] if prev else None
        print('FAIL: at %s the chips content is full to its %d px viewport and the last chip ends exactly at the edge,'
              ' %d px wide%s - cut mid-chip, and the row gives no sign it scrolls'
              % (s, v2 - v1, l2 - l1, (' (it was %d px at 1.0)' % was) if was else '')); bad += 1
sys.exit(1 if bad else 0)
PY
); BELOW_RC=$?
printf '%s\n' "$BELOW" | tee -a "$OUT/probe.txt"
[ "$BELOW_RC" = 0 ] || FAILS=$((FAILS+1))
[ "$PAIRS_RC" = 0 ] || { say "COULD-NOT-RUN: the pairs below are not a measurement of every locale - a dump was missing, the field was not found, or a width was never read - so whether the hint fits the field is not answered"; exit 3; }
say ""
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS row(s) went red"; exit 1; fi
# A row nobody measured is not a pass. Until 2026-12-15 this exited 0 and printed PARTIAL, which
# is the same disease as the five instances that afternoon: a green whose instrument was blind.
if [ "$NM" != 0 ]; then say "COULD-NOT-RUN: $NM row(s) NOT MEASURED"; exit 3; fi
say "PASS: the pairs above were measured on the device at both scales"
exit 0
