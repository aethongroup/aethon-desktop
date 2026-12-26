#!/usr/bin/env python3
"""Read the permission dialog out of a uiautomator dump, press a button on it three ways, and say
whether the dialog is still up - by the window the device says has focus, not by a dump that costs 11s.

    python3 tools/android/perm-dialog.py --dump ev/perm-1.xml
      -> title=Allow الحياة to record audio? pkg=com.android.permissioncontroller
         (or nothing at all, and exit 1, when there is no dialog in the dump)

    python3 tools/android/perm-dialog.py --present
      -> present=yes focus=com.android.permissioncontroller/...GrantPermissionsActivity
         present=no  focus=com.alhayat.room/com.datum.alhayat.MainActivity
         exit 3 when the focus cannot be read at all (COULD-NOT-RUN, never a verdict)

    python3 tools/android/perm-dialog.py --dump ev/perm-1.xml --tap-mode id|text|bounds
      -> tapped <what> at x,y
         exit 3 when that strategy has nothing to press on this dialog

    python3 tools/android/perm-dialog.py --dump ev/perm-1.xml --ids
      -> the ids the dialog carries, one per line, so a refusal can name what it found instead

WHY THIS EXISTS, AND WHY IT GREW A FOCUS PROBE. The drive pressed permission dialogs by their English
and Arabic words until 2026-12-26, when run 51975398978 pressed "while using the app" seven times in
ninety seconds and every dump after each press was still the dialog. The two-dialog rewrite then read
the title after a press - but a uiautomator dump costs about eleven seconds on this image, so "the title
was still there 3000ms later" was measuring the dump, not the press. Run 51983943541 spent 74 minutes
answering the same microphone dialog 172 times on that reading.

So presence is asked of the window manager, which answers in a few hundred milliseconds, and it is
polled every 150ms after a press: a press that produces no change within 300ms is a miss, not a slow
dismiss. The dump still supplies the title, because the title is what tells one dialog from another.

Three presses, in the order they are tried: the button's resource-id, then its text, then the bounds of
the bottom-right button in the dialog. Recording which of the three actually dismissed it is the fact
that fixes every later run; a dialog that survives all three is a finding about the press, and a dialog
that comes back with a different title is a finding about the app.
"""
import re
import subprocess
import sys

# The nodes that make a permission dialog a permission dialog. The title is the one that must be present:
# a dump with these buttons and no title is not something this file will claim to have answered.
TITLE_ID = 'permission_message'
PACKAGE = 'com.android.permissioncontroller'
FOREGROUND_BUTTON_ID = 'permission_allow_foreground_only_button'
# The words Android's own dialog uses for "allow while the app is in use". They are here as the second
# strategy, not as the detector: a translation that moves these words must not be able to hide a dialog.
ALLOW_TEXTS = (
    'while using the app',
    'only this time',
    'أثناء استخدام التطبيق',
    'هذه المرة فقط',
)


def arg(name, default=None):
    if '--' + name in sys.argv:
        i = sys.argv.index('--' + name)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return default


def nodes(xml):
    out = []
    for m in re.finditer(r'<node\b[^>]*>', xml):
        tag = m.group(0)

        def attr(a):
            am = re.search(r'\b%s="([^"]*)"' % a, tag)
            return am.group(1) if am else ''

        out.append({
            'text': attr('text'),
            'id': attr('resource-id'),
            'package': attr('package'),
            'bounds': attr('bounds'),
        })
    return out


def centre(bounds):
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', bounds or '')
    if not m:
        return None
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    return ((x1 + x2) // 2, (y1 + y2) // 2)


def focused_window():
    """The window the device says has focus, read from the window manager.

    A dump answers the same question and costs eleven seconds; this costs a few hundred milliseconds,
    which is the difference between measuring a press and measuring the dump after it.
    """
    r = subprocess.run(['adb', 'shell', 'dumpsys', 'window'], capture_output=True, text=True)
    if r.returncode != 0:
        return None
    for line in r.stdout.splitlines():
        m = re.search(r'mCurrentFocus=Window\{[^}]*?\s+u0\s+([^\s}]+)', line)
        if m:
            return m.group(1)
    for line in r.stdout.splitlines():
        m = re.search(r'mFocusedApp=.*?\s+u0\s+([^\s}]+)', line)
        if m:
            return m.group(1)
    return None


def present():
    win = focused_window()
    if win is None:
        print('COULD-NOT-RUN: the window manager did not say which window has focus, so whether the dialog '
              'is still up was not measured')
        return 3
    print('present=%s focus=%s' % ('yes' if win.startswith(PACKAGE) else 'no', win))
    return 0


def tap(xy, what):
    r = subprocess.run(['adb', 'shell', 'input', 'tap', str(xy[0]), str(xy[1])],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print('FAIL: the tap at %d,%d was refused (%s)' % (xy[0], xy[1], r.stderr.strip()))
        return 1
    print('tapped %s at %d,%d' % (what, xy[0], xy[1]))
    return 0


def pick(ns, mode):
    """The node a given strategy would press, as (node, label) or (None, reason)."""
    if mode == 'id':
        want = PACKAGE + ':id/' + FOREGROUND_BUTTON_ID
        node = next((n for n in ns if n['id'] == want), None)
        if node is None:
            return None, 'no node %s' % want
        return node, want
    if mode == 'text':
        for n in ns:
            if n['package'] != PACKAGE or not n['text'].strip():
                continue
            if n['text'].strip().lower() in ALLOW_TEXTS:
                return n, 'text %r' % n['text']
        return None, 'no node whose text is one of %s' % (', '.join(repr(t) for t in ALLOW_TEXTS))
    if mode == 'bounds':
        # The bottom row of the dialog holds the buttons; the allow button is its rightmost. This is the
        # strategy that does not depend on the id or the words at all, which is why it is tried last and
        # why what it pressed is printed.
        cands = [n for n in ns if n['package'] == PACKAGE and n['text'].strip() and centre(n['bounds'])]
        if not cands:
            return None, 'no node in %s carries text and bounds' % PACKAGE
        bottom = max(centre(n['bounds'])[1] for n in cands)
        row = [n for n in cands if centre(n['bounds'])[1] >= bottom - 40]
        node = max(row, key=lambda n: centre(n['bounds'])[0])
        return node, 'bounds of the bottom-right button, text %r' % node['text']
    return None, 'unknown tap mode %r' % mode


def main():
    if '--present' in sys.argv:
        return present()

    path = arg('dump')
    if not path:
        print('usage: perm-dialog.py --dump FILE [--tap ID | --tap-mode id|text|bounds | --ids] | --present',
              file=sys.stderr)
        return 2
    try:
        xml = open(path, encoding='utf-8', errors='replace').read()
    except OSError as e:
        print('COULD-NOT-RUN: %s could not be read (%s), so no dialog was measured' % (path, e.strerror))
        return 3
    ns = nodes(xml)
    title = next((n for n in ns if n['id'].endswith('/' + TITLE_ID)), None)
    pkg = next((n['package'] for n in ns if n['package']), '')

    if '--ids' in sys.argv:
        for n in ns:
            if n['id'] and n['package'] == PACKAGE:
                print(n['id'])
        return 0

    if not title:
        # NO TITLE, NO DIALOG. A dump of the app is not a dialog with its title missing, and saying
        # "no dialog" is the only claim this file can make about it.
        return 1

    mode = arg('tap-mode')
    tap_id = arg('tap')
    if not mode and not tap_id:
        print('title=%s pkg=%s' % (title['text'], pkg))
        return 0

    if tap_id:  # the older form, kept so a caller that names an id keeps working
        want = tap_id if '/' in tap_id else PACKAGE + ':id/' + tap_id
        node = next((n for n in ns if n['id'] == want), None)
        if node is None:
            print('COULD-NOT-RUN: the dialog titled %r carries no node %s' % (title['text'], want))
            return 3
        xy = centre(node['bounds'])
        if not xy:
            print('COULD-NOT-RUN: %s has no readable bounds (%r)' % (want, node['bounds']))
            return 3
        return tap(xy, want)

    node, label = pick(ns, mode)
    if node is None:
        print('COULD-NOT-RUN: the dialog titled %r: %s' % (title['text'], label))
        return 3
    xy = centre(node['bounds'])
    if not xy:
        print('COULD-NOT-RUN: %s has no readable bounds (%r)' % (label, node['bounds']))
        return 3
    return tap(xy, label)


if __name__ == '__main__':
    sys.exit(main())
