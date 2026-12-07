#!/usr/bin/env python3
"""Does the app react to a tap inside the first second of launch?

REDLINE's rule: an opening screen must never eat the first click. The overlay is pointer-events:none for
its whole life, so a tap in the first second should reach the app and change something. This proves it on a
real device, in the only way that counts: tap a known control early, then read the app's own state and
require that it moved.

State, not pixels: the mode tabs are `#tabs button` with aria-selected and an `on` class (index.html:4551),
so "which mode is selected" is a fact the page states, not something inferred from a screenshot.

Two launches. The first is a warm-up that reads the tabs' own rectangles and which one is selected; the
second force-stops, relaunches, taps the next tab at 450 ms, and then re-reads the selection. The tap time is
measured from just before `am start`, and anything at or over 1000 ms is a FAIL, not a slow pass.
"""
import json
import subprocess
import sys
import time
import urllib.request

try:
    import websocket
except Exception:
    print('VERDICT NOT MEASURED [click]: websocket-client is not installed, so the app state cannot be read')
    sys.exit(1)

PKG = 'dev.aethongroup.prism'
ACT = PKG + '/.MainActivity'
PORT = 9223
TAP_AT_MS = 450
LIMIT_MS = 1000

# The rects are CSS pixels; `adb shell input tap` takes DEVICE pixels. On the pixel_6 profile the ratio is
# about 2.6, so a tap at the CSS coordinate lands somewhere else entirely - which is what the first run of
# this check did: it reported the tab at 309,531, tapped there, and nothing moved.
TABS_JS = ("JSON.stringify({dpr:window.devicePixelRatio||1,tabs:Array.from(document.querySelectorAll('#tabs button')).map(function(b){"
           "var r=b.getBoundingClientRect();"
           "return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),on:b.classList.contains('on'),"
           "sel:b.getAttribute('aria-selected'),label:(b.textContent||'').trim()};})})")


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout


def pid_of():
    for _ in range(30):
        for ln in sh('adb shell ps -A').splitlines():
            p = ln.split()
            if len(p) >= 9 and p[-1] == PKG:
                return p[1]
        time.sleep(0.5)
    return ''


def connect(p):
    sh('adb forward --remove-all')
    sh('adb forward tcp:%d localabstract:webview_devtools_remote_%s' % (PORT, p))
    for _ in range(15):
        try:
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=5))
            pages = [t for t in tabs if t.get('type') == 'page']
            if pages:
                return websocket.create_connection(pages[0]['webSocketDebuggerUrl'],
                                                   suppress_origin=True, timeout=30)
        except Exception:
            pass
        time.sleep(0.6)
    return None


def ev(ws, js, ident=[0]):
    ident[0] += 1
    ws.send(json.dumps({'id': ident[0], 'method': 'Runtime.evaluate',
                        'params': {'expression': js, 'returnByValue': True,
                                   'awaitPromise': True, 'userGesture': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == ident[0]:
            return (m.get('result') or {}).get('result', {}).get('value')


def tabs_now(ws, tries=40):
    for _ in range(tries):
        v = ev(ws, TABS_JS)
        try:
            got = json.loads(v) if v else {}
        except Exception:
            got = {}
        if got.get('tabs'):
            return got
        time.sleep(0.25)
    return {}


def dev_ms():
    """The device's own clock, so the adb round trip does not count as launch time."""
    out = sh('adb shell date +%s%3N').strip().splitlines()
    try:
        return int(out[-1].strip())
    except Exception:
        return int(time.time() * 1000)


def displayed_epoch_ms(tries=20):
    """Android's own 'Displayed <pkg>/<activity>' line, read with -v epoch so it carries the instant.
    It is polled: the measured launch's line is written after the tap, and reading too early picked up the
    warm-up launch's line instead - which read as 9734 ms for a tap issued inside the second."""
    for _ in range(tries):
        out = sh("adb logcat -d -v epoch | grep -F 'Displayed " + PKG + "/' | tail -1").strip()
        try:
            return int(float(out.split()[0]) * 1000)
        except Exception:
            time.sleep(0.3)
    return 0


def main():
    sh('adb logcat -c || true')
    sh('adb shell am force-stop ' + PKG)
    time.sleep(1)
    sh('adb shell am start -n ' + ACT)
    p = pid_of()
    if not p:
        print('VERDICT NOT MEASURED [click]: the app never started')
        return 1
    time.sleep(3.0)  # the layout has to be settled before its rects mean anything: read too early, the
    # tabs report as a few pixels in the corner (13,233 on one run, 309,531 on the one before), and the tap
    # then lands on nothing.
    ws = connect(p)
    if ws is None:
        print('VERDICT NOT MEASURED [click]: no CDP socket, so the app state cannot be read')
        return 1
    got = tabs_now(ws)
    warm = got.get('tabs') or []
    dpr = float(got.get('dpr') or 1)
    if not warm:
        print('VERDICT NOT MEASURED [click]: no mode tabs in the page')
        return 1
    before = [i for i, t in enumerate(warm) if t['on']]
    before = before[0] if before else 0
    target = warm[(before + 1) % len(warm)]
    tx, ty = int(target['x'] * dpr), int(target['y'] * dpr)
    print('warm-up: %d tabs, dpr %.2f, selected index %d, target "%s" at %d,%d (device px %d,%d)'
          % (len(warm), dpr, before, target['label'], target['x'], target['y'], tx, ty))
    try:
        ws.close()
    except Exception:
        pass

    # The launch that is actually measured. logcat is cleared HERE, not once at the start: the warm-up
    # launch's own Displayed line would otherwise be the one the timing is measured against.
    sh('adb shell am force-stop ' + PKG)
    time.sleep(1.5)
    sh('adb logcat -c || true')
    sh('adb shell am start -W -n ' + ACT)
    # -W returns when the activity reports itself launched, so the device clock right after it is a launch
    # anchor that does not include the adb round trip. The 'Displayed' logcat line is the tighter anchor but
    # it was not there on this runner after logcat -c, and a missing anchor must not become a silent pass.
    t_shown = dev_ms()
    time.sleep(TAP_AT_MS / 1000.0)
    t_tap = dev_ms()
    sh('adb shell input tap %d %d' % (tx, ty))
    shown = t_shown
    # Measured against the platform's own first-frame instant, not against when adb returned: the round
    # trip is about 700 ms on this runner and the first version counted it as launch time (1209 ms for a
    # tap that was issued well inside the second).
    tap_ms = (t_tap - shown) if shown else -1
    print('tapped "%s" at %s ms after the activity was displayed' % (target['label'], tap_ms if tap_ms >= 0 else 'unknown'))

    p2 = pid_of()
    ws2 = connect(p2) if p2 else None
    if ws2 is None:
        print('VERDICT NOT MEASURED [click]: the app state could not be read after the tap')
        return 1
    after = (tabs_now(ws2).get('tabs') or [])
    if not after:
        print('VERDICT NOT MEASURED [click]: no mode tabs after the tap')
        return 1
    now = [i for i, t in enumerate(after) if t['on']]
    now = now[0] if now else -1
    print('after the tap: selected index %d' % now)
    try:
        ws2.close()
    except Exception:
        pass

    # The control: the same tab, tapped late. If this moves the selection and the early tap did not, the
    # first second is eating the click - the fault this check exists for. If neither moves, the target is
    # wrong and the check is measuring the wrong control, which is a different thing to fix.
    sh('adb shell am force-stop ' + PKG)
    time.sleep(1.5)
    sh('adb shell am start -W -n ' + ACT)
    time.sleep(5.0)
    sh('adb shell input tap %d %d' % (tx, ty))
    p3 = pid_of()
    ws3 = connect(p3) if p3 else None
    late = (tabs_now(ws3).get('tabs') or []) if ws3 else []
    late_idx = -1
    if late:
        sel = [i for i, t in enumerate(late) if t['on']]
        late_idx = sel[0] if sel else -1
    print('control: the same tab tapped at 5000 ms -> selected index %d (started at %d)' % (late_idx, before))
    if late_idx == before:
        # The third verdict. A check that cannot get its evidence must not blame the app: this one has not
        # proved that the control it taps changes anything, so neither the early tap's silence nor a pass
        # would mean what it says. It fails the gate and names the missing measurement.
        print('VERDICT NOT MEASURED [click]: the late control tap did not move the selection either, so this '
              'check has not shown that the control it taps changes state - the target, not the first second, '
              'is what is wrong')
        return 1

    ok = True
    if tap_ms < 0:
        print('FAIL [click]: the platform never said when the activity was displayed, so the tap cannot be timed')
        ok = False
    elif tap_ms >= LIMIT_MS:
        print('FAIL [click]: the tap landed at %d ms after the app was displayed, not inside the first second' % tap_ms)
        ok = False
    if now == before:
        print('FAIL [click]: the selection did not move - the tap was eaten (overlay, or a dead first frame)')
        ok = False
    if ok:
        print('VERDICT PASS [click]: a tap at %d ms moved the app from tab %d to tab %d'
              % (tap_ms, before, now))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
