#!/usr/bin/env python3
"""The four modes, screencapped on the phone in the language the phone is set to.

Why this exists: the language gate reads the page's own lang, dir and painted labels and uploads a text
file, by design - it judges state, not pixels. That leaves one question nothing answered: does the Android
app, drawing the page inside its WebView, put the same rail on the screen as the web page does. A frame
answers it and a text file cannot, and frames taken in a browser are not frames from the app.

It drives the page the same way the gate does (same CDP plumbing, imported rather than copied), switches
each mode with the mode bar's own buttons, and takes the frame with adb, so what lands in the artifact is
what the emulator composited, not what the page believes it painted.

Environment: PKG (package id, from the APK's manifest), EXPECT_LANG (base tag of the device locale),
FRAMES_DIR (where the PNGs go, default frames).
"""
import json
import os
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arabic_check as A

OUT = os.environ.get('FRAMES_DIR', 'frames')
LANG = (os.environ.get('EXPECT_LANG', '') or 'ar').strip().lower()
MODES = ('edit', 'photo', 'broadcast', 'studio')

# The rail, read from the page at the same moment the frame is taken: a label that is clipped in the DOM
# and a label that is clipped on the glass are the same defect, and this says which one it is.
RAIL_JS = ("(function(){var b=document.getElementById('modeBar');if(!b)return JSON.stringify({err:'no bar'});"
           "var br=b.getBoundingClientRect();"
           "var btns=[].slice.call(b.querySelectorAll('button')).map(function(e){"
           "var l=e.querySelector('.ml'),r=e.getBoundingClientRect(),lr=l.getBoundingClientRect(),"
           "cs=getComputedStyle(l),lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2;"
           "return {mode:e.dataset.mode,label:l.textContent,w:Math.round(lr.width),"
           "clip:l.scrollWidth-l.clientWidth,lines:Math.round(lr.height/lh),"
           "inside:(r.left>=br.left-0.5&&r.right<=br.right+0.5),on:e.classList.contains('on')};});"
           "return JSON.stringify({lang:document.documentElement.lang,dir:document.documentElement.dir,"
           "win:innerWidth,barSW:b.scrollWidth,barCW:b.clientWidth,btns:btns});})()")


def screencap(path):
    with open(path, 'wb') as f:
        subprocess.run('adb exec-out screencap -p', shell=True, stdout=f, check=True)
    return os.path.getsize(path)


def main():
    os.makedirs(OUT, exist_ok=True)
    print('device screen: %s' % A.sh('adb shell wm size').strip())
    print('device density: %s' % A.sh('adb shell wm density').strip())
    st, ws = A.launch(clear_saved=True)
    if not ws:
        print('FAIL: the app never came up with a page to drive')
        return 1
    print('settled: lang=%s dir=%s saved=%r, %d visible lines'
          % (st.get('lang'), st.get('dir'), st.get('saved'), len(A.lines_of(st))))
    rows = []
    for mode in MODES:
        clicked = A.ev(ws, "(function(){var b=document.getElementById('mb_%s');"
                           "if(!b)return 'no button';b.click();return 'ok';})()" % mode)
        time.sleep(2.5)
        rail = A.ev(ws, RAIL_JS)
        try:
            rail = json.loads(rail) if rail else {}
        except Exception:
            rail = {}
        path = os.path.join(OUT, '%s-%s.png' % (LANG or 'xx', mode))
        size = screencap(path)
        print('%s: clicked=%s -> %s (%d bytes)' % (mode, clicked, path, size))
        print('  rail: lang=%s dir=%s bar %d/%d  %s'
              % (rail.get('lang'), rail.get('dir'), rail.get('barCW') or 0, rail.get('barSW') or 0,
                 ' | '.join('%s %r w=%d clip=%d lines=%d inside=%s%s'
                            % (b.get('mode'), b.get('label'), b.get('w'), b.get('clip'), b.get('lines'),
                               b.get('inside'), ' ON' if b.get('on') else '')
                            for b in (rail.get('btns') or []))))
        rows.append({'mode': mode, 'frame': path, 'bytes': size, 'rail': rail})
    with open(os.path.join(OUT, 'rail-%s.json' % (LANG or 'xx')), 'w') as f:
        json.dump({'lang': LANG, 'device': A.sh('adb shell wm size').strip(), 'modes': rows}, f, indent=1)
    bad = [b for r in rows for b in ((r['rail'] or {}).get('btns') or [])
           if b.get('clip') or (b.get('lines') or 1) > 1 or not b.get('inside')]
    print('FRAMES: %d mode(s) captured in %s, %d label(s) clipped, wrapped or outside the rail'
          % (len(rows), LANG, len(bad)))
    return 0 if len(rows) == len(MODES) else 1


if __name__ == '__main__':
    sys.exit(main())
