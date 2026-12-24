#!/usr/bin/env python3
"""Contract 13: the window manager answers the bar question - the app's window owns the whole display and
neither system bar is visible while it is in front.

The decision was a shell block over two dumpsys reads inside fullscreen.sh, so only a device could exercise it.
The shapes it has to refuse are the ones the gate has actually seen: a window shorter than the display (the
strip a person sees), a bar reported isVisible=true while the app is in front, a bar the device answered
"unread" for, and a window manager that printed no frame at all - which is unmeasured, not a pass.

Usage: fullscreen-verdict.py <frame> <display WxH> <status-visible> <nav-visible>
  frame: the app window frame as the dump prints it, e.g. [0,0][1080,1920], or '' when it printed none
  status-visible / nav-visible: true, false, absent, unread, or any other value the device reports
Exit: 0 full; 1 the screen is not full (the reason names what is taking the space); 3 not measured.
"""
import re
import sys


def rect(frame):
    m = re.search(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', frame or '')
    return tuple(int(x) for x in m.groups()) if m else None


def main(argv):
    if len(argv) != 5:
        print('usage: fullscreen-verdict.py <frame> <display WxH> <status-visible> <nav-visible>')
        return 2
    frame, display, status, nav = argv[1], argv[2], argv[3], argv[4]
    if not frame.strip():
        print('the window manager did not report the app\'s frame, so "the app owns the whole display" was not measured')
        return 3
    r = rect(frame)
    if not r:
        print('the app frame could not be read as a rectangle (%r), so nothing about the screen was measured' % frame)
        return 3
    m = re.match(r'^(\d+)x(\d+)$', display.strip())
    if not m:
        print('the display size could not be read (%r), so nothing about the screen was measured' % display)
        return 3
    dw, dh = int(m.group(1)), int(m.group(2))
    _x1, _y1, right, bot = r
    if right != dw or bot != dh:
        print('the app window is %s against a %dx%d display: %dpx of height and %dpx of width are being taken by '
              'something else, which is the strip he sees' % (frame, dw, dh, dh - bot, dw - right))
        return 1
    for name, v in (('StatusBar', status), ('NavigationBar', nav)):
        val = (v or 'absent').strip()
        if val in ('false', 'absent'):
            continue
        if val == 'true':
            print('%s is visible while the app is in front, so the screen is not full' % name)
            return 1
        if val == 'unread':
            print('%s could not be read: adb failed or the device answered with no windows' % name)
            return 3
        print('%s reported isVisible=%s, which this gate cannot read as either state' % (name, val))
        return 3
    print('the app window is %s, the whole %dx%d display, and neither bar is visible' % (frame, dw, dh))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
