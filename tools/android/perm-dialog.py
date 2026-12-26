#!/usr/bin/env python3
"""Read the permission dialog out of a uiautomator dump, and press a button on it by id.

    python3 tools/android/perm-dialog.py --dump ev/perm-1.xml
      -> title=Allow الحياة to record audio? pkg=com.android.permissioncontroller
         (or nothing at all, and exit 1, when there is no dialog in the dump)

    python3 tools/android/perm-dialog.py --dump ev/perm-1.xml --tap permission_allow_foreground_only_button
      -> tapped permission_allow_foreground_only_button at 540,1520
         exit 3 when the dialog has no node with that id - COULD-NOT-RUN, never a verdict about the app

    python3 tools/android/perm-dialog.py --dump ev/perm-1.xml --ids
      -> the ids the dialog carries, one per line, so a refusal can name what it found instead

WHY THIS EXISTS. The drive pressed permission dialogs by their English and Arabic words until 2026-12-26,
when run 51975398978 pressed "while using the app" seven times in ninety seconds and every dump after each
press was still the dialog. Seven presses is not seven dialogs: it is a loop that cannot tell "the press
landed" from "the dialog is still there", because it never read what it was looking at. A dialog is gone
when its title is gone, and its buttons are nodes with ids, not sentences that a translation can move.
"""
import re
import subprocess
import sys

# The nodes that make a permission dialog a permission dialog. The title is the one that must be present:
# a dump with these buttons and no title is not something this file will claim to have answered.
TITLE_ID = 'permission_message'
PACKAGE = 'com.android.permissioncontroller'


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


def main():
    path = arg('dump')
    if not path:
        print('usage: perm-dialog.py --dump FILE [--tap ID | --ids]', file=sys.stderr)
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

    tap_id = arg('tap')
    if not tap_id:
        print('title=%s pkg=%s' % (title['text'], pkg))
        return 0

    want = tap_id if '/' in tap_id else PACKAGE + ':id/' + tap_id
    node = next((n for n in ns if n['id'] == want), None)
    if node is None:
        print('COULD-NOT-RUN: the dialog titled %r carries no node %s' % (title['text'], want))
        return 3
    xy = centre(node['bounds'])
    if not xy:
        print('COULD-NOT-RUN: %s has no readable bounds (%r)' % (want, node['bounds']))
        return 3
    r = subprocess.run(['adb', 'shell', 'input', 'tap', str(xy[0]), str(xy[1])],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print('FAIL: the tap at %d,%d was refused (%s)' % (xy[0], xy[1], r.stderr.strip()))
        return 1
    print('tapped %s at %d,%d' % (want, xy[0], xy[1]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
