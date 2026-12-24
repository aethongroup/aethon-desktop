#!/usr/bin/env python3
"""Contract 6: the tree decides whether the page painted, and the tree has to be the app's.

The decision used to be a compound shell condition inside perms.sh, which meant it could only ever be
exercised by running the whole gate on a device. Every clause in it was bought with a recorded failure:

  - run 48013268947: an empty tree and a 12 KB black frame four seconds after the probe, while the same app
    drew its dashboard a minute later. So a handful of nodes is not a page.
  - run #9: five nodes at two seconds was accepted, and the next step found no Settings tile because the
    dashboard had not been drawn yet. So the count has to be substantial AND stable across two dumps.
  - run 48014507127: the dashboard is dark and samples 2.3% lit while fully drawn; a 5% brightness floor
    failed the page and measured nothing. So brightness is a note, never a verdict.
  - run 50348429909: "31 nodes, 32.1% lit" over a dump whose package was com.google.android.apps.nexuslauncher
    - the launcher's grid counted as the app's page. So the package attribute decides whose tree it is.
  - and a lock screen is neither, whatever its node count says.

Usage:
  paint-verdict.py <ui-dump.xml> <previous-node-count> <package>
Exit: 0 painted, 1 not painted (the reason is printed), 3 the dump could not be read.
"""
import os
import sys
import xml.etree.ElementTree as ET

MIN_NODES = 15      # a substantial tree, not the shell mid-boot
STABLE = 2          # how far the count may move between two dumps
LOCK = ('swipe up to unlock', 'slide up to unlock')


def nodes(root):
    return sum(1 for _ in root.iter('node'))


def main(argv):
    if len(argv) != 4:
        print('usage: paint-verdict.py <ui-dump.xml> <previous-node-count> <package>')
        return 2
    path, prev_raw, pkg = argv[1], argv[2], argv[3]
    if not os.path.exists(path):
        print('the dump is not there, so nothing about the page was measured: %s' % path)
        return 3
    try:
        root = ET.parse(path).getroot()
    except Exception as exc:
        print('the dump could not be read (%s), so nothing about the page was measured' % exc)
        return 3
    try:
        prev = int(prev_raw)
    except ValueError:
        prev = -1
    n = nodes(root)
    text = ET.tostring(root, encoding='unicode').lower()
    if n < MIN_NODES:
        print('the tree is not a page yet: %d nodes (a page has at least %d)' % (n, MIN_NODES))
        return 1
    if prev < MIN_NODES:
        print('the tree has no earlier count to be stable against (%d then, %d now)' % (prev, n))
        return 1
    if abs(n - prev) > STABLE:
        print('the tree is still moving: %d nodes then, %d now' % (prev, n))
        return 1
    if ('package="%s"' % pkg).lower() not in text:
        print("the tree on the glass is not %s's: no node carries that package" % pkg)
        return 1
    for phrase in LOCK:
        if phrase in text:
            print('the screen is a lock screen (%r), which is neither a page nor a failure)' % phrase)
            return 1
    print('the page is painted: %d nodes in the tree, and they are %s\'s' % (n, pkg))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
