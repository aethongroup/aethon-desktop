#!/usr/bin/env python3
"""The four modes, screencapped on the phone in the language the phone is set to.

Why this exists: the language gate reads the page's own lang, dir and painted labels and uploads a text
file, by design - it judges state, not pixels. That leaves one question nothing answered: does the Android
app, drawing the page inside its WebView, put the same rail on the glass as the web page does. A frame
answers it and a text file cannot, and frames taken in a browser are not frames from the app.

The modes are switched by tapping the rail, which is what a person does, rather than by calling the page's
own function over the devtools socket. The first run of this workflow drove the page over CDP and lost the
socket after the first mode, so it captured one frame and reported success; a tap cannot lose a socket, and
the devtools connection is now used only for the numbers and is allowed to fail without losing a frame.

Environment: PKG (package id, from the APK's manifest), EXPECT_LANG (base tag of the device locale),
FRAMES_DIR (where the PNGs go, default frames).
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arabic_check as A

OUT = os.environ.get('FRAMES_DIR', 'frames')
LANG = (os.environ.get('EXPECT_LANG', '') or 'ar').strip().lower()
MODES = ('edit', 'photo', 'broadcast', 'studio')

# The rail, read from the page: a label clipped in the DOM and a label clipped on the glass are the same
# defect, and this says which one it is. Every rect is CSS px; the tap below converts with the ratio the
# device reports, not with a guess.
RAIL_JS = ("(function(){var b=document.getElementById('modeBar');if(!b)return JSON.stringify({err:'no bar'});"
           "var br=b.getBoundingClientRect();"
           "var btns=[].slice.call(b.querySelectorAll('button')).map(function(e){"
           "var l=e.querySelector('.ml'),r=e.getBoundingClientRect(),lr=l.getBoundingClientRect(),"
           "cs=getComputedStyle(l),lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2;"
           "return {mode:e.dataset.mode,label:l.textContent,w:Math.round(lr.width),"
           "cx:r.left+r.width/2,cy:r.top+r.height/2,"
           "clip:l.scrollWidth-l.clientWidth,lines:Math.round(lr.height/lh),"
           "inside:(r.left>=br.left-0.5&&r.right<=br.right+0.5),on:e.classList.contains('on')};});"
           "return JSON.stringify({lang:document.documentElement.lang,dir:document.documentElement.dir,"
           "win:innerWidth,winH:innerHeight,barSW:b.scrollWidth,barCW:b.clientWidth,btns:btns});})()")


def physical_size():
    """(width, height) of the glass in device px, read from the device."""
    out = A.sh('adb shell wm size')
    m = re.search(r'(\d+)x(\d+)', out)
    return (int(m.group(1)), int(m.group(2))) if m else (1080, 2400)


def screencap(path):
    with open(path, 'wb') as f:
        subprocess.run('adb exec-out screencap -p', shell=True, stdout=f, check=True)
    return os.path.getsize(path)


FRONT_LINE = ['']      # the raw line the last focused_package() parsed, for the failure message


def focused_package():
    """The package whose window is in front, or '' when the device will not say.

    A frame is only a frame of the app if the app is what is on the glass. Run 2 of this workflow shipped
    four PNGs of the Android launcher and reported "4/4 captured, 0 labels clipped" because the webview
    died after the settle and nothing checked what the screenshots were of.
    """
    for cmd in ('adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus',
                'adb shell dumpsys activity activities 2>/dev/null | grep -m1 mResumedActivity'):
        out = A.sh(cmd) or ''
        if out.strip():
            FRONT_LINE[0] = out.strip()[:200]
            print('  front: %s' % out.strip()[:160])
            m = re.search(r'([A-Za-z][A-Za-z0-9_.]+)/[A-Za-z0-9_.$]+', out)
            if m:
                return m.group(1)
    # An empty answer is not the same as the launcher being in front, and it must not read as one: it
    # means the device would not say, which is a different thing to report.
    return ''


def frame_sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def read_rail(ws):
    try:
        v = A.ev(ws, RAIL_JS)
        return json.loads(v) if v else {}
    except Exception as e:
        print('  rail read failed: %s' % e)
        return {}


def main():
    os.makedirs(OUT, exist_ok=True)
    dev_w, dev_h = physical_size()
    print('device screen: %s, density: %s' % (A.sh('adb shell wm size').strip(), A.sh('adb shell wm density').strip()))
    st, ws = A.launch(clear_saved=True)
    if not ws:
        print('FAIL: the app never came up with a page to drive')
        return 1
    print('settled: lang=%s dir=%s saved=%r, %d visible lines'
          % (st.get('lang'), st.get('dir'), st.get('saved'), len(A.lines_of(st))))
    rail = read_rail(ws)
    if not rail.get('btns'):
        print('FAIL: the rail could not be read, so there is nothing to tap')
        return 1
    css_w = float(rail.get('win') or dev_w)
    scale = dev_w / css_w
    print('rail: lang=%s dir=%s, window %s css px, glass %d px, scale %.3f'
          % (rail.get('lang'), rail.get('dir'), css_w, dev_w, scale))
    by_mode = {b['mode']: b for b in rail['btns']}
    rows = []
    for mode in MODES:
        b = by_mode.get(mode)
        if not b:
            print('%s: FAIL no rail button for this mode' % mode)
            return 1
        x, y = int(round(b['cx'] * scale)), int(round(b['cy'] * scale))
        A.sh('adb shell input tap %d %d' % (x, y))
        time.sleep(2.5)
        want = (os.environ.get('PKG') or '').strip()
        front = focused_package()
        if want and front != want:
            print('%s: FAIL the app is not what is on the glass (%s, expected %r); a frame of another '
                  'window is not a frame of this app. The device named: %s'
                  % (mode, 'the device named no foreground window' if not front else 'front=%r' % front,
                     want, FRONT_LINE[0] or 'nothing'))
            return 1
        path = os.path.join(OUT, '%s-%s.png' % (LANG or 'xx', mode))
        size = screencap(path)
        print('%s: tapped (%d,%d) -> %s (%d bytes)' % (mode, x, y, path, size))
        rows.append({'mode': mode, 'tap': [x, y], 'frame': path, 'bytes': size})
    # Numbers, after the frames are safe. A dead socket costs the rail read, never a frame.
    rail2 = read_rail(ws)
    # Whether the numbers below describe the page as it was when the frames were taken. A read that
    # predates the captures is stale, and printing it beside fresh frames as if it were the same evidence
    # is how run 2 reported 412 css px and five whole labels next to four pictures of the launcher.
    rail_fresh = bool(rail2.get('btns'))
    if rail_fresh:
        rail = rail2
    for b in rail.get('btns') or []:
        print('  rail %-9s %-12r w=%d clip=%d lines=%d inside=%s%s'
              % (b.get('mode'), b.get('label'), b.get('w') or 0, b.get('clip') or 0, b.get('lines') or 0,
                 b.get('inside'), ' ON' if b.get('on') else ''))
    if not rail_fresh:
        print('  NOTE: the rail numbers above come from a read taken BEFORE the captures, because the '
              'devtools socket did not answer afterwards. They are stale: they describe an earlier state '
              'of the page, not the frames on disk.')
    hashes = [(r['mode'], frame_sha256(r['frame'])) for r in rows if os.path.exists(r['frame'])]
    by_hash = {}
    for m, h in hashes:
        by_hash.setdefault(h, []).append(m)
    same = [v for v in by_hash.values() if len(v) > 1]
    with open(os.path.join(OUT, 'rail-%s.json' % (LANG or 'xx')), 'w') as f:
        json.dump({'lang': LANG, 'device': A.sh('adb shell wm size').strip(), 'rail': rail,
                   'rail_read': 'after-capture' if rail_fresh else 'before-capture (stale)',
                   'modes': rows, 'sha256': dict(hashes)}, f, indent=1)
    bad = [b for b in (rail.get('btns') or []) if b.get('clip') or (b.get('lines') or 1) > 1 or not b.get('inside')]
    missing = [r for r in rows if not (os.path.exists(r['frame']) and r['bytes'] > 1000)]
    print('FRAMES: %d/%d mode(s) captured in %s, %d label(s) clipped, wrapped or outside the rail%s'
          % (len(rows) - len(missing), len(MODES), LANG, len(bad),
             '' if rail_fresh else ' (rail numbers STALE, read before the captures)'))
    if same:
        print('FAIL: %d frame(s) are byte-identical to another (%s); four modes are four different '
              'screens, so identical files mean the taps did not switch anything'
              % (sum(len(v) for v in same), '; '.join(' = '.join(v) for v in same)))
        return 1
    if not rail_fresh:
        print('FAIL: the rail numbers are stale, so this run did not measure the frames it captured')
        return 1
    return 0 if (not missing and len(rows) == len(MODES)) else 1


if __name__ == '__main__':
    sys.exit(main())
