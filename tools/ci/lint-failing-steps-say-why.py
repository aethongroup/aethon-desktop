#!/usr/bin/env python3
"""A step that can fail has to say why in an annotation, not only in its log.

WHY. Measured 2026-12-25 on run 51806328479: the publish job failed with one annotation, "Process completed
with exit code 3", and nothing else. Exit 3 is COULD NOT MEASURE in this tree, and the step had three ways
to reach it, each of which printed a full sentence - with echo, into the log. The log needs a token to read,
so the red reached its reader as a number. The same shape was behind the red receipt that had been failing
silently all day: the reason existed, in the one place nobody could look.

The rule: a `run:` block that can exit non-zero carries at least one `::error` line, so the sentence GitHub
shows beside the failed step is the sentence the author wrote.

WHAT IT MEASURES, EXACTLY. For each step's `run:` text: does it contain an exit that can be non-zero
(`exit 1`, `exit 2`, `exit 3`, `exit "$var"`, `exit $rc`) and no `::error`? That is one finding. A block
that only exits 0, or that has no exit at all, is not counted: a step that cannot fail has nothing to
announce.

THE RATCHET, PER FILE AND NOT ONE NUMBER. 3,402 blocks in this tree have no annotation, so this lands with
a baseline rather than as a red. The baseline is a count per FILE: a global total would let one lane's good
work pay for another lane's new echo, and a gate that hides a regression behind someone else's fix is worse
than no gate. A file may only fall. A file absent from the baseline with a finding fails on its first
appearance, which is the point.

Usage:
  tools/ci/lint-failing-steps-say-why.py               # compare against the baseline
  tools/ci/lint-failing-steps-say-why.py --baseline    # record today's counts, per file (a deliberate act)
  tools/ci/lint-failing-steps-say-why.py --report      # print the worst files and the total
  tools/ci/lint-failing-steps-say-why.py --self-test

Exit: 0 nothing grew, 1 a file grew or a new one appeared, 3 could not look.
"""
import glob
import json
import os
import re
import sys

try:
    import yaml
except ImportError:  # pragma: no cover
    print('COULD-NOT-RUN: pyyaml is not installed, so no workflow could be read')
    sys.exit(3)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, '.github', 'workflows')
BASELINE = os.path.join(HERE, 'failing-steps-say-why-baseline.json')

# An exit that can be non-zero. `exit 0` is not one: a step that ends green has nothing to announce.
NONZERO_EXIT = re.compile(r'\bexit\s+"?\$\{?[A-Za-z_][A-Za-z0-9_]*\}?"?\b|\bexit\s+[123-9]\b')
ANNOTATION = re.compile(r'::error\b')


def blocks_without_a_sentence(doc):
    """The names of the steps that can fail and carry no ::error. One finding each."""
    out = []
    for job_id, job in (doc.get('jobs') or {}).items():
        for step in (job.get('steps') or []):
            if not isinstance(step, dict):
                continue
            run = step.get('run')
            if not isinstance(run, str):
                continue
            if not NONZERO_EXIT.search(run):
                continue
            if ANNOTATION.search(run):
                continue
            out.append('%s::%s' % (job_id, step.get('name') or '(unnamed)'))
    return out


def survey(root=WF):
    """{file: [step ids that can fail with no annotation]}"""
    out = {}
    for path in sorted(glob.glob(os.path.join(root, '*.yml')) + glob.glob(os.path.join(root, '*.yaml'))):
        rel = os.path.join('.github', 'workflows', os.path.basename(path))
        try:
            with open(path, encoding='utf-8') as fh:
                doc = yaml.safe_load(fh) or {}
        except Exception as exc:
            raise SystemExit('COULD-NOT-RUN: %s could not be read (%s), so nothing was measured' % (rel, exc))
        found = blocks_without_a_sentence(doc)
        if found:
            out[rel] = found
    return out


def load_baseline():
    if not os.path.isfile(BASELINE):
        return {}
    with open(BASELINE, encoding='utf-8') as fh:
        return (json.load(fh) or {}).get('files') or {}


def report(found):
    base = load_baseline()
    total = sum(len(v) for v in found.values())
    grew = []
    for rel, steps in sorted(found.items()):
        was = base.get(rel)
        if was is None:
            grew.append((rel, None, len(steps), steps))
        elif len(steps) > was:
            grew.append((rel, was, len(steps), steps[was:]))
    shrank = [(rel, base[rel], len(found.get(rel, []))) for rel in base if len(found.get(rel, [])) < base[rel]]
    if grew:
        print('FAIL: %d file(s) have more steps that can fail without an annotation than the baseline records:'
              % len(grew))
        for rel, was, now, new in grew:
            print('  %s: %s -> %d' % (rel, 'not recorded' if was is None else was, now))
            for s in new[:6]:
                print('      %s' % s)
        print('  Say why in an ::error line beside the exit, or lower the file\'s number in the same commit '
              'when you fix one.')
        return 1
    if shrank:
        print('note: %d file(s) are below their recorded count - lower the baseline in the same commit:'
              % len(shrank))
        for rel, was, now in shrank[:10]:
            print('  %s: %d -> %d' % (rel, was, now))
    print('failing steps say why: %d step(s) in %d file(s) can fail without an annotation, and none of them '
          'is a new one' % (total, len(found)))
    return 0


def write_baseline(found):
    doc = {
        'why': 'Steps that can exit non-zero and carry no ::error line, counted per FILE. A file may only '
               'fall; a file that is not here fails on its first finding. Recorded from the tree on '
               '2026-12-25 - 3,402 blocks had no annotation and the rule would otherwise have landed red.',
        'recorded_from': 'the tree at the commit that added this file',
        'files': {rel: len(steps) for rel, steps in sorted(found.items())},
    }
    with open(BASELINE, 'w', encoding='utf-8') as fh:
        json.dump(doc, fh, indent=1)
        fh.write('\n')
    print('baseline written: %d step(s) in %d file(s)' % (sum(doc['files'].values()), len(doc['files'])))
    return 0


def self_test():
    import tempfile
    cases = []

    def build(tmp, body):
        os.makedirs(os.path.join(tmp, '.github', 'workflows'), exist_ok=True)
        with open(os.path.join(tmp, '.github', 'workflows', 't.yml'), 'w', encoding='utf-8') as fh:
            fh.write(body)

    def case(name, body, want):
        with tempfile.TemporaryDirectory() as tmp:
            build(tmp, body)
            found = survey(os.path.join(tmp, '.github', 'workflows'))
            got = sum(len(v) for v in found.values())
            cases.append((got == want, '%s -> %d finding(s), wanted %d' % (name, got, want)))

    head = 'on: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n'
    case('an exit with no annotation is a finding',
         head + '      - name: s\n        run: |\n          set -e\n          echo hi\n          exit 3\n', 1)
    case('the same step with an ::error is not',
         head + '      - name: s\n        run: |\n          echo "::error title=x::why"\n          exit 3\n', 0)
    case('a step that only exits 0 is not counted',
         head + '      - name: s\n        run: |\n          echo hi\n          exit 0\n', 0)
    case('a step with no exit at all is not counted',
         head + '      - name: s\n        run: |\n          echo hi\n', 0)
    case('an exit of a captured code counts as an exit',
         head + '      - name: s\n        run: |\n          rc=0\n          false || rc=$?\n          exit "$rc"\n', 1)
    bad = [c for c in cases if not c[0]]
    for ok, line in cases:
        print(('PASS self-test: ' if ok else 'FAIL self-test: ') + line)
    if bad:
        print('SELF-TEST FAILED: %d of %d cases did not behave' % (len(bad), len(cases)))
        return 1
    print('SELF-TEST PASS: %d cases - an exit without an annotation is a finding, the same exit with one is '
          'not, exit 0 and no exit are not counted, and an exit of a captured code counts' % len(cases))
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    found = survey()
    if '--baseline' in argv:
        return write_baseline(found)
    if '--report' in argv:
        for rel, steps in sorted(found.items(), key=lambda kv: -len(kv[1]))[:10]:
            print('%4d %s' % (len(steps), rel))
        print('total: %d step(s) in %d file(s)' % (sum(len(v) for v in found.values()), len(found)))
        return 0
    return report(found)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
