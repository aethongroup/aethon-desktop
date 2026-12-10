#!/usr/bin/env bash
# The arabic gate's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the set -e it carried was inert: a command could fail on
# line three, line twenty could pass, and the step went green. Here errexit is real, and the gate can be
# run by hand against an attached device with the same code the workflow runs.
#
#   EXPECT_LANG=he DEVICE_LOCALE=he-IL bash tools/device/arabic_gate_run.sh
#
# Needs: adb, a device or emulator with the APK installed path apk/*.apk, websocket-client.
set -euo pipefail

: "${EXPECT_LANG:?EXPECT_LANG must be set - it is the language the page must be in}"
: "${DEVICE_LOCALE:?DEVICE_LOCALE must be set - it is the locale the device boots with}"

rm -f /tmp/gate_rc /tmp/legal_rc

python3 -m pip install --quiet websocket-client
echo "--- emulator api level $(adb shell getprop ro.build.version.sdk), requested locale $DEVICE_LOCALE"
adb root || true
sleep 3
adb shell "settings put system system_locales $DEVICE_LOCALE"
adb shell "setprop persist.sys.locale $DEVICE_LOCALE"
adb shell "setprop ctl.restart zygote" || true
sleep 25
echo "--- device locale now: $(adb shell getprop persist.sys.locale)"
adb install -r apk/*.apk
# A fresh install is app data with nothing in it. The app creates its own sample project on first load, and
# a run that starts from a previous run's data is a different starting state - which is exactly what the
# two-state check inside arabic_check.py exists to compare against.
adb shell pm clear dev.aethongroup.prism || true
python3 tools/device/arabic_check.py | tee arabic.txt || echo red > /tmp/gate_rc
# Both starting states' counts, carried to the RESULT line: a verdict is only worth something if it is the
# same verdict on the same surface from a fresh install and after a language switch.
SS=$(grep -m1 '^SURFACE STATES: fresh' arabic.txt || echo 'SURFACE STATES: not printed')
# A red gate must not cost the second proof. The verdict is remembered and the step still
# fails on it, but the legal-row capture runs either way: one emulator session is the scarcest
# thing here, and a run that proves one thing and skips the other spends it twice.
# This runner gives each line of the script its own shell, so a variable set on one line is
# gone on the next. The verdicts are carried in marker files instead of in shell variables.
grep -qF "VERDICT PASS [$EXPECT_LANG]" arabic.txt || echo red > /tmp/gate_rc
# The policy row is measured in the app, in Arabic, in this same run: the browser number
# (352x29 at 390 wide) settles the page and not the WebView, and a WebView is not a browser.
# The device is switched to ar-EG for it, because the page follows the device's language and
# a frame taken under another locale answers a different question.
echo "--- switching the device to ar-EG for the legal-row capture"
adb shell "settings put system system_locales ar-EG"
adb shell "setprop persist.sys.locale ar-EG"
adb shell "setprop ctl.restart zygote" || true
# The locale has to have actually taken before the app is relaunched: the restart is asynchronous, and a
# capture taken too early reads the previous language - one run answered lang=he here and the Arabic
# measurement failed for the right reason but the wrong cause.
for i in $(seq 1 20); do L=$(adb shell getprop persist.sys.locale | tr -d '\r'); [ "$L" = "ar-EG" ] && break; sleep 3; done
echo "--- locale before the capture: $(adb shell getprop persist.sys.locale | tr -d '\r')"
sleep 25
# The app remembers the language it was last set to, and arabic_check.py leaves it on fr after
# its switch test. A capture taken now would answer in French - the wrong question - so the
# app's own state is cleared and it starts again from the device locale, which is ar-EG here.
adb shell pm clear dev.aethongroup.prism || true
adb shell am force-stop dev.aethongroup.prism || true
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 12
python3 tools/device/prism_legal_row.py | tee legalrow.txt || echo red > /tmp/legal_rc
# One retry with a fresh launch: the page can come up before the locale has settled into the WebView, and
# a second attempt costs seconds against an emulator session that costs minutes.
grep -qF "LEGAL ROW: PASS" legalrow.txt || { adb shell am force-stop dev.aethongroup.prism || true; sleep 3; adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true; sleep 12; python3 tools/device/prism_legal_row.py | tee -a legalrow.txt || true; }
grep -qF "LEGAL ROW: PASS" legalrow.txt || echo red > /tmp/legal_rc
test -f /tmp/gate_rc && echo "=== the locale verdict is red (see arabic.txt); the legal row was measured anyway" || true
test -f /tmp/legal_rc && echo "=== the legal row is red (see legalrow.txt)" || true
# One rule, the same one every gate here uses: any failed row is RED, else an instrument fault
# with no measurement at all is COULD-NOT-RUN, else GREEN - with the counts on the RESULT line.
# The step used to end on a bare boolean, so it could fail with nothing behind it and pass with
# nothing measured (the empty-verdict shape at lines 127-129).
# The row a person reads first on the run page. Without it the first person to see a red he-IL
# run tomorrow fixes the gate instead of the strings.
echo "- this gate is red on the sample project's two English strings (\`PRISM Sample\`, \`IMG\`) until the fill pipeline lands; the gate is not the fault - it measures the surface from a fresh install and after a language switch and fails if the two counts disagree" >> "$GITHUB_STEP_SUMMARY"
test -s legalrow.txt || { echo "RESULT: COULD-NOT-RUN - the legal row wrote nothing at all (legal rows 0); $SS"; exit 1; }
test -f /tmp/gate_rc && { echo "RESULT: RED - locale verdict fail, legal row $([ -f /tmp/legal_rc ] && echo fail || echo pass) (locale lines $(grep -c . arabic.txt || true), legal rows $(grep -c 'LEGAL ROW:' legalrow.txt || true)); $SS"; exit 1; } || true
test -f /tmp/legal_rc && { echo "RESULT: RED - locale verdict pass, legal row fail (locale lines $(grep -c . arabic.txt || true), legal rows $(grep -c 'LEGAL ROW:' legalrow.txt || true)); $SS"; exit 1; } || true
# A green must never be reachable by measuring a smaller surface: the verdict's own floor is 60 visible
# lines, and a read under it is an instrument fault, not a pass. The counts print either way, so a zero
# reads as "0 of 0" on the row rather than as a quiet success.
test "$(grep -c . arabic.txt || true)" -ge 60 || { echo "RESULT: COULD-NOT-RUN - the locale read carried $(grep -c . arabic.txt || true) visible lines, under the 60-line floor, so this run measured a surface too small to mean anything; $SS"; exit 1; }
echo "RESULT: GREEN - locale verdict pass, legal row pass (locale lines $(grep -c . arabic.txt || true), legal rows $(grep -c 'LEGAL ROW:' legalrow.txt || true)); $SS"
