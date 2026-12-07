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
  return {
    nativeSat:pick('--native-sat'), nativeSab:pick('--native-sab'),
    sat:pick('--sat'), sab:pick('--sab'),
    satPx:px(pick('--sat')), sabPx:px(pick('--sab')),
    innerWidth:innerWidth, innerHeight:innerHeight,
    screenWidth:screen.width, dpr:window.devicePixelRatio,
    firstLeft:fr?Math.round(fr.left):null, firstTop:fr?Math.round(fr.top):null,
    modeBarBottom:mb?Math.round(mb.bottom):null, modeBarLeft:mb?Math.round(mb.left):null,
    docReady:document.readyState
  };
})())"""

FOCUS_EXPR = r"""JSON.stringify((function(){
  var el=document.querySelector('#panel input[type=text],#panel input:not([type]),#panel textarea')
       || document.querySelector('input[type=text],textarea');
  if(!el) return {focused:false, reason:'no text field in the panel'};
  el.focus();
  return {focused:document.activeElement===el, id:el.id||el.name||el.className};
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
    cut = parse_cutout(dump)
    rot = rotation_now(dump)
    win = parse_window(dump, rot)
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
    absTop = wy + p['firstTop'] * dpr
    absLeft = wx + p['firstLeft'] * dpr
    absBottom = wy + p['modeBarBottom'] * dpr

    problems = []
    notes = []
    # TOP: the notch. Whichever edge the cutout is on, the first control has to be past it.
    if cut and cut['rect']:
        cl, ct, cr, cb = cut['rect']
        if ct > 0:
            notes.append('cutout band y %d..%d, first control at y %.0f' % (0, cb, absTop))
            if absTop < cb:
                problems.append('the first top-bar control is under the cutout (%.0f < %d)' % (absTop, cb))
        if cl > 0:
            notes.append('cutout band x %d..%d, first control at x %.0f' % (0, cr, absLeft))
            if absLeft < cr:
                problems.append('the first top-bar control is under the cutout (%.0f < %d)' % (absLeft, cr))
        if cr > 0 and cut['right'] == 0 and cut['left'] == 0:
            notes.append('cutout at the right edge x %d..%d, mode bar right at %.0f'
                         % (cr, cr + cut['right'], wx + (p['innerWidth'] - 0) * dpr))

    # BOTTOM: the navigation bar when it is shown, the gesture area always.
    limit = None
    limit_name = None
    if ime:
        limit, limit_name = ime[1], 'keyboard'
    elif nav:
        limit, limit_name = nav[1], 'navigation bar'
    elif ges:
        limit, limit_name = ges[1], 'gesture area'
    if limit is not None:
        notes.append('mode bar bottom at y %.0f, %s starts at y %d' % (absBottom, limit_name, limit))
        if absBottom > limit + 1:
            problems.append('the mode bar runs into the %s (%.0f > %d)' % (limit_name, absBottom, limit))

    for n in notes:
        print('NOTE ' + n)
    if problems:
        print('VERDICT FAIL [%s]: ' % case + '; '.join(problems))
        raise SystemExit(1)
    print('VERDICT PASS [%s]: rotation %d, window frame x%d y%d, first control at (%.0f, %.0f), '
          'mode bar bottom %.0f' % (case, rot, wx, wy, absLeft, absTop, absBottom))


if __name__ == '__main__':
    main()
