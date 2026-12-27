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

# A step bypasses when it captures an exit code and RE-EXITS it as a command, and neither routes it through
# gate-exit.sh nor prints a COULD-NOT-RUN sentence outside a comment before that exit. Two accepted conversions, and
# both have to be in the step's own words rather than in prose about the step. Each rule below was measured against
# the tree, not assumed:
#
#   * THE SENTENCE MUST BE PRINTED, NOT MENTIONED. Asking whether the phrase appeared anywhere in the run block made
#     nine steps read as converted on the strength of a comment. A check disarmed by the thing it checks, and a red
#     at those steps showed a number and nothing else.
#   * AN EXIT IS A COMMAND, NOT A WORD IN A MESSAGE. The same reading matched `(exit ${rc})` inside a printed
#     sentence and `--exit "$rc"` handed to tools/ci/log-verdict.mjs - which is the routing this list asks for, not a
#     bypass. Neither re-exits anything, so both now read as no exit at all rather than as a converted one.
#   * A TRAP BODY IS CODE. The reverse mistake: `trap 'rc=$?; ... exit $rc' ERR` re-exits for real, and a reading that
#     skipped quoted text would have retired two true entries to make the list shorter.
CAPTURE = re.compile(r'rc=\$\?|rc="?\$\{?PIPESTATUS')
REEXIT = re.compile(r'(?<![-\w$])exit\s+"?\$\{?rc\}?"?')
TRAP = re.compile(r"""trap\s+(?:'([^']*)'|"((?:[^"\\]|\\.)*)")""")


def _mask(run, keep_quotes):
    """1 at every index outside a shell comment, and outside quoted strings unless keep_quotes.

    Quote state is dropped at the end of a line unless the line ends in a backslash, because a shell quote cannot
    span lines without one. Reading a run block as one continuous string let an apostrophe in one line swallow the
    rest of the step: measured on alhayat-room-android-publish, where a printf's quoting left `exit "$rc"` reading as
    message text and the step's real re-exit disappeared from the sweep.
    """
    mask = bytearray(len(run))
    quote = None
    i = 0
    n = len(run)
    while i < n:
        ch = run[i]
        if quote:
            if ch == quote:
                quote = None
            elif keep_quotes:
                mask[i] = 1
        elif ch in ('"', "'"):
            quote = ch
        elif ch == '#' and (i == 0 or run[i - 1] in ' \t\n'):
            j = run.find('\n', i)
            i = n if j < 0 else j
            continue
        elif ch == '\\':
            i += 2
            continue
        else:
            mask[i] = 1
        if ch == '\n' and quote and not run[:i].rstrip(' \t').endswith('\\'):
            quote = None
        i += 1
    return mask


def _trap_spans(run):
    spans = []
    for m in TRAP.finditer(run):
        g = 1 if m.group(1) is not None else 2
        spans.append((m.start(g), m.end(g)))
    return spans


def _is_code(pos, mask, spans, run):
    if pos < len(mask) and mask[pos]:
        return True
    for a, b in spans:
        if a <= pos < b:
            # A trap body is code, but its own quoted strings are still messages: gate-red's trap echoes
            # "(exit $rc)" inside a sentence and re-exits nothing.
            if _mask(run[a:b], keep_quotes=False)[pos - a]:
                return True
    return False


def bypasses(run):
    if 'gate-exit.sh' in run:
        return False
    code = _mask(run, keep_quotes=False)
    spans = _trap_spans(run)
    if not any(_is_code(m.start(), code, spans, run) for m in CAPTURE.finditer(run)):
        return False
    exits = [m for m in REEXIT.finditer(run) if _is_code(m.start(), code, spans, run)]
    if not exits:
        return False
    printed = _mask(run, keep_quotes=True)
    said = [m.start() for m in re.finditer('COULD-NOT-RUN', run)
            if m.start() < len(printed) and printed[m.start()]]
    return not any(pos < exits[-1].end() for pos in said)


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

    # THE SENTENCE MUST BE PRINTED, NOT MENTIONED. echo_step prints it before the code leaves; mention_step only
    # names it in a comment and still re-exits. The echo is the only difference between them.
    echo_step = '''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the bypassing step
        run: |
          rc=0
          node gate.mjs | tee /tmp/g.txt || rc=$?
          if [ "$rc" -eq 3 ]; then
            echo 'COULD-NOT-RUN: the reader exited 3, so the source could not be read.' >&2
          fi
          exit "$rc"
'''
    mention_step = '''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the bypassing step
        run: |
          rc=0
          # this step could echo a COULD-NOT-RUN sentence, but it does not
          node gate.mjs || rc=$?
          exit $rc
'''
    write('a.yml', echo_step)
    json.dump({'unadopted': {'a.yml': ['the bypassing step']}}, open(listfile, 'w'))
    if main(wf, listfile) == 0:
        problems.append('a listed step that echoes a COULD-NOT-RUN sentence before it re-exits was not refused')

    write('a.yml', mention_step)
    json.dump({'unadopted': {}}, open(listfile, 'w'))
    if main(wf, listfile) == 0:
        problems.append('a step that only MENTIONS the sentence and still re-exits its code was not refused')

    # THE SHAPES THAT ARE NOT BYPASSES, AND THE ONE THAT IS A BYPASS WEARING QUOTES.
    shapes = {
        'rc handed to log-verdict as an argument': ('''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the routed step
        run: |
          rc=0
          node gate.mjs || rc=$?
          node tools/ci/log-verdict.mjs --exit "$rc" || exit $?
''', False),
        'the word inside a printed sentence': ('''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the measured step
        run: |
          rc=0
          node gate.mjs || rc=$?
          echo "COULD NOT MEASURE: the door was not compared (exit ${rc}), so the table cannot be ruled out"
''', False),
        'a helper function and a case arm that print': ('''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the printing step
        run: |
          rc=0
          could() { echo "COULD-NOT-RUN: $*"; exit 3; }
          node gate.mjs || rc=$?
          case "$rc" in
            3) echo "::error::COULD-NOT-RUN: the gate could not look"; exit 3 ;;
          esac
          exit "$rc"
''', False),
        'a re-exit inside a trap body': ('''name: x
on: workflow_dispatch
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: the trapped step
        run: |
          set -e
          trap 'rc=$?; echo "FAIL: the command died"; exit $rc' ERR
          node gate.mjs
''', True),
    }
    for label, (body, expected_bypass) in shapes.items():
        write('a.yml', body)
        json.dump({'unadopted': {}}, open(listfile, 'w'))
        refused = main(wf, listfile) != 0
        if refused != expected_bypass:
            problems.append('%s: expected %s, read as %s' % (
                label, 'a bypass' if expected_bypass else 'not a bypass',
                'a bypass' if refused else 'not a bypass'))

    if problems:
        print('SELF-TEST FAIL:')
        for p in problems:
            print('  %s' % p)
        return 1
    print('SELF-TEST PASS: a listed step that still bypasses passes, a listed step that now routes is refused, a '
          'bypassing step nobody listed is refused, a step that ECHOES the sentence is refused as converted, a step '
          'that only MENTIONS it is still read as a bypass, --exit and a word inside a sentence are not read as a '
          're-exit, and a re-exit inside a trap body is')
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
