#!/usr/bin/env python3
"""Contract 7: the app is the focused window before anything is measured against it.

The decision used to be a `case` over the mCurrentFocus line inside perms.sh, so the only way to exercise it
was a device. It is text, and text can be planted.

What the cases are for:
  - run 50348429909: the app painted and then lost the foreground, and the gate went on to measure a launcher.
  - run 50333677740: the screen said "Select a Home app" and the run read it as a product defect, spending an
    hour on "the page never ran its own JS". A chooser in front is a gate fault, and the refusal has to say so
    in those words so it lands in the right lane.
  - a window line naming a DIFFERENT package that happens to contain this one as a substring is not this app:
    com.aethon.omniverse.full is a different installation from com.aethon.omniverse, and the old `case "$FOCUS"
    in *"$PKG"*` accepted it. The package is read as a token, not searched for as a substring.

Usage: focus-verdict.py <focus-line> <package>
Exit: 0 the app is in front, 1 it is not (the reason names what is), 3 the line was not readable.
"""
import re
import sys

CHOOSERS = ('android.intent.action.CHOOSER', 'ResolverActivity', 'com.android.internal.app.ChooserActivity')
LAUNCHERS = ('nexuslauncher', 'launcher', 'home')


def main(argv):
    if len(argv) != 3:
        print('usage: focus-verdict.py <focus-line> <package>')
        return 2
    line, pkg = argv[1].strip(), argv[2]
    if not line:
        print('the window manager printed no focus line, so nothing about the foreground was measured')
        return 3
    for c in CHOOSERS:
        if c in line:
            print('a chooser is in front, which is a gate fault and not an app fault: %s' % line)
            return 1
    # The component is the token before the '/', e.g. Window{.. u0 com.aethon.omniverse/.MainActivity}
    token = None
    if '/' in line:
        head = line.split('/')[0]
        token = re.split(r'[\s{}]+', head)[-1] if re.split(r'[\s{}]+', head) else None
    if token is None:
        m = re.search(r'\b([a-z][a-z0-9_]*(\.[a-z0-9_]+){2,})\b', line)
        token = m.group(1) if m else None
    if not token:
        print('the focus line names no package this can read, so nothing about the foreground was measured: %s' % line)
        return 3
    if token == pkg:
        print('the app is the focused window: %s' % line)
        return 0
    if any(l in token for l in LAUNCHERS):
        print('the launcher is in front, not the app (%s): %s' % (token, line))
        return 1
    print('the app is not the focused window after the start, so what follows is not the app (%s): %s' % (token, line))
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
