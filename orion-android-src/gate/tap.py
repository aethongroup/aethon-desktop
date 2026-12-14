#!/usr/bin/env python3
"""Tap the control whose text or content-desc matches, then prove the screen answered.

    python3 gate/tap.py 'While using the app|Allow' [--wait SECONDS]

Why this is more than one tap: on 2026-12-12 ORION's run pressed Android's camera dialog six times and
the dialog stayed on screen, with its nodes readable and clickable - "WHILE USING THE APP" at
[188,158][656,214]. A press that lands and a press that misses look identical afterwards unless
something reads the screen again, so a harness that taps once and returns success is measuring its own
confidence. The same shape cost Al-Hayat an hour: "Allow from this source" had to be pressed on
Android's own settings screen, and a tap aimed at the app's row hit nothing.

What it does now:
  * finds the node by its own text or content-desc, and if that node is not itself clickable it walks up
    to the nearest clickable ancestor - the button that owns the label - and taps that, using that
    ancestor's bounds rather than the label's;
  * waits for the match to disappear from the screen, and only then says it tapped;
  * on failure it prints the nodes it did see, with their bounds and whether they were clickable, so the
    log names what was on the glass instead of reporting a timeout.

Exit: 0 tapped and the match is gone; 1 nothing matched; 4 tapped but the match survived the wait.
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

BOUNDS = re.compile(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]')


def norm(value):
    """Labels as Android draws them, normalised for matching.

    Two things made the ORION press fail while the node was readable and clickable: the dialog draws
    "WHILE USING THE APP" and the call site asks for "While using the app", and "DON'T ALLOW" carries a
    typographic apostrophe. So case is folded and both apostrophes become the straight one.
    """
    return (value or '').replace('\u2019', "'").replace('\u2018', "'").strip()


# The vocabulary of a permission dialog, in both languages the app is tested in. A pattern that asks to
# allow is matched against allow buttons by resource-id as well as by label, because the id does not
# change with case or language and the label does both.
ALLOW_ASK = re.compile(norm(r'allow|while using|only this time|\u0627\u0644\u0633\u0645\u0627\u062d|\u0623\u062b\u0646\u0627\u0621'), re.IGNORECASE)
DENY_ASK = re.compile(norm(r"deny|don'?t allow|\u0644\u0627 \u062a\u0633\u0645\u062d|\u0631\u0641\u0636"), re.IGNORECASE)
ALLOW_IDS = (
    'permission_allow_foreground_only_button',
    'permission_allow_one_time_button',
    'permission_allow_button',
    'permission_allow_all_button',
    'permission_allow_all_apps_button',
)
DENY_IDS = (
    'permission_deny_button',
    'permission_deny_and_dont_ask_again_button',
)
DENY_TEXT = re.compile(norm(r"don'?t allow|^deny\b|\u0644\u0627 \u062a\u0633\u0645\u062d"), re.IGNORECASE)


def is_deny(node):
    """A refusal is never pressed by accident.

    Folding case is what makes the uppercase label match, and the same folding would let a pattern
    containing "Allow" match "DON'T ALLOW" - a grant turned into a refusal by a matcher. So a deny node
    is skipped unless the caller's own pattern asks to deny, and it is never reached through the id route.
    """
    rid = node.get('resource-id') or ''
    if any(rid.endswith(d) for d in DENY_IDS):
        return True
    for attr in ('text', 'content-desc'):
        if DENY_TEXT.search(norm(node.get(attr))):
            return True
    return False


def dump():
    for _ in range(3):
        subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/tap.xml'],
                       capture_output=True)
        out = subprocess.run(['adb', 'shell', 'cat', '/sdcard/tap.xml'],
                             capture_output=True, text=True).stdout
        if '<?xml' in out:
            try:
                return ET.fromstring(out[out.index('<?xml'):])
            except Exception:
                continue
    return None


def label(node):
    return ((node.get('text') or '') + ' ' + (node.get('content-desc') or '')).strip()


def _pressable(node, root, parent):
    """The node to press for this match: the match itself, or the nearest clickable ancestor above it."""
    target, guard = node, 0
    while target is not None and target.get('clickable') != 'true' and guard < 6:
        target, guard = parent.get(target), guard + 1
    if target is None or target.get('clickable') != 'true':
        return None
    m = BOUNDS.match(target.get('bounds') or '')
    if not m:
        return None
    x1, y1, x2, y2 = map(int, m.groups())
    if x2 <= x1 or y2 <= y1:
        return None
    return target, (x1 + x2) // 2, (y1 + y2) // 2


def find(root, pat, pattern_text):
    """(label node, pressed node, x, y) or four Nones. Label first, then the allow id."""
    parent = {c: p for p in root.iter() for c in p}
    wants_deny = bool(DENY_ASK.search(norm(pattern_text)))
    for node in root.iter('node'):
        if is_deny(node) and not wants_deny:
            continue
        for attr in ('text', 'content-desc'):
            value = norm(node.get(attr))
            if value and pat.search(value):
                got = _pressable(node, root, parent)
                if got:
                    return node, got[0], got[1], got[2]
    if ALLOW_ASK.search(norm(pattern_text)) and not wants_deny:
        for node in root.iter('node'):
            if node.get('clickable') != 'true' or is_deny(node):
                continue
            rid = node.get('resource-id') or ''
            if any(rid.endswith(a) for a in ALLOW_IDS):
                got = _pressable(node, root, parent)
                if got:
                    return node, got[0], got[1], got[2]
    return None, None, None, None


def screen_state(pat):
    """('present', node) / ('gone', None) / ('unreadable', None) - three states, not two.

    A screen that cannot be read is not a screen that answered, and a harness that treats them the same
    reports a tap it never saw land.
    """
    root = dump()
    if root is None:
        return 'unreadable', None
    for node in root.iter('node'):
        if pat.search(label(node)):
            return 'present', node
    return 'gone', None


def describe(root, limit=12):
    if root is None:
        print('  the screen could not be read at all, so nothing can be said about what was on it')
        return
    print('  what was on screen (text, bounds, clickable):')
    shown = 0
    for node in root.iter('node'):
        text = label(node)
        if not text:
            continue
        print('    %-50r %-22s clickable=%s' % (text[:50], node.get('bounds'), node.get('clickable')))
        shown += 1
        if shown >= limit:
            print('    ...')
            break


def main(argv):
    if len(argv) < 2:
        print('usage: tap.py PATTERN [--wait SECONDS]')
        return 3
    pat = re.compile(norm(argv[1]), re.IGNORECASE)
    wait = 6.0
    if '--wait' in argv:
        try:
            wait = float(argv[argv.index('--wait') + 1])
        except Exception:
            print('FAIL: --wait needs a number of seconds')
            return 3

    root = dump()
    if root is None:
        print('FAIL: the screen could not be read, so nothing was tapped and nothing is claimed')
        return 1
    node, target, x, y = find(root, pat, argv[1])
    if node is None:
        print('FAIL: nothing on screen matches %r, so there was nothing to press' % argv[1])
        describe(root)
        return 1

    print('tapping %r via its %s at %d,%d (bounds %s)'
          % (label(node)[:60], 'own node' if node is target else 'clickable ancestor',
             x, y, target.get('bounds')))
    subprocess.run(['adb', 'shell', 'input', 'tap', str(x), str(y)])

    deadline = time.time() + wait
    while True:
        state, left = screen_state(pat)
        if state == 'gone':
            print('tapped and the match is gone: the screen answered')
            return 0
        if state == 'unreadable':
            print('FAIL: the screen could not be read after the tap, so whether it answered is unknown - '
                  'that is not the same as the dialog staying up')
            return 4
        if time.time() >= deadline:
            break
        time.sleep(0.7)

    print('FAIL: tapped %r at %d,%d and it is still on screen %gs later, at %s'
          % (label(node)[:60], x, y, wait, left.get('bounds')))
    print('  the press landed and the screen did not answer: that is a fact about the screen, not a timeout')
    return 4


SELF_TEST = r"""
set -u
tmp=$(mktemp -d)
export PATH="$tmp:$PATH"
cat > "$tmp/adb" <<'ADB'
#!/usr/bin/env bash
# A fake adb: dump/cat serve whatever XML the case planted, and input tap records the coordinates and
# swaps in the after-tap XML when the case says the screen should answer.
xml="$FAKE_XML"
case "$1 $2" in
  "shell uiautomator") exit 0 ;;
  "shell cat") cat "$xml"; exit 0 ;;
  "shell input") shift 2; echo "$*" >> "$FAKE_TAPS"; [ -n "${FAKE_AFTER:-}" ] && cp "$FAKE_AFTER" "$xml"; exit 0 ;;
esac
exit 0
ADB
chmod +x "$tmp/adb"
tap_py="$1"

before="$tmp/before.xml"; after="$tmp/after.xml"; taps="$tmp/taps.txt"
cat > "$before" <<'XML'
<?xml version='1.0' encoding='UTF-8'?>
<hierarchy rotation="0">
  <node class="android.widget.FrameLayout" text="" bounds="[0,0][1080,1794]" clickable="false">
    <node class="android.widget.Button" text="" bounds="[188,120][900,260]" clickable="true">
      <node class="android.widget.TextView" text="WHILE USING THE APP" bounds="[188,158][656,214]" clickable="false" />
    </node>
    <node class="android.widget.TextView" text="Only this time" bounds="[188,300][656,356]" clickable="true" />
  </node>
</hierarchy>
XML
cat > "$after" <<'XML'
<?xml version='1.0' encoding='UTF-8'?>
<hierarchy rotation="0"><node class="android.widget.FrameLayout" text="" bounds="[0,0][1080,1794]" clickable="false" /></hierarchy>
XML

fail=0
say() { echo "$1"; }
# 1. the label is not clickable, its button is: the press must go to the button's centre, and the tap is
#    only a success because the match is gone afterwards.
: > "$taps"; cp "$before" "$before.1"
FAKE_XML="$before.1" FAKE_TAPS="$taps" FAKE_AFTER="$after" python3 "$tap_py" 'WHILE USING THE APP' --wait 2 > "$tmp/out1" 2>&1
rc=$?
if [ "$rc" != 0 ]; then say "SELF-TEST FAIL case1: exit $rc"; cat "$tmp/out1"; fail=1
elif [ "$(cat "$taps")" != "tap 544 190" ]; then say "SELF-TEST FAIL case1: tapped $(cat "$taps"), wanted the button's centre 544 190"; fail=1
else say "PASS self-test: a non-clickable label is pressed through its clickable button, at the button's centre"; fi

# 2. nothing matches: exit 1, and it says what was on screen rather than a timeout.
: > "$taps"; cp "$before" "$before.2"
FAKE_XML="$before.2" FAKE_TAPS="$taps" python3 "$tap_py" 'ALLOW EVERYTHING' --wait 1 > "$tmp/out2" 2>&1
rc=$?
if [ "$rc" != 1 ]; then say "SELF-TEST FAIL case2: exit $rc, wanted 1"; cat "$tmp/out2"; fail=1
elif ! grep -q 'WHILE USING THE APP' "$tmp/out2"; then say "SELF-TEST FAIL case2: it did not describe what was on screen"; cat "$tmp/out2"; fail=1
elif [ -s "$taps" ]; then say "SELF-TEST FAIL case2: it tapped something when nothing matched"; fail=1
else say "PASS self-test: nothing matching exits 1, taps nothing, and names what was on the glass"; fi

# 3. the press lands and the screen does not answer: exit 4, not a success and not a timeout.
: > "$taps"; cp "$before" "$before.3"
FAKE_XML="$before.3" FAKE_TAPS="$taps" python3 "$tap_py" 'WHILE USING THE APP' --wait 1 > "$tmp/out3" 2>&1
rc=$?
if [ "$rc" != 4 ]; then say "SELF-TEST FAIL case3: exit $rc, wanted 4"; cat "$tmp/out3"; fail=1
elif ! grep -q 'still on screen' "$tmp/out3"; then say "SELF-TEST FAIL case3: it did not say the dialog stayed"; cat "$tmp/out3"; fail=1
else say "PASS self-test: a press that the screen ignores exits 4 and says the dialog stayed"; fi

# 4. an unreadable screen is not an answered one.
FAKE_XML="$tmp/nothing.xml" FAKE_TAPS="$taps" python3 "$tap_py" 'WHILE USING THE APP' --wait 1 > "$tmp/out4" 2>&1
rc=$?
if [ "$rc" != 1 ]; then say "SELF-TEST FAIL case4: exit $rc, wanted 1 for an unreadable screen before the tap"; cat "$tmp/out4"; fail=1
else say "PASS self-test: an unreadable screen is refused, not treated as answered"; fi

# The dialog the ORION lane dumped, exactly as it drew it: uppercase labels, resource-ids, and a
# typographic apostrophe in the refusal.
cat > "$tmp/dialog.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8'?>
<hierarchy rotation="0">
  <node class="android.widget.FrameLayout" text="" bounds="[0,0][1080,1794]" clickable="false">
    <node class="android.widget.Button" resource-id="com.android.permissioncontroller:id/permission_allow_foreground_only_button" text="WHILE USING THE APP" bounds="[188,158][656,214]" clickable="true" />
    <node class="android.widget.Button" resource-id="com.android.permissioncontroller:id/permission_allow_one_time_button" text="ONLY THIS TIME" bounds="[188,240][656,296]" clickable="true" />
    <node class="android.widget.Button" resource-id="com.android.permissioncontroller:id/permission_deny_button" text="DON’T ALLOW" bounds="[188,320][656,376]" clickable="true" />
  </node>
</hierarchy>
XML

# 5. the label is uppercase and the caller wrote sentence case: it must still find and press it.
: > "$taps"; cp "$tmp/dialog.xml" "$tmp/d5.xml"
FAKE_XML="$tmp/d5.xml" FAKE_TAPS="$taps" FAKE_AFTER="$after" python3 "$tap_py" 'While using the app|Only this time|Allow' --wait 2 > "$tmp/out5" 2>&1
rc=$?
if [ "$rc" != 0 ]; then say "SELF-TEST FAIL case5: exit $rc - an uppercase label did not match a sentence-case pattern"; cat "$tmp/out5"; fail=1
elif [ "$(cat "$taps")" != "tap 422 186" ]; then say "SELF-TEST FAIL case5: tapped $(cat "$taps"), wanted 422 186"; fail=1
else say "PASS self-test: WHILE USING THE APP is matched by a sentence-case pattern and pressed"; fi

# 6. the deny guard: a pattern containing Allow must never press the refusal, whose apostrophe is typographic.
cat > "$tmp/deny.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8'?>
<hierarchy rotation="0">
  <node class="android.widget.FrameLayout" text="" bounds="[0,0][1080,1794]" clickable="false">
    <node class="android.widget.Button" resource-id="com.android.permissioncontroller:id/permission_deny_button" text="DON’T ALLOW" bounds="[188,320][656,376]" clickable="true" />
  </node>
</hierarchy>
XML
: > "$taps"; cp "$tmp/deny.xml" "$tmp/d6.xml"
FAKE_XML="$tmp/d6.xml" FAKE_TAPS="$taps" python3 "$tap_py" 'Allow' --wait 1 > "$tmp/out6" 2>&1
rc=$?
if [ "$rc" != 1 ]; then say "SELF-TEST FAIL case6: exit $rc, wanted 1 - it pressed a refusal"; cat "$tmp/out6"; fail=1
elif [ -s "$taps" ]; then say "SELF-TEST FAIL case6: it tapped $(cat "$taps") on a deny-only dialog"; fail=1
else say "PASS self-test: an allow-shaped pattern never presses DON'T ALLOW, apostrophe or not"; fi

# 7. the id route: labels the pattern does not match, but an allow button is there by its id.
cat > "$tmp/ids.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8'?>
<hierarchy rotation="0">
  <node class="android.widget.FrameLayout" text="" bounds="[0,0][1080,1794]" clickable="false">
    <node class="android.widget.Button" resource-id="com.android.permissioncontroller:id/permission_allow_foreground_only_button" text="السماح" bounds="[100,200][500,300]" clickable="true" />
    <node class="android.widget.Button" resource-id="com.android.permissioncontroller:id/permission_deny_button" text="لا تسمح" bounds="[100,320][500,420]" clickable="true" />
  </node>
</hierarchy>
XML
: > "$taps"; cp "$tmp/ids.xml" "$tmp/d7.xml"
FAKE_XML="$tmp/d7.xml" FAKE_TAPS="$taps" FAKE_AFTER="$after" python3 "$tap_py" 'Allow' --wait 2 > "$tmp/out7" 2>&1
rc=$?
if [ "$rc" != 0 ]; then say "SELF-TEST FAIL case7: exit $rc - the allow id was not used when the label did not match"; cat "$tmp/out7"; fail=1
elif [ "$(cat "$taps")" != "tap 300 250" ]; then say "SELF-TEST FAIL case7: tapped $(cat "$taps"), wanted the allow button at 300 250"; fail=1
else say "PASS self-test: an allow button is pressed by its resource-id when the label is in another language"; fi

rm -rf "$tmp"
[ "$fail" = 0 ] && echo "SELF-TEST PASS: 7 cases - the label goes through its button, a miss exits 1 and names the glass, an ignored press exits 4, an unreadable screen is refused, an uppercase label matches a sentence-case pattern, a refusal is never pressed, and an allow button is found by its id when the label is not the caller's language"
exit "$fail"
"""

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--self-test':
        import os
        import tempfile
        script = os.path.join(tempfile.mkdtemp(), 'selftest.sh')
        with open(script, 'w') as f:
            f.write(SELF_TEST)
        sys.exit(subprocess.run(['bash', script, os.path.abspath(__file__)]).returncode)
    sys.exit(main(sys.argv))
