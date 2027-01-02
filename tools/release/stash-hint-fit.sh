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
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of keytool without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v keytool >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no keytool on this machine, so nothing was proved here"; exit 3; }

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
parent = {c: p for p in root.iter() for c in p}
nodes = list(root.iter('node'))
# The line under the Recent heading: the next labelled TextView below it, taken by document order. Matching the
# English words of the empty state was the reason this row read ABSENT in every non-English locale.
for i, n in enumerate(nodes):
    if (n.get('text') or '').strip() != 'Recent':
        continue
    rbb = bounds(n)
    for m in nodes[i + 1:]:
        mbb = bounds(m)
        if (m.get('class') == 'android.widget.TextView' and (m.get('text') or '').strip() and mbb
                and rbb and mbb[1] >= rbb[3]):
            print('EMPTYLINE %d %d %d %d' % mbb)
            break
    break
for n in nodes:
    if (n.get('text') or '').strip() == 'Home':
        p2 = parent.get(parent.get(n))
        bb2 = bounds(p2) if p2 is not None else None
        if bb2:
            print('NAV %d %d %d %d' % bb2)
        break
# The column the content scrolls in and the floor it stops at: since 15 December the content column scrolls
# above the navigation bar instead of running into it, so the bar's top edge is a hard floor for the content.
for n in nodes:
    sbb = bounds(n)
    if n.get('class') == 'android.widget.ScrollView' and sbb:
        print('SCROLLVIEW %d %d %d %d' % sbb)
        break
# The chips: five platform names in a Flow that wraps since 15 December. They are found by their own labels,
# which no locale translates. Matching the custom class name was the instrument's own fault on the 18:18 run:
# the group reports itself as android.view.ViewGroup, nothing was found, and two rows went unmeasured.
CHIPNAMES = ('YouTube', 'TikTok', 'Instagram', 'Facebook', 'Smule')
chips = []
for n in nodes:
    ct = (n.get('text') or '').strip()
    cbb = bounds(n)
    if cbb and ct in CHIPNAMES:
        chips.append((ct, cbb, n))
        print('CHIP %s %d %d %d %d' % (ct, cbb[0], cbb[1], cbb[2], cbb[3]))
if chips:
    box = parent.get(chips[0][2])
    bbx = bounds(box) if box is not None else None
    if bbx:
        print('CHIPBOX %d %d %d %d' % bbx)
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
      # A HASH THAT COULD NOT BE READ IS NOT "A DIFFERENT SCREENSHOT". Comparing the empty answer with $plain
      # simply did not count the file, so a broken read lowered the count of identical screens and nothing said
      # so. It is named here instead.
      _h=$(md5sum "$f" | cut -d' ' -f1)
      [ -n "$_h" ] || { echo "COULD-NOT-RUN: $f could not be hashed, so whether it is the same screen as the plain one was not measured"; exit 3; }
      [ "$_h" = "$plain" ] && same=$((same + 1))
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
  dump_layout "$scale" > "$OUT/layout-$scale-plain.raw"
  cp "$OUT/layout-$scale-plain.raw" "$OUT/layout-$scale.txt"
  # At 1.3 the content column scrolls, so the Recent block sits below the fold and a dump taken without
  # scrolling cannot see it - which is how the 18:31 run reported "no navigation bar or no Recent row" for a
  # screen that was laid out correctly. A row that cannot see the block is not a pass: the column is swiped
  # until the block is in the dump, and the dump that carries it is the one those rows are read from.
  SWIPES=0
  if grep -q '^RECENT ' "$OUT/layout-$scale-plain.raw"; then
    cp "$OUT/layout-$scale-plain.raw" "$OUT/layout-$scale-scrolled.raw"
  else
    while [ "$SWIPES" -lt 3 ]; do
      SWIPES=$((SWIPES + 1))
      adb shell input swipe 540 1560 540 800 250 >/dev/null 2>&1
      sleep 1
      dump_layout "$scale-s$SWIPES" > "$OUT/layout-$scale-scrolled.raw"
      grep -q '^RECENT ' "$OUT/layout-$scale-scrolled.raw" && break
    done
    adb exec-out screencap -p > "$OUT/screen-$scale-scrolled.png" 2>/dev/null || true
  fi
  { echo "SCROLLED $SWIPES"; cat "$OUT/layout-$scale-scrolled.raw"; } > "$OUT/layout-$scale-scrolled.txt"
  say "  at $scale the Recent block was reached after $SWIPES swipe(s) of the content column"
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

def read(path):
    d = {'chips': []}
    if not os.path.exists(path):
        return None
    for line in open(path, encoding='utf-8', errors='replace'):
        f = line.split()
        if not f:
            continue
        if f[0] in ('RECENT', 'NAV', 'EMPTYLINE', 'SCROLLVIEW', 'CHIPBOX'):
            d[f[0]] = tuple(int(x) for x in f[1:5])
        elif f[0] == 'CHIP' and len(f) >= 6:
            d['chips'].append((f[1], tuple(int(x) for x in f[2:6])))
        elif f[0] == 'SCROLLED' and len(f) >= 2:
            d['scrolled'] = int(f[1])
        elif f[0] == 'SCREEN' and len(f) >= 3:
            d['screen'] = (int(f[1]), int(f[2]))
    return d

a = read(os.path.join(out, 'layout-1.0-scrolled.txt'))
b = read(os.path.join(out, 'layout-1.3-scrolled.txt'))
ap = read(os.path.join(out, 'layout-1.0-plain.raw'))
bp = read(os.path.join(out, 'layout-1.3-plain.raw'))
if a is None or b is None:
    print('NOT MEASURED: a layout dump is missing, so nothing below the field was compared')
    sys.exit(3)
bad = 0
print('below the field, at 1.0 and at 1.3:')
for s, d, p in (('1.0', a, ap), ('1.3', b, bp)):
    nav = d.get('NAV'); rec = d.get('RECENT'); emp = d.get('EMPTYLINE'); sv = d.get('SCROLLVIEW')
    if not nav or not rec:
        print('  %s: NOT MEASURED - no navigation bar or no Recent row in the dump, even after %d swipe(s)'
              % (s, d.get('scrolled', 0)))
        bad += 1
        continue
    print('  %s: content column %s, Recent ends y=%d, navigation bar starts y=%d, gap %d px; the line under'
          ' Recent: %s; reached after %d swipe(s)'
          % (s, ('y %d..%d' % (sv[1], sv[3])) if sv else 'not in the dump', rec[3], nav[1], nav[1] - rec[3],
             ('y %d..%d' % (emp[1], emp[3])) if emp else 'ABSENT', d.get('scrolled', 0)))
    if nav[1] - rec[3] < 0:
        print('FAIL: at %s the Recent block runs %d px under the navigation bar' % (s, rec[3] - nav[1]))
        bad += 1
    elif not emp:
        print('FAIL: at %s the line under the Recent heading is gone, so the block lost content rather than'
              ' moving' % s)
        bad += 1
    elif emp[3] > nav[1]:
        print('FAIL: at %s the line under the Recent heading ends at y=%d, %d px past the bar top y=%d'
              % (s, emp[3], emp[3] - nav[1], nav[1]))
        bad += 1
    else:
        print('    ok: the Recent block and its line clear the bar at %s' % s)
    # The bar is a fixed floor: it must not move between the unscrolled screen and the scrolled one, or what
    # was measured is the bar sliding rather than the content scrolling under it.
    pnav = (p or {}).get('NAV')
    if pnav and pnav[1] != nav[1]:
        print('FAIL: at %s the navigation bar moved from y=%d to y=%d between the two dumps'
              % (s, pnav[1], nav[1]))
        bad += 1
for s, d in (('1.0', a), ('1.3', b)):
    chips = d['chips']; box = d.get('CHIPBOX')
    if len(chips) != 5 or not box:
        print('  %s: NOT MEASURED - %d of the 5 chips and %s chips container in the dump'
              % (s, len(chips), 'a' if box else 'no'))
        bad += 1
        continue
    bands = []
    for name, bb in chips:
        if not bands or bb[1] >= bands[-1][0] + 40:
            bands.append([bb[1], []])
        bands[-1][1].append(name)
    right = max(bb[2] for _, bb in chips)
    lastname, lastbb = chips[-1][0], chips[-1][1]
    print('  %s: chips container %d..%d (%d px), 5 chips in %d row(s) %s, content right edge %d (%d px inside'
          ' the container), last chip %s %d..%d (%d px)'
          % (s, box[0], box[2], box[2] - box[0], len(bands),
             ' / '.join('+'.join(names) for _, names in bands), right, box[2] - right,
             lastname, lastbb[0], lastbb[2], lastbb[2] - lastbb[0]))
    if right > box[2]:
        print('FAIL: at %s a chip runs %d px past the chips container' % (s, right - box[2]))
        bad += 1
    scr = d.get('screen')
    if scr and right > scr[0]:
        print('FAIL: at %s a chip runs %d px past the %d px screen' % (s, right - scr[0], scr[0]))
        bad += 1
b10 = a['chips']; b13 = b['chips']
if len(b10) == 5 and len(b13) == 5:
    if b13[-1][1][2] <= (b.get('CHIPBOX') or (0, 0, 0, 0))[2] and len({bb[1] for _, bb in b13}) > 1:
        print('    ok: at 1.3 the five chips wrap to a second row inside the container instead of being cut')
    elif len({bb[1] for _, bb in b13}) == 1:
        print('    ok: at 1.3 the five chips still fit on one row inside the container')
sys.exit(1 if bad else 0)
PY
); BELOW_RC=$?
printf '%s\n' "$BELOW" | tee -a "$OUT/probe.txt"
[ "$BELOW_RC" = 0 ] || FAILS=$((FAILS+1))

# The five bottom-bar icons, each of which must draw a picture. The Library icon drew 16 lit pixels out of
# 3364 in every locale at both scales on 1.1.3 - a sliver above the word - because its drawable carried two
# polygons over the same outline wound opposite ways, and under the default non-zero fill rule they cancel.
# A person looking at a screenshot was the only thing that caught it, so the count is a row now: the icon's
# box comes from the dump, the ink inside it from the screenshot, and an icon under a quarter of the median
# of the five is a glyph that did not draw.
INK=$(python3 - "$OUT" "$LOCALES" <<'PY'
import sys, os, re, statistics
import xml.etree.ElementTree as ET
from PIL import Image
from collections import Counter
out, locales = sys.argv[1], sys.argv[2].split()
def bounds(n):
    m = re.match(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', n.get('bounds', ''))
    return tuple(int(x) for x in m.groups()) if m else None
def ink(im, box):
    px = list(im.crop(box).convert('RGB').getdata())
    bg = Counter(px).most_common(1)[0][0]
    return sum(1 for p in px if max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2])) > 18)
print('the ink each bottom-bar icon draws, at 1.0 and at 1.3, in every locale:')
bad = 0
rows = 0
for scale in ('1.0', '1.3'):
    for loc in [''] + locales:
        f = os.path.join(out, 'ui-%s%s.xml' % (scale, ('-' + loc) if loc else ''))
        s = os.path.join(out, 'screen-%s%s.png' % (scale, ('-' + loc) if loc else ''))
        if not (os.path.exists(f) and os.path.exists(s)):
            continue
        root = ET.parse(f).getroot()
        kids = None
        for n in root.iter('node'):
            if n.get('class') != 'android.widget.LinearLayout':
                continue
            k = [c for c in n if bounds(c)]
            if len(k) == 5 and all(c.get('clickable') == 'true' for c in k):
                kids = k
                break
        if kids is None:
            print('  %s %s: NOT MEASURED - no bottom bar in the dump' % (scale, loc or 'en'))
            bad += 1
            continue
        im = Image.open(s)
        counts = []
        for c in kids:
            ic = [m for m in c.iter('node') if m.get('class') == 'android.widget.ImageView' and bounds(m)]
            counts.append(ink(im, bounds(ic[0])) if ic else None)
        if any(c is None for c in counts):
            print('  %s %s: NOT MEASURED - an icon has no view in the dump' % (scale, loc or 'en'))
            bad += 1
            continue
        rows += 1
        med = statistics.median(counts)
        worst = min(counts)
        verdict = 'ok' if worst >= med * 0.25 else 'FAIL'
        print('  %s %-2s ink %s px (median %d, worst %d) %s'
              % (scale, loc or 'en', ' '.join('%5d' % c for c in counts), med, worst, verdict))
        if worst < med * 0.25:
            print('FAIL: at %s in %s the icon drawing %d px is under a quarter of the median %d - a glyph'
                  ' that did not draw, not a small one' % (scale, loc or 'en', worst, med))
            bad += 1
if rows == 0:
    print('NOT MEASURED: no scale and locale produced a bottom bar to count')
    sys.exit(3)
sys.exit(1 if bad else 0)
PY
); INK_RC=$?
printf '%s\n' "$INK" | tee -a "$OUT/probe.txt"
[ "$INK_RC" = 0 ] || FAILS=$((FAILS+1))
[ "$PAIRS_RC" = 0 ] || { say "COULD-NOT-RUN: the pairs below are not a measurement of every locale - a dump was missing, the field was not found, or a width was never read - so whether the hint fits the field is not answered"; exit 3; }
say ""
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS row(s) went red"; exit 1; fi
# A row nobody measured is not a pass. Until 2026-12-15 this exited 0 and printed PARTIAL, which
# is the same disease as the five instances that afternoon: a green whose instrument was blind.
if [ "$NM" != 0 ]; then say "COULD-NOT-RUN: $NM row(s) NOT MEASURED"; exit 3; fi
say "PASS: the pairs above were measured on the device at both scales"
exit 0
