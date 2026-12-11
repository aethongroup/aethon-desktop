#!/usr/bin/env python3
"""The verdict a gate ends on: a red blocks, a could-not-run blocks, and a waiver is a reviewed commit.

The ruling of 11 December, after Nur Android 1.0.6 was published with two known-red rows:

  * a measured red blocks the publish, full stop;
  * a could-not-run is a verdict about the machine, not about the product, so it blocks too - otherwise
    a row one runner physically cannot measure stops every release forever, and what happens next is
    that someone deletes the row or adds a bypass;
  * the one way through for a could-not-run is a waiver line in this repository: the row id, the reason
    it cannot be measured here, and the date. A waiver is a reviewed commit, not a click at four in the
    morning, and whatever prints the release body prints every waived row with its reason, so nothing
    ships silently.

A waiver can never cover a red. "Could not measure it" and "measured it and it is broken" are different
facts, and only the first one is a fact about the runner.

Usage, from a gate script:

    python3 tools/ci/gate_verdict.py --row "adhan-file:FAIL:the APK does not carry adhan.json" \
                                     --row "audio:COULD-NOT-RUN:the guest does not report ro.audio.silent"

Exit 0 when every row passed (or was waived), 1 when a row is red, 3 when a row could not be measured
and is not waived. The three states are printed as three states; nothing is folded into a single word.

  python3 tools/ci/gate_verdict.py --self-test   # prove the three states still behave
  python3 tools/ci/gate_verdict.py --waived      # print the waived rows, for a release body
"""
import json
import os
import re
import sys
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WAIVERS = os.path.join(ROOT, 'tools', 'ci', 'gate-waivers.json')
PASS = ('PASS',)
RED = ('FAIL',)
UNMEASURED = ('COULD-NOT-RUN', 'NOT MEASURED', 'NOT-RUN')


def load_waivers(path=WAIVERS):
    """Read the waiver file. A malformed entry is refused, not ignored: a waiver nobody can read is a
    waiver nobody reviewed."""
    if not os.path.exists(path):
        return {}, []
    try:
        doc = json.load(open(path, encoding='utf-8'))
    except Exception as e:
        return {}, [f'the waiver file could not be read ({e}), so no waiver is in force']
    bad = []
    out = {}
    for i, w in enumerate(doc.get('waivers', [])):
        row = (w.get('row') or '').strip()
        reason = (w.get('reason') or '').strip()
        date = (w.get('date') or '').strip()
        if not row:
            bad.append(f'waiver #{i + 1} names no row')
            continue
        if len(reason) < 20:
            bad.append(f'waiver for {row} has no usable reason ({reason!r}): say why this row cannot be measured here')
            continue
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', date):
            bad.append(f'waiver for {row} carries no date ({date!r})')
            continue
        out[row] = {'reason': reason, 'date': date}
    return out, bad


def verdict(rows, waivers, bad_waivers):
    """rows: list of (id, state, text). Returns (exit_code, lines)."""
    lines = []
    code = 0
    for row, state, text in rows:
        st = state.strip().upper()
        if st in PASS:
            lines.append(f'PASS: {row}: {text}')
        elif st in RED:
            lines.append(f'FAIL: {row}: {text}')
            code = 1
        elif st in UNMEASURED:
            w = waivers.get(row)
            if w:
                lines.append(f'WAIVED: {row}: not measured here, waived {w["date"]}: {w["reason"]}')
            else:
                lines.append(f'COULD-NOT-RUN: {row}: {text}')
                lines.append(f'  this blocks the publish. If this row cannot be measured on this runner, '
                             f'add a line to tools/ci/gate-waivers.json naming {row}, the reason it cannot '
                             f'be measured here, and today\'s date - a reviewed commit, not a bypass.')
                code = 3 if code == 0 else code
        else:
            lines.append(f'FAIL: {row}: the row state {state!r} is not one of PASS, FAIL, COULD-NOT-RUN')
            code = 1
    for b in bad_waivers:
        lines.append(f'FAIL: {b}')
        code = 1
    return code, lines


SELFTEST = [
    ('a red blocks', [('a', 'FAIL', 'the back row')], {}, [], 1),
    ('a could-not-run blocks', [('a', 'COULD-NOT-RUN', 'no ro.audio.silent')], {}, [], 3),
    ('a could-not-run with a waiver goes through and says so',
     [('a', 'COULD-NOT-RUN', 'no ro.audio.silent')],
     {'a': {'reason': 'the guest image does not report ro.audio.silent', 'date': '2026-12-11'}}, [], 0),
    ('a waiver cannot cover a red',
     [('a', 'FAIL', 'the back row')],
     {'a': {'reason': 'the guest image does not report ro.audio.silent', 'date': '2026-12-11'}}, [], 1),
    ('all pass', [('a', 'PASS', 'fine'), ('b', 'PASS', 'fine')], {}, [], 0),
    ('an unknown state is not a pass', [('a', 'SKIPPED', 'nothing')], {}, [], 1),
    ('a broken waiver file is a finding', [('a', 'PASS', 'fine')], {}, ['waiver #1 names no row'], 1),
]


def self_test():
    bad = 0
    for label, rows, waivers, badw, want in SELFTEST:
        got, lines = verdict(rows, waivers, badw)
        ok = 'ok  ' if got == want else 'FAIL'
        if got != want:
            bad += 1
        print(f'  {ok} {label}: expected {want}, got {got}')
        if got != want:
            for ln in lines:
                print(f'        {ln}')
    # The waiver reader's own teeth, on a file it is given.
    import tempfile
    cases = [
        ('a waiver with no reason is refused',
         '{"waivers":[{"row":"a","reason":"","date":"2026-12-11"}]}', False),
        ('a waiver with no date is refused',
         '{"waivers":[{"row":"a","reason":"the guest image cannot report it","date":""}]}', False),
        ('a waiver naming all three is accepted',
         '{"waivers":[{"row":"a","reason":"the guest image cannot report it","date":"2026-12-11"}]}', True),
    ]
    for label, doc, want in cases:
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
            f.write(doc)
            path = f.name
        waivers, badw = load_waivers(path)
        got = bool(waivers) and not badw
        os.unlink(path)
        ok = 'ok  ' if got == want else 'FAIL'
        if got != want:
            bad += 1
        print(f'  {ok} {label}: expected {want}, got {got}')
    print(f'self-test: {len(SELFTEST) + len(cases)} planted case(s), {bad} wrong')
    return 1 if bad else 0


if __name__ == '__main__':
    args = sys.argv[1:]
    if '--self-test' in args:
        sys.exit(self_test())
    waivers, badw = load_waivers()
    if '--waived' in args:
        for row, w in sorted(waivers.items()):
            print(f'{row} (waived {w["date"]}): {w["reason"]}')
        sys.exit(0)
    rows = []
    i = 0
    while i < len(args):
        if args[i] == '--row':
            raw = args[i + 1]
            parts = raw.split(':', 2)
            if len(parts) != 3:
                print(f'FAIL: --row {raw!r} is not row:STATE:text')
                sys.exit(1)
            rows.append((parts[0], parts[1], parts[2]))
            i += 2
            continue
        print(f'FAIL: {args[i]} is not an option this takes')
        sys.exit(1)
    if not rows:
        print('FAIL: no --row was given, so this gate measured nothing')
        sys.exit(1)
    code, lines = verdict(rows, waivers, badw)
    for ln in lines:
        print(ln)
    sys.exit(code)
