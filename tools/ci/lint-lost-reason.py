#!/usr/bin/env python3
"""A command whose failure is checked but whose reason is thrown away.

    lint-lost-reason.py [--write]

`adb shell dumpsys activity activities 2>/dev/null` fails, the status is honest, and the log says the
row could not read the screen - and nothing says the adb server was not running. That is not a swallow:
the failure is not hidden, the reason is. It turns a five-minute diagnosis into an hour because the
output looks tidy, which is why it survives review.

The class is large, so this does not judge each line: it freezes the count per file and refuses to let
it grow. A file that already has 54 of them may keep 54 and may go down; a new one is a decision
somebody has to make on purpose, with the reason kept or a written exemption.

Exempt when the reason is kept somewhere: `2>"$LOG"`, `2>&1` with the output captured, `2>err.txt`.
Exempt when the status is discarded as well (`|| true`), because that is a different shape and
lint-swallowed-failures owns it.
"""

import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASELINE = os.path.join(ROOT, 'tools', 'ci', 'lost-reason-baseline.json')

DEVNULL = re.compile(r'2>\s*/dev/null')
DISCARDED = re.compile(r'\|\|\s*(true|:)\s*(;|$|\))')
READER = re.compile(r'\b(adb|python3|node|curl|wget)\b')
# stderr kept somewhere a person can read it: a file, a variable, or a merged stream that is captured
KEPT = re.compile(r'2>>?\s*(?!\s*/dev/null)\S|2>&1')


def shell_files():
    out = subprocess.run(['git', 'ls-files', '*.sh', '*.bash'], cwd=ROOT, capture_output=True, text=True)
    return [f for f in dict.fromkeys(out.stdout.split()) if f.endswith(('.sh', '.bash'))]


def counts():
    per = {}
    for rel in shell_files():
        path = os.path.join(ROOT, rel)
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        n = 0
        for line in lines:
            s = line.strip()
            if not s or s.startswith('#') or not DEVNULL.search(line):
                continue
            if DISCARDED.search(line) or KEPT.search(line) or not READER.search(line):
                continue
            n += 1
        if n:
            per[rel] = n
    return per


def main(argv):
    now = counts()
    if '--write' in argv:
        with open(BASELINE, 'w', encoding='utf-8') as fh:
            json.dump({'why': 'Reader commands whose stderr is discarded while their status is still '
                              'checked: the failure is reported, the reason is not. Frozen per file; '
                              'the number may only shrink.',
                       'files': now}, fh, indent=2, sort_keys=True)
            fh.write('\n')
        print('wrote %s: %d file(s), %d line(s)' % (BASELINE, len(now), sum(now.values())))
        return 0
    try:
        with open(BASELINE, encoding='utf-8') as fh:
            frozen = json.load(fh)['files']
    except Exception as e:
        print('FAIL: no usable baseline at %s (%s). Run with --write once, on a tree whose counts you '
              'have read.' % (BASELINE, e))
        return 1
    grew, stale = [], []
    for rel, n in sorted(now.items()):
        was = frozen.get(rel, 0)
        if n > was:
            grew.append((rel, was, n))
    for rel, was in sorted(frozen.items()):
        if now.get(rel, 0) < was:
            stale.append((rel, was, now.get(rel, 0)))
    print('lost-reason: %d file(s) carry %d line(s) where a reader\'s failure is reported without its '
          'reason' % (len(now), sum(now.values())))
    for rel, was, n in grew:
        print('  GREW %s: %d -> %d' % (rel, was, n))
    for rel, was, n in stale:
        print('  SHRANK %s: %d -> %d (lower the baseline with --write)' % (rel, was, n))
    if grew:
        print('FAIL: %d file(s) gained a command whose failure is reported without its reason. Keep the '
              'stderr in a file and print it on failure, or write why it does not matter.' % len(grew))
        return 1
    print('PASS: no file gained one; %d file(s) may still shrink.' % len(stale) if stale else
          'PASS: no file gained one.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
