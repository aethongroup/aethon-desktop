#!/usr/bin/env python3
"""Contract 4 and 5: the keyguard is judged by the screen, and a locked phone fails the run.

Why this exists. On API 34 the app can be the focused window and isKeyguardShowing=false while every frame is
"Swipe up to unlock": runs 48012173656 and 48013268947 photographed a lock screen with the app already focused,
and every verdict in them was a measurement of a phone rather than of CORTEX. The rule is that the screen
decides - a dump that still says "Swipe up to unlock" is a locked phone whatever the flags say - and that a
phone which will not unlock is a failed run, not a FAIL verdict about the app (contract 5: a gate that
photographs a lock screen and reports FAIL invents app defects).

Three answers, kept apart:
  0  locked - the tree still carries a lock screen's own words
  1  out of the lock screen - the tree carries none of them and at least one node to read
  3  could not be read - an empty or unparseable dump, which is NOT "unlocked"
"""
import re
import sys

# The words a lock screen draws instead of the app. AOSP, and the two spellings the same screen uses on the
# API 34 images this gate boots.
LOCK_MARKERS = re.compile(
    r'swipe up to unlock|slide up to unlock|swipe up to dismiss|enter pin|draw pattern|'
    r'password|to unlock|unlock to see', re.I)
NODE = re.compile(r'<node\b')
# THE SCREEN'S WORDS, NOT THE DUMP'S ATTRIBUTE NAMES. uiautomator writes password="false" on every node it
# emits - it is a field of the node, not a word on the glass - and a verdict that searches the whole file reads
# that as a lock screen. Measured 2026-12-25 (gate run 51813845478): the perms phase reported "locked: the
# screen still says \"password\"" five times on a device whose dump held no lock screen at all, and the
# fullscreen phase of the same run unlocked it on the first attempt because it greps for a phrase instead. So
# only the two attributes that carry words a person can see are read.
WORD = re.compile(r'\b(?:text|content-desc)="([^"]*)"')


def verdict(path):
    try:
        with open(path, encoding='utf-8', errors='replace') as fh:
            text = fh.read()
    except OSError as exc:
        print('COULD-NOT-RUN: the dump %s could not be read (%s), so the lock screen was not looked at' % (path, exc))
        return 3
    nodes = len(NODE.findall(text))
    if nodes == 0:
        print('COULD-NOT-RUN: the dump %s carries no node, so it is not a screen and cannot say the phone is '
              'unlocked' % path)
        return 3
    words = ' '.join(WORD.findall(text))
    m = LOCK_MARKERS.search(words)
    if m:
        print('locked: the screen still says "%s" (%d node(s) read)' % (m.group(0), nodes))
        return 0
    print('out of the lock screen: none of the lock screen\'s own words are in the %d node(s) read' % nodes)
    return 1


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print('COULD-NOT-RUN: usage: keyguard-verdict.py <ui dump.xml>')
        sys.exit(3)
    sys.exit(verdict(sys.argv[1]))
