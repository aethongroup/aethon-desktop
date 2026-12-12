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


def find(root, pat):
    """The clickable node to press: the match itself, or the nearest clickable ancestor above it."""
    parent = {c: p for p in root.iter() for c in p}
    for node in root.iter('node'):
        if not pat.search(label(node)):
            continue
        target, guard = node, 0
        while target is not None and target.get('clickable') != 'true' and guard < 6:
            target, guard = parent.get(target), guard + 1
        if target is None or target.get('clickable') != 'true':
            continue
        m = BOUNDS.match(target.get('bounds') or '')
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        return node, target, (x1 + x2) // 2, (y1 + y2) // 2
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
    pat = re.compile(argv[1])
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
    node, target, x, y = find(root, pat)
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

rm -rf "$tmp"
[ "$fail" = 0 ] && echo "SELF-TEST PASS: 4 cases - the label goes through its button, a miss exits 1 and names the glass, an ignored press exits 4, an unreadable screen is not a success"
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
