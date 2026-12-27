#!/usr/bin/env python3
"""The unadopted-gate-exit list has to describe the tree, in both directions.

tools/ci/gate-exit-unadopted.json names steps that capture a gate's exit code and re-exit it without going through
tools/release/gate-exit.sh. A 3 arriving that way reaches the runner as a plain red whose annotation carries only the
number, so a lane reads "the thing is wrong" when the truth may be "the gate could not look".

The file says the list may only shrink. This checks the other half of that promise, which nothing did:
  * a listed step that no longer bypasses is a stale entry - the debt is paid and the record still charges for it;
  * a step that bypasses and is not listed is an unrecorded bypass - the record is not describing the tree at all.

Measured 2026-12-27: the nine entries were all still valid and twenty-three bypassing steps were not on the list,
including downloads-page's deploy step and lucid-desktop-release's release step. A file-level count of gate-exit.sh
said six of the nine were adopted; reading the named step's own run block said none of them were. That is why this
reads steps and not files.

Usage:
  python3 tools/ci/lint-gate-exit-unadopted.py [--workflow-dir DIR] [--list FILE] [--self-test]
"""
import json
import os
import re
import sys

try:
    import yaml
except ImportError:
    print('COULD-NOT-RUN: PyYAML is not installed, so no workflow could be read')
    sys.exit(3)

HERE = os.path.dirname(os.path.abspath(__file__))
TREE = os.path.dirname(os.path.dirname(HERE))
LIST = os.path.join(HERE, 'gate-exit-unadopted.json')

# A step bypasses when it captures an exit code, re-exits it, and neither routes it through gate-exit.sh nor prints a
# COULD-NOT-RUN sentence before exiting 3. Those two are the only accepted conversions, and they are the file's own.
CAPTURE = re.compile(r'rc=\$\?|rc="?\$\{?PIPESTATUS')
REEXIT = re.compile(r'exit\s+"?\$\{?rc\}?"?')


def bypasses(run):
    if 'gate-exit.sh' in run:
        return False
    if 'COULD-NOT-RUN' in run:
        return False
    return bool(CAPTURE.search(run) and REEXIT.search(run))


def sweep(workflow_dir):
    """{(workflow, step name): True} for every step that bypasses."""
    found = {}
    for name in sorted(os.listdir(workflow_dir)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        try:
            doc = yaml.safe_load(open(os.path.join(workflow_dir, name), encoding='utf-8')) or {}
        except Exception:
            continue
        for job, body in (doc.get('jobs') or {}).items():
            for step in (body or {}).get('steps') or []:
                run = step.get('run') or ''
                if isinstance(run, str) and bypasses(run):
                    found[(name, step.get('name') or '(unnamed)')] = True
    return found


def main(workflow_dir, list_path):
    try:
        listed = (json.load(open(list_path, encoding='utf-8')) or {}).get('unadopted') or {}
    except Exception as exc:
        print('COULD-NOT-RUN: %s could not be read (%s), so the tree was not compared with it' % (list_path, exc))
        return 3
    found = sweep(workflow_dir)
    problems = []
    for wf, steps in sorted(listed.items()):
        for step in steps:
            if (wf, step) not in found:
                problems.append('%s | %s: listed as unadopted and it no longer bypasses - the debt is paid and the '
                                'record still charges for it' % (wf, step))
    for (wf, step) in sorted(found):
        if step not in (listed.get(wf) or []):
            problems.append('%s | %s: bypasses gate-exit.sh and is not on the list - the record does not describe '
                            'the tree' % (wf, step))
    for p in problems:
        print('FAIL: %s' % p)
    if problems:
        print('FAIL: %d disagreement(s) between tools/ci/gate-exit-unadopted.json and the tree' % len(problems))
        return 1
    print('gate-exit list: %d listed step(s), %d bypassing step(s) in the tree, and they are the same set'
          % (sum(len(v) for v in listed.values()), len(found)))
    return 0


def self_test():
    import tempfile
    problems = []
    tmp = tempfile.mkdtemp(prefix='gate-exit-list-')
    wf = os.path.join(tmp, '.github', 'workflows')
    os.makedirs(wf)

    def write(name, body):
        open(os.path.join(wf, name), 'w').write(body)

    bypass_step = '''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the bypassing step
        run: |
          rc=0
          node gate.mjs || rc=$?
          exit $rc
'''
    routed_step = '''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the bypassing step
        run: |
          rc=0
          node gate.mjs > /tmp/g.txt 2>&1 || rc=$?
          bash tools/release/gate-exit.sh "the gate" "$rc" /tmp/g.txt
'''
    write('a.yml', bypass_step)
    listfile = os.path.join(tmp, 'list.json')
    json.dump({'unadopted': {'a.yml': ['the bypassing step']}}, open(listfile, 'w'))
    if main(wf, listfile) != 0:
        problems.append('a listed step that still bypasses was not accepted')

    write('a.yml', routed_step)
    if main(wf, listfile) == 0:
        problems.append('a listed step that now routes through gate-exit.sh was not refused')

    write('a.yml', bypass_step)
    json.dump({'unadopted': {}}, open(listfile, 'w'))
    if main(wf, listfile) == 0:
        problems.append('a bypassing step that is not on the list was not refused')

    if problems:
        print('SELF-TEST FAIL:')
        for p in problems:
            print('  %s' % p)
        return 1
    print('SELF-TEST PASS: a listed step that still bypasses passes, a listed step that now routes is refused, and a '
          'bypassing step nobody listed is refused')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    wdir = os.path.join(TREE, '.github', 'workflows')
    lpath = LIST
    if '--workflow-dir' in sys.argv:
        wdir = sys.argv[sys.argv.index('--workflow-dir') + 1]
    if '--list' in sys.argv:
        lpath = sys.argv[sys.argv.index('--list') + 1]
    sys.exit(main(wdir, lpath))
