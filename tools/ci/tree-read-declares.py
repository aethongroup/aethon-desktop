#!/usr/bin/env python3
"""A workflow that reads the screen through a uiautomator dump must say what it saw.

The rule this checks, in one sentence: an assertion about a screen may only follow a tree
read that has told the reader which of three answers it got - the page published nothing,
the tree could not see, or the page has content. tools/android/tree-read.py prints that
sentence and exits 3 on the first two.

Why it is a check and not a convention: nine of this repo's Android apps wrap a WebView, and
fourteen workflows read the screen through `uiautomator dump`. The room's is measured never to
reach idle (runs 52571142435, 52573026751 - "ERROR: could not get idle state", three attempts
each, animation scales zeroed on the second). The other thirteen are UNMEASURED, not proved
fine, and the worse shape is already in the record: run 51389705804, "six nodes, every one of
them shell" - a dump that succeeds, carries nothing, and reads as a page with no controls.

A workflow that dumps a tree and never calls tree-read.py is a workflow that cannot tell those
three apart. It is reported by name, with the count of its dumps.

Usage: tree-read-declares.py [--root .] [--self-test]
Exit: 0 clean, 1 findings, 3 could not read the tree.
"""
import argparse
import os
import re
import sys

HELPER = 'tree-read.py'
DUMP = re.compile(r'uiautomator\s+dump')


def scan(root):
    wf = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(wf):
        print('COULD-NOT-RUN: no .github/workflows under %s' % root, file=sys.stderr)
        return None
    files = sorted(f for f in os.listdir(wf) if f.endswith(('.yml', '.yaml')))
    findings = []
    for name in files:
        text = open(os.path.join(wf, name), encoding='utf-8', errors='replace').read()
        dumps = len(DUMP.findall(text))
        if dumps and HELPER not in text:
            findings.append((name, dumps))
    return files, findings


SELF_TEST = [
    ('a dump with no helper is a finding',
     'run: |\n  adb shell uiautomator dump /sdcard/t.xml\n', True),
    ('a dump that calls the helper is clean',
     'run: |\n  adb shell uiautomator dump /sdcard/t.xml\n  python3 tools/android/tree-read.py /tmp/t.xml\n', False),
    ('a workflow with no dump is not this check\'s business',
     'run: |\n  echo hello\n', False),
    ('a comment mentioning the dump is not a dump',
     'run: |\n  # we used to run uiautomator dump here\n  echo hi\n', True),
]


def self_test():
    bad = 0
    for label, body, want in SELF_TEST:
        has = bool(DUMP.findall(body)) and HELPER not in body
        # the comment case: a comment line is still text, and this check reads text - so it
        # reports it, which is the stingy direction and is said so here rather than hidden
        ok = has == want
        print('%s %s: want %s, got %s' % ('ok  ' if ok else 'FAIL', label, want, has))
        bad += 0 if ok else 1
    print('self-test: %d of %d behaved' % (len(SELF_TEST) - bad, len(SELF_TEST)))
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    got = scan(a.root)
    if got is None:
        return 3
    files, findings = got
    total_dumps = 0
    for name in files:
        total_dumps += len(DUMP.findall(open(os.path.join(a.root, '.github', 'workflows', name),
                                             encoding='utf-8', errors='replace').read()))
    print('tree-read-declares: %d workflow files, %d uiautomator dump(s)' % (len(files), total_dumps))
    for name, dumps in findings:
        print('%s: %d dump(s) and no %s - a screen assertion here cannot tell "the page published nothing" '
              'from "the tree could not see"' % (name, dumps, HELPER))
    print('findings: %d' % len(findings) if findings else 'findings: none')
    return 1 if findings else 0


if __name__ == '__main__':
    sys.exit(main())
