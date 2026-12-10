#!/usr/bin/env python3
"""Which lane READMEs still restate a gate rule of their own.

The rules that are true of every gate live in gate-common/gate-rules.md. Each lane keeps what is
specific to its own device and product, and points at the shared list for the rest. This check reads
the shared file, then reads every lane README and says which ones still carry a rule of their own -
so a copy that drifts is visible instead of silent, which is what five copies cost on 2026-12-10.

It reports and does not fail: a lane may keep a rule deliberately while it is being merged into the
shared file, and the point is that someone can see which lanes those are.
"""
import os
import re
import sys

SHARED = 'gate-common/gate-rules.md'
LANE_READMES = [
    'almahdy-android-src/gate/README.md',
    'tools/release/gate/README.md',
    'orion-android-src/gate/README.md',
    'nur-android-gate/README.md',
    'stash-android-gate/README.md',
]

# A lane README is restating a rule when it carries its own numbered rule section, or one of the
# phrases the shared rules are written in. Deliberately blunt: this is a report, not a verdict.
NUMBERED = re.compile(r'^##\s*\d+\.\s', re.M)
PHRASES = [
    'NOT MEASURED',
    'could-not-measure',
    'exit 3',
    'Plant the fault',
    'plant the fault',
    'one direction',
]


def main():
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    shared = os.path.join(root, SHARED)
    if not os.path.exists(shared):
        print('FAIL: %s does not exist, so there is no shared list to point at' % SHARED)
        return 1
    rules = len(re.findall(r'^## \d+\.', open(shared, encoding='utf-8').read(), re.M))
    print('shared list: %s carries %d rule(s)' % (SHARED, rules))
    carrying, pointing = [], []
    for rel in LANE_READMES:
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            print('  %-44s no README' % rel)
            continue
        text = open(path, encoding='utf-8').read()
        points = 'gate-common/gate-rules.md' in text
        restates = bool(NUMBERED.search(text)) or any(p in text for p in PHRASES)
        if restates:
            carrying.append(rel)
            print('  %-44s carries a rule of its own%s' % (rel, ' (and points at the shared list)' if points else ''))
        else:
            pointing.append(rel)
            print('  %-44s points at the shared list%s' % (rel, '' if points else ' (but does not say so)'))
    print('')
    print('%d lane README(s) still restate a rule: %s' % (len(carrying), ', '.join(carrying) or 'none'))
    print('%d lane README(s) carry only their own lane: %s' % (len(pointing), ', '.join(pointing) or 'none'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
