#!/usr/bin/env python3
"""Read PRISM on a running Android device and test the rule, not the mechanism.

The rule: nothing the app draws may sit under the status bar, the display cutout, the navigation bar or
the gesture bar, in any orientation, with the keyboard open or closed.

The test is geometry in device pixels, taken from two sources that must agree:
  - the platform: `dumpsys window displays` gives the display cutout rect and each window's frame, so we
    know exactly where the forbidden bands are and where the app window actually is;
  - the page: over the devtools socket, the page reports where its first top-bar control and its bottom
    mode bar really are, in CSS pixels.
The page's numbers are multiplied by the device pixel ratio and offset by the window frame, which puts
them in the same space as the cutout. An earlier version asserted "the page must receive a top inset",
which failed a run that was safe: a window laid out inside the cutout reports a zero inset because it
does not overlap the cutout. Geometry cannot be fooled that way.

Usage: insets.py <case> <pid>
  case: portrait | landscape | keyboard
Prints JSON, then a verdict line, and exits non-zero when the rule is broken.
"""
import json
import re
import subprocess
import sys
import time
import urllib.request

PKG = 'dev.aethongroup.prism'

EXPR = r"""JSON.stringify((function(){
  var cs=getComputedStyle(document.documentElement);
  var pick=function(n){return (cs.getPropertyValue(n)||'').trim();};
  var px=function(v){var m=String(v).match(/-?[\d.]+/);return m?parseFloat(m[0]):null;};
  var topbar=document.getElementById('topbar');
  var modeBar=document.getElementById('modeBar');
  var first=topbar?topbar.querySelector('button,select,input,a'):null;
  var fr=first?first.getBoundingClientRect():null;
  var mb=modeBar?modeBar.getBoundingClientRect():null;
  var tb=topbar?topbar.getBoundingClientRect():null;
  var r=function(b){return b?[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]:null;};
  var padB=modeBar?parseFloat(getComputedStyle(modeBar).paddingBottom)||0:0;
  var padT=topbar?parseFloat(getComputedStyle(topbar).paddingTop)||0:0;
  return {
    nativeSat:pick('--native-sat'), nativeSab:pick('--native-sab'),
    sat:pick('--sat'), sab:pick('--sab'),
    satPx:px(pick('--sat')), sabPx:px(pick('--sab')),
    innerWidth:innerWidth, innerHeight:innerHeight,
    screenWidth:screen.width, dpr:window.devicePixelRatio,
    firstRect:r(fr), topbarRect:r(tb), modeBarRect:r(mb),
    modeBarPadBottom:padB, topbarPadTop:padT,
    docReady:document.readyState
  };
})())"""

FOCUS_EXPR = r"""JSON.stringify((function(){
  var el=document.querySelector('#panel input:not([type=range]):not([type=checkbox]),#panel textarea')
       || document.querySelector('input[type=text],textarea');
  if(!el) return {focused:false, reason:'no text field in the panel'};
  el.focus();
  var b=el.getBoundingClientRect();
  return {focused:document.activeElement===el, id:el.id||el.name||el.className,
          cx:Math.round(b.left+b.width/2), cy:Math.round(b.top+b.height/2), dpr:window.devicePixelRatio};
})())"""


def adb(*args, **kw):
    return subprocess.run(['adb'] + list(args), capture_output=True, text=True, **kw)


def window_dump():
    return adb('shell', 'dumpsys', 'window', 'displays').stdout


def parse_cutout(dump):
    """The display cutout in device pixels, or None."""
    m = re.search(r'mDisplayCutout=DisplayCutout\{insets=Rect\((\d+), (\d+) - (\d+), (\d+)\)', dump)
    if not m:
        return None
    l, t, r, b = (int(x) for x in m.groups())
    rect = None
    mr = re.search(r'mDisplayCutout=.*?boundingRect=\{Bounds=\[(.*?)\]', dump)
    if mr:
        boxes = re.findall(r'Rect\((\d+), (\d+) - (\d+), (\d+)\)', mr.group(1))
        boxes = [tuple(int(v) for v in bx) for bx in boxes if bx[2] != bx[0] and bx[3] != bx[1]]
        if boxes:
            rect = boxes[0]
    return {'left': l, 'top': t, 'right': r, 'bottom': b, 'rect': rect}


def parse_window(dump, rotation):
    """The app window frame for the current rotation, from mDecorInsetsInfo."""
    m = re.search(r'ROTATION_%d=\{nonDecorInsets=\[(\d+),(\d+)\]\[(\d+),(\d+)\], '
                  r'configInsets=\[(\d+),(\d+)\]\[(\d+),(\d+)\], '
                  r'nonDecorFrame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]' % rotation, dump)
    if not m:
        return None
    g = [int(x) for x in m.groups()]
    return {'insets': g[0:4], 'frame': g[8:12]}


def app_frame(text):
    """The app window's real frame, from dumpsys window windows. mDecorInsetsInfo describes a window
    that fits the system bars; this app hides them, so its own frame is the truth about where its
    content can be drawn."""
    i = text.find('dev.aethongroup.prism/dev.aethongroup.prism.MainActivity')
    if i < 0:
        return None
    seg = text[i:i + 8000]
    m = re.search(r'mFrame=Rect\((-?\d+), (-?\d+) - (-?\d+), (-?\d+)\)', seg)
    if not m:
        return None
    return [int(x) for x in m.groups()]


def parse_band(dump, kind):
    """A system band (navigationBars, mandatorySystemGestures, ime) that is currently visible."""
    best = None
    for m in re.finditer(r'InsetsSource id=\S+ type=%s frame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]'
                         r' visible=(\w+)' % kind, dump):
        g = [int(x) for x in m.groups()[0:4]]
        visible = m.group(5) == 'true'
        if not visible:
            continue
        if best is None or g[3] > best[3]:
            best = g
    return best


def page(pid, expr):
    subprocess.run(['adb', 'forward', '--remove', 'tcp:9222'], capture_output=True)
    subprocess.run(['adb', 'forward', 'tcp:9222',
                    'localabstract:webview_devtools_remote_' + pid],
                   check=True, capture_output=True)
    tabs = None
    for _ in range(20):
        try:
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
            break
        except Exception:
            time.sleep(1.5)
    if not tabs:
        raise SystemExit('devtools socket never answered for pid ' + pid)
    pages = [t for t in tabs if t.get('type') == 'page']
    if not pages:
        raise SystemExit('no page target: ' + json.dumps(tabs)[:300])
    try:
        import websocket  # websocket-client
    except ImportError:
        raise SystemExit('PROBE-UNAVAILABLE: websocket-client is not installed on the runner')
    ws = websocket.create_connection(pages[0]['webSocketDebuggerUrl'],
                                    suppress_origin=True, timeout=30)
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                        'params': {'expression': expr, 'awaitPromise': True,
                                   'returnByValue': True, 'userGesture': True}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == 1:
            res = msg.get('result', {})
            if 'exceptionDetails' in res:
                raise SystemExit('page threw: ' + json.dumps(res['exceptionDetails'])[:300])
            return json.loads(res['result']['value'])


def rotation_now(dump):
    m = re.search(r'mRotation=ROTATION_(\d+)', dump)
    if m:
        return int(m.group(1))
    # Fall back to the cutout shape: a left or right inset means a landscape rotation.
    c = parse_cutout(dump)
    if c and (c['left'] or c['right']):
        return 90
    return 0


def main():
    case = sys.argv[1] if len(sys.argv) > 1 else 'portrait'
    pid = sys.argv[2] if len(sys.argv) > 2 else ''
    if not pid:
        for _ in range(30):
            out = adb('shell', 'pidof', PKG).stdout.split()
            if out:
                pid = out[0]
                break
            time.sleep(2)
    if not pid:
        raise SystemExit('NO-PROCESS: ' + PKG + ' was not running')

    if case == 'keyboard':
        focus = page(pid, FOCUS_EXPR)
        time.sleep(2.5)
    else:
        focus = None

    dump = window_dump()
    windows = adb('shell', 'dumpsys', 'window', 'windows').stdout
    cut = parse_cutout(dump)
    rot = rotation_now(dump)
    win = parse_window(dump, rot)
    real = app_frame(windows)
    if real:
        win = {'insets': win['insets'] if win else None, 'frame': real}
    if case == 'keyboard' and focus and focus.get('focused') and win:
        # Focusing from script does not raise the keyboard on the emulator; a real tap does. The page's
        # coordinates are CSS pixels from its own origin, so they are offset by where the window starts.
        dd = focus.get('dpr') or 1.0
        adb('shell', 'input', 'tap',
            str(int(win['frame'][0] + focus['cx'] * dd)), str(int(win['frame'][1] + focus['cy'] * dd)))
        time.sleep(3)
        dump = window_dump()
        windows = adb('shell', 'dumpsys', 'window', 'windows').stdout
        cut = parse_cutout(dump)
        rot = rotation_now(dump)
        win = parse_window(dump, rot) or win
        real = app_frame(windows)
        if real:
            win = {'insets': win['insets'], 'frame': real}
        nav = parse_band(dump, 'navigationBars')
        ges = parse_band(dump, 'mandatorySystemGestures')
        ime = parse_band(dump, 'ime')
    nav = parse_band(dump, 'navigationBars')
    ges = parse_band(dump, 'mandatorySystemGestures')
    ime = parse_band(dump, 'ime')
    p = page(pid, EXPR)

    d = {'case': case, 'rotation': rot, 'pid': pid, 'cutout': cut, 'window': win,
         'navigationBars': nav, 'gestureArea': ges, 'ime': ime, 'page': p, 'focus': focus}
    if focus is not None:
        d['focus'] = focus
    print(json.dumps(d, indent=1))

    if not win or not p:
        print('VERDICT FAIL: could not read the window frame or the page')
        raise SystemExit(1)
    dpr = p['dpr'] or 1.0
    wx, wy = win['frame'][0], win['frame'][1]

    def to_device(rect):
        """A page rect (CSS px) in device pixels, offset by where the app window actually starts."""
        if not rect:
            return None
        return (wx + rect[0] * dpr, wy + rect[1] * dpr, wx + rect[2] * dpr, wy + rect[3] * dpr)

    def overlap(a, b):
        if not a or not b:
            return False
        return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]

    topbar = to_device(p['topbarRect'])
    first = to_device(p['firstRect'])
    modebar = to_device(p['modeBarRect'])
    # The mode bar's own background is meant to reach the edge of the screen; its padding is what keeps
    # the labels off the gesture pill. So the thing that must clear the band is the bar's content.
    if modebar:
        modebar = (modebar[0], modebar[1], modebar[2],
                   modebar[3] - p['modeBarPadBottom'] * dpr)
    problems = []
    notes = []

    # TOP: the display cutout. The band is a rectangle in device pixels, so the test is intersection.
    if cut and cut['rect']:
        notch = cut['rect']
        notes.append('notch %s, top bar %s, first control %s'
                     % (notch, tuple(round(v) for v in topbar) if topbar else None,
                        tuple(round(v) for v in first) if first else None))
        if overlap(notch, topbar) or overlap(notch, first):
            problems.append('content sits inside the cutout %s' % (notch,))
    else:
        notes.append('no display cutout on this device')

    # BOTTOM: the keyboard when it is up, else the navigation bar, else the gesture area.
    band, band_name = None, None
    if ime:
        band, band_name = (ime[0], ime[1], ime[2], ime[3]), 'keyboard'
    elif nav:
        band, band_name = (nav[0], nav[1], nav[2], nav[3]), 'navigation bar'
    elif ges:
        band, band_name = (ges[0], ges[1], ges[2], ges[3]), 'gesture area'
    if band and modebar:
        notes.append('mode bar bottom %.0f, %s starts at y %d' % (modebar[3], band_name, band[1]))
        # Two device pixels of tolerance: the page's viewport height is a CSS pixel value rounded from
        # the window, so a content edge that sits exactly on the band boundary measures up to 1 device
        # pixel inside it. 2 device px is 0.76 CSS px, below anything a person can see; anything larger
        # is real.
        if modebar[3] > band[1] + 2:
            problems.append('the mode bar runs into the %s (%.0f > %d)'
                            % (band_name, modebar[3], band[1]))

    # MEASURED LAUNCH: the opening screen times itself. window.__prismOpen carries the page's own
    # clock - t0 at the first painted frame, t1 when the overlay left the document - so the duration
    # is measured in the page rather than inferred from screencaps taken while the emulator is under
    # the load of the burst itself. Reported, not enforced: a screencap burst starves the render loop
    # and a loaded emulator is not a phone, so the number is printed and flagged when it is over the
    # 1.15 s deadline, and the verdict stays about geometry.
    try:
        op = page(pid, 'JSON.stringify(window.__prismOpen||null)')
    except SystemExit as e:
        op = None
        notes.append('the page would not answer for __prismOpen: %s' % (e,))
    measured = False
    if op:
        notes.append('launch: %.0f ms from the first painted frame to the overlay leaving the document'
                     ' (%.0f -> %.0f), %d frames, ended by %s, hidden for %.0f ms'
                     % (op.get('dur') or 0, op.get('t0') or 0, op.get('t1') or 0,
                        op.get('frames') or 0, op.get('reason') or '?', op.get('hidden') or 0))
        measured = True
        if (op.get('dur') or 0) > 1150:
            notes.append('launch: OVER the 1.15 s deadline by %.0f ms' % ((op.get('dur') or 0) - 1150))
    else:
        notes.append('launch: the page did not report __prismOpen')

    # A third verdict, not a third opinion: PASS, FAIL, or NOT MEASURED. A gate that cannot obtain the
    # evidence it exists to collect must never walk through - that is how a visual check that timed a
    # layer which never presents a frame came back green on nothing (run 47734776093). NOT MEASURED
    # fails the ship exactly as FAIL does, and says which measurement is missing.
    if not measured:
        print('VERDICT NOT MEASURED [launch]: the opening screen did not report window.__prismOpen, so'
              ' there is no measured launch duration')
        raise SystemExit(1)

    for n in notes:
        print('NOTE ' + n)
    if problems:
        print('VERDICT FAIL [%s]: ' % case + '; '.join(problems))
        raise SystemExit(1)
    print('VERDICT PASS [%s]: rotation %d, window origin (%d, %d), top bar %s, mode bar bottom %.0f, '
          '%s starts at %s' % (case, rot, wx, wy,
                               tuple(round(v) for v in topbar) if topbar else None,
                               modebar[3] if modebar else -1, band_name,
                               band[1] if band else 'n/a'))


if __name__ == '__main__':
    main()
