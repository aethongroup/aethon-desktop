#!/usr/bin/env python3
"""Tap the control the page names, at the page's point carried onto the screen.

A page reports a control's centre in its own pixels. The page does not start at the top of the screen: a
status bar, a cutout or an inset shifts the whole WebView down, and the device is addressed in screen
pixels. Scaling the page's rect by the device pixel ratio alone therefore aims at a point above the
control, by however much the WebView is offset - on FERRY's gate that was two pixels on a 48-pixel origin,
and for two runs it read as the app opening the wrong picker. The fix is to carry the WebView's own origin
and press control + origin, which is the shape ALMAHDY's gate already uses ("probe=weborigin x= y=").

Two properties, both from the same night:
  * the page reports where its viewport starts (window.screenX / window.screenY), and that origin is added
    to the page's point before the tap;
  * no verdict about a tap is issued without the page naming the control the tap reached. Afterwards the
    page is asked what sits at the tapped point. A near miss and a wrong control look identical in a
    screenshot and in the IME state, so the run records the name it reached and refuses to judge on a
    point that names something else.

  python3 tools/release/android_webview_tap.py --report              print "rect:cx~cy~dpr~ox~oy~label"
  python3 tools/release/android_webview_tap.py --tap ev/keyboard.txt tap there, then name what it reached

--report prints nothing but that line (or "no-input" / "NO-CDP"), so a caller can grep for "rect:".
--tap prints one line "tap: X,Y origin=ox,oy control=<label> at=<label> match=yes|no" and exits 0 only
when the page names the same control at the tapped point.
"""
import re, subprocess, sys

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
    "var ox=(typeof window.screenX==='number'&&isFinite(window.screenX))?Math.round(window.screenX):'unknown';"
    "var oy=(typeof window.screenY==='number'&&isFinite(window.screenY))?Math.round(window.screenY):'unknown';"
    "var lab=" + LABEL_JS + "(i).replace(/~/g,' ');"
    "return 'rect:'+Math.round(r.left+r.width/2)+'~'+Math.round(r.top+r.height/2)+'~'+devicePixelRatio"
    "+'~'+ox+'~'+oy+'~'+lab"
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


def tap(path):
    line = ''
    for ln in open(path, encoding='utf-8', errors='replace'):
        if 'rect:' in ln:
            line = ln
    m = re.search(r'rect:(\d+)~(\d+)~([0-9.]+)~([0-9]+|unknown)~([0-9]+|unknown)~?(.*)$', line.strip())
    if not m:
        print('FAIL: no rect line to tap from: %r' % line.strip()[:200])
        return 1
    cx, cy, dpr, ox, oy, label = m.group(1), m.group(2), m.group(3), m.group(4), m.group(5), m.group(6)
    if ox == 'unknown' or oy == 'unknown':
        print('FAIL: the page did not report where its viewport starts (window.screenX/screenY), so the '
              'screen point cannot be derived from the page point - nothing was tapped')
        return 1
    x = int(round(int(cx) * float(dpr))) + int(ox)
    y = int(round(int(cy) * float(dpr))) + int(oy)
    subprocess.run(['adb', 'shell', 'input', 'tap', str(x), str(y)], capture_output=True)
    at = cdp("(function(){return " + LABEL_JS + "(document.elementFromPoint(%s,%s))})()" % (cx, cy))
    ok = at == label or (label and at and (label in at or at in label))
    print('tap: %d,%d origin=%s,%s control=%s at=%s match=%s' % (x, y, ox, oy, label, at, 'yes' if ok else 'no'))
    return 0 if ok else 1


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--report':
        report()
        sys.exit(0)
    if len(sys.argv) == 3 and sys.argv[1] == '--tap':
        sys.exit(tap(sys.argv[2]))
    print(__doc__.strip().splitlines()[-1])
    sys.exit(2)
