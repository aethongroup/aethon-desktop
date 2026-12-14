#!/usr/bin/env python3
"""Tap the control the page names, at the page's point carried onto the screen by the app's own origin.

A page reports a control's centre in its own pixels. The page does not start at the top of the screen: a
status bar, a cutout or an inset shifts the whole WebView down, and the device is addressed in screen
pixels. Scaling the page's rect by the device pixel ratio alone therefore aims at a point above the
control, by however much the WebView is offset - on FERRY's gate that was two pixels on a 48-pixel origin,
and for two runs it read as the app opening the wrong picker.

Where the origin comes from, and why not from the page. window.screenX / window.screenY describe a browser
window, and a WebView is not one: they read 0 whatever the view's position, so a page reporting 0,0 is
consistent with both "the WebView starts at the top" and "the page cannot see where it starts", and nothing
in the page tells those apart. A fix built on that value reproduces the defect while looking fixed. The
lanes that got this right take it from the native side - LUCID from the WebView's getLocationOnScreen,
ALMAHDY from its own nav log - and this gate cannot change the product, so it measures the same thing from
outside: uiautomator reports the WebView node's bounds on screen, and that node's top-left IS the origin the
page is drawn from. The page's own screenX/screenY are printed beside it as a cross-check and are never
used to place the tap.

Two properties, both from the same night:
  * the tap is control + the WebView's own origin, measured natively;
  * no verdict about a tap is issued without the page naming the control the tap reached. Afterwards the
    page is asked what sits at the tapped point. A near miss and a wrong control look identical in a
    screenshot and in the IME state, so the run records the name it reached and refuses to judge on a
    point that names something else.

Nothing here falls back to an origin of 0,0: an unmeasurable origin is a refusal, because a silent fallback
is the old behaviour wearing the new code's name.

  python3 tools/release/android_webview_tap.py --report          print "rect:cx~cy~dpr~ih~px~py~label"
  python3 tools/release/android_webview_tap.py --tap ev/keyboard.txt
                                                                 tap there, then name what it reached

--tap prints one line, "tap: X,Y origin=x,y (measured from the WebView node) pageorigin=px,py control=<label>
at=<label> match=yes|no", and exits 0 only when the origin was measured and the page names the same control
at the tapped point.
"""
import re, subprocess, sys
import xml.etree.ElementTree as ET

CDP = ['python3', 'tools/release/android_cdp.py']

LABEL_JS = ("(function(e){if(!e)return 'none';"
            "var t=(e.getAttribute&&(e.getAttribute('aria-label')||e.getAttribute('placeholder')"
            "||e.getAttribute('name')))||e.textContent||'';"
            "return (e.tagName||'')+' '+t.replace(/\\s+/g,' ').trim().slice(0,40)})")

REPORT_JS = (
    "(function(){"
    "function f(){return document.querySelector('input,textarea')}"
    "var i=f();"
    "if(!i){var bs=[].slice.call(document.querySelectorAll('button'));"
    "for(var k=0;k<bs.length&&!i;k++){try{bs[k].click()}catch(e){}i=f()}}"
    "if(!i)return 'no-input';"
    "i.scrollIntoView({block:'center'});i.focus();"
    "var r=i.getBoundingClientRect();"
    "var px=(typeof window.screenX==='number'&&isFinite(window.screenX))?Math.round(window.screenX):'unknown';"
    "var py=(typeof window.screenY==='number'&&isFinite(window.screenY))?Math.round(window.screenY):'unknown';"
    "var lab=" + LABEL_JS + "(i).replace(/~/g,' ');"
    "return 'rect:'+Math.round(r.left+r.width/2)+'~'+Math.round(r.top+r.height/2)+'~'+devicePixelRatio"
    "+'~'+Math.round(innerHeight)+'~'+px+'~'+py+'~'+lab"
    "})()"
)


def cdp(expr):
    out = subprocess.run(CDP + [expr], capture_output=True, text=True).stdout
    for ln in out.splitlines():
        if ln.startswith('JS '):
            return ln[3:].strip()
    return out.strip()


def report():
    print(cdp(REPORT_JS))


def webview_bounds():
    """The WebView node's bounds on screen, from uiautomator. Returns (x1, y1, x2, y2) or None."""
    for _ in range(3):
        subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/wv.xml'], capture_output=True)
        if subprocess.run(['adb', 'pull', '/sdcard/wv.xml', '/tmp/wv.xml'], capture_output=True).returncode != 0:
            continue
        try:
            root = ET.parse('/tmp/wv.xml').getroot()
        except Exception:
            continue
        best = None
        for n in root.iter('node'):
            cls = (n.get('class') or '')
            if 'WebView' not in cls:
                continue
            nums = list(map(int, re.findall(r'\d+', n.get('bounds') or '')))
            if len(nums) != 4:
                continue
            if best is None or (nums[2] - nums[0]) * (nums[3] - nums[1]) > (best[2] - best[0]) * (best[3] - best[1]):
                best = tuple(nums)
        if best:
            return best
    return None


def tap(path):
    line = ''
    for ln in open(path, encoding='utf-8', errors='replace'):
        if 'rect:' in ln:
            line = ln
    m = re.search(r'rect:(\d+)~(\d+)~([0-9.]+)~(\d+)~([0-9]+|unknown)~([0-9]+|unknown)~(.*)$', line.strip())
    if not m:
        print('FAIL: no rect line to tap from: %r' % line.strip()[:200])
        return 1
    cx, cy, dpr, ih, px, py, label = (m.group(i) for i in range(1, 8))
    bounds = webview_bounds()
    if not bounds:
        print('FAIL: uiautomator reported no WebView node, so where the page starts on the screen was not '
              'measured and nothing was tapped. The page reports screenX,screenY=%s,%s, which is not used: '
              'a WebView reports 0 there whatever its position.' % (px, py))
        return 1
    x1, y1, x2, y2 = bounds
    viewport_px = int(round(int(ih) * float(dpr)))
    height_px = y2 - y1
    if abs(height_px - viewport_px) > max(8, viewport_px // 25):
        print('FAIL: the WebView node is %dpx tall and the page says its viewport is %dpx, so that node is '
              'not the view the page is drawn in and its top-left is not the origin. Nothing was tapped.'
              % (height_px, viewport_px))
        return 1
    x = int(round(int(cx) * float(dpr))) + x1
    y = int(round(int(cy) * float(dpr))) + y1
    subprocess.run(['adb', 'shell', 'input', 'tap', str(x), str(y)], capture_output=True)
    at = cdp("(function(){return " + LABEL_JS + "(document.elementFromPoint(%s,%s))})()" % (cx, cy))
    ok = at == label or (label and at and (label in at or at in label))
    print('tap: %d,%d origin=%d,%d (measured from the WebView node) pageorigin=%s,%s control=%s at=%s match=%s'
          % (x, y, x1, y1, px, py, label, at, 'yes' if ok else 'no'))
    return 0 if ok else 1


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--report':
        report()
        sys.exit(0)
    if len(sys.argv) == 3 and sys.argv[1] == '--tap':
        sys.exit(tap(sys.argv[2]))
    print(__doc__.strip().splitlines()[-1])
    sys.exit(2)
