#!/usr/bin/env python3
"""The dock at one phone size: is it there, is every pin visible, does its row fit?

Reads one bridges.py fit reading - the same JSON ev/fit-native.json holds - and answers for a single
size. The portrait rows at 360x800 and 390x844 need that answer per size, and the reading is the only
place the dock's identity, its pins and its overflow live.

Three endings, and they are not the same news:
  0  the dock is there, every pin is visible, and its row fits the width
  1  the dock is there and something about it is wrong - a hidden pin, a row that overflows
  3  the reading holds no dock to judge, so nothing was measured. Never a pass: a size whose dock
     could not be read must not look like a size whose dock was fine.

Usage:
  portrait-dock.py <size> <reading.json>
  portrait-dock.py --self-test
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json
import sys

PASS, FAIL, NOT_MEASURED = 0, 1, 3


def judge(size, d):
    """Return (exit code, lines). Judged only on what the reading actually holds."""
    if not isinstance(d, dict):
        return NOT_MEASURED, ['NOT MEASURED: the reading at %s is not a probe object, so the dock '
                              'was not measured' % size]
    row = d.get('dockRow') or {}
    pins = d.get('dockPins') or []
    over = d.get('dockOverflow') or {}
    lines = []
    if not row.get('id') and not pins:
        return NOT_MEASURED, ['NOT MEASURED: the probe found no dock at %s (gridFound=%s), so the '
                              'dock was not measured at this size' % (size, d.get('gridFound'))]
    sw, cw = over.get('sw'), over.get('cw')
    lines.append('dock at %s: row id=%r, %d pin(s), overflow scrollWidth=%s clientWidth=%s'
                 % (size, row.get('id'), len(pins), sw, cw))
    rc = PASS
    if not pins:
        lines.append('NOT MEASURED: the dock row is on the page at %s but the probe listed no pins, '
                     'so nothing about the pins was measured' % size)
        rc = NOT_MEASURED
    else:
        hidden = [p.get('t') for p in pins if not p.get('visible')]
        if hidden:
            lines.append('FAIL: the dock at %s hides %d of %d pin(s): %s'
                         % (size, len(hidden), len(pins), ', '.join(str(h) for h in hidden)))
            rc = FAIL
        else:
            lines.append('PASS: every dock pin is visible at %s (%s)'
                         % (size, ', '.join(str(p.get('t')) for p in pins)))
    if isinstance(sw, int) and isinstance(cw, int) and cw > 0:
        if sw > cw + 1:
            lines.append('FAIL: the dock row overflows at %s: it wants %d px in %d px' % (size, sw, cw))
            rc = FAIL
        else:
            lines.append('PASS: the dock row fits at %s (%d px of content in %d px)' % (size, sw, cw))
    else:
        lines.append('NOT MEASURED: the reading at %s carries no dock overflow numbers (scrollWidth=%s '
                     'clientWidth=%s), so whether the row fits was not measured' % (size, sw, cw))
        if rc == PASS:
            rc = NOT_MEASURED
    return rc, lines


def _pin(name, visible=True):
    return {'t': name, 'visible': visible}


CASES = [
    # (name, reading, expected exit)
    ('a five-pin dock that fits',
     {'gridFound': True, 'dockRow': {'id': 'dock'}, 'dockPins': [_pin(n) for n in 'نور قصص أذكار ملفات'.split()],
      'dockOverflow': {'sw': 340, 'cw': 360}}, PASS),
    ('a dock with one pin hidden',
     {'gridFound': True, 'dockRow': {'id': 'dock'}, 'dockPins': [_pin('نور'), _pin('ملفات', False)],
      'dockOverflow': {'sw': 200, 'cw': 360}}, FAIL),
    ('a dock row that overflows its width',
     {'gridFound': True, 'dockRow': {'id': 'dock'}, 'dockPins': [_pin('نور')],
      'dockOverflow': {'sw': 900, 'cw': 360}}, FAIL),
    ('a page with no dock at all',
     {'gridFound': False}, NOT_MEASURED),
    ('a dock row whose pins were not read',
     {'gridFound': True, 'dockRow': {'id': 'dock'}, 'dockPins': [], 'dockOverflow': {'sw': 0, 'cw': 360}},
     NOT_MEASURED),
    ('a dock with no overflow numbers',
     {'gridFound': True, 'dockRow': {'id': 'dock'}, 'dockPins': [_pin('نور')]}, NOT_MEASURED),
    ('a reading that is not an object', ['not', 'an', 'object'], NOT_MEASURED),
]


def self_test():
    wrong = 0
    for name, reading, want in CASES:
        got, lines = judge('360x800', reading)
        ok = got == want
        wrong += 0 if ok else 1
        print('  %-42s -> exit %d (want %d) %s' % (name, got, want, 'ok' if ok else 'WRONG'))
        if not ok:
            for line in lines:
                print('      %s' % line)
    print('--- %d planted case(s), %d wrong' % (len(CASES), wrong))
    return 0 if wrong == 0 else 1


def main(argv):
    if argv[:1] == ['--self-test']:
        return self_test()
    if len(argv) != 2:
        print(__doc__.strip().splitlines()[0])
        print('usage: portrait-dock.py <size> <reading.json> | portrait-dock.py --self-test')
        return NOT_MEASURED
    size, path = argv
    try:
        with open(path, 'r', encoding='utf-8') as f:
            d = json.load(f)
    except Exception as exc:
        print('NOT MEASURED: the reading at %s could not be read as JSON (%s), so the dock was not '
              'measured' % (path, exc))
        return NOT_MEASURED
    rc, lines = judge(size, d)
    for line in lines:
        print(line)
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
