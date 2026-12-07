#!/usr/bin/env python3
"""Judge the fit probe: can every launcher tile be seen and reached on this phone?

Reads bridges.py fit's JSON on stdin. His rule, 2026-12-08: every launcher tile and its
label is fully visible or provably reachable, the orion-pc card and the Notes card do not
cover the last row, and the version chip does not sit on top of the dock.

The failure this exists for: at 412x700 the four tiles in the last row (Camera, Archive,
Store, Screenshot) sat under the Notes card, and a gate that only measured width passed
them. Coverage by the cards fails. Coverage by the page's own dock or toolbar is printed
but not failed: those layers belong to the same screen furniture and a tile under one of
them is a different question from a tile hidden behind a card.

An empty answer is a failure. The absence of the probe's own input is not a clean screen.
"""
import json
import re
import sys

raw = sys.stdin.read().strip()
if not raw:
    print('FAIL: the page did not answer the fit probe, so nothing was measured')
    sys.exit(1)
try:
    d = json.loads(raw)
except Exception:
    print('FAIL: the fit probe did not return a reading: %s' % raw[:200])
    sys.exit(1)

CARD = re.compile(r'(^|[^a-z])(mxw|mxnote|mxcard)([^a-z]|$)', re.I)

controls = d.get('controls', 0)
covered = d.get('covered') or []
off = d.get('off') or []
reach = d.get('reach') or []

card_covered = [c for c in covered if CARD.search(c)]
other_covered = [c for c in covered if not CARD.search(c)]

bad = []
if controls < 4:
    bad.append('only %d controls were found in the desktop, so the probe did not measure it'
               % controls)
if card_covered:
    bad.append('%d launcher controls sit under a card: %s'
               % (len(card_covered), '; '.join(card_covered)))
if off:
    bad.append('%d controls run off the screen: %s' % (len(off), '; '.join(off)))
if reach:
    bad.append('%d controls cannot be brought on screen: %s' % (len(reach), '; '.join(reach)))
if d.get('chip') != 'clear':
    bad.append('the version chip %s' % d.get('chip'))

if other_covered:
    print('note: %d control(s) sit under the page\'s own dock or toolbar: %s'
          % (len(other_covered), '; '.join(other_covered)))

if bad:
    print('FAIL: at %sx%s %s' % (d.get('vw'), d.get('vh'), ' | '.join(bad)))
    sys.exit(1)

print('PASS: %d controls are on screen and clear of the cards at %sx%s (page %s px tall, '
      '%s scrolled into view), and the version chip is clear of them'
      % (controls, d.get('vw'), d.get('vh'), d.get('sh'), d.get('moved')))
