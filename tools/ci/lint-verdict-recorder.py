#!/usr/bin/env python3
"""A workflow that decides must have something that records, and a record nobody reads is the same defect.

WHY. Run 52587165304, 2026-12-29: stash-android-emu.yml ran its gate, printed eight PASS rows and recorded
none of them, because the gate line called stash-android-gate/run.sh directly and nothing wrote a row. The
decide step then read a file that did not exist and correctly answered COULD-NOT-RUN - a complete
measurement read as no measurement. Every record call in that workflow was a pre-gate refusal.

AND WHY THIS CHECK EXISTS RATHER THAN A NOTE. The first version of this diagnosis was made by grepping the
workflows for `verdict.sh record` and finding zero in two of them, which was wrong: both call
tools/release/device-verdict-run.sh, and THAT file records. A check written from that grep would have
flagged the two correct workflows and been believed, because a check is trusted in a way a grep is not. So
the notion of a recorder is DECLARED HERE, in one list, and a new recorder is added to it by name:

    RECORDERS = ('verdict.sh record', 'device-verdict-run.sh')

The rule runs both ways, because the two halves are one defect seen from either end: a decide with no
recorder decides about nothing, and a recorder with no decide writes a row nothing reads. Whichever fired is
named, so the reader knows which end to fix.

usage: python3 tools/ci/lint-verdict-recorder.py [--dir .github/workflows] [--self-test]
exit 0 every decide has a recorder and every recorder a decide; 1 a workflow disagrees; 3 nothing was read.
"""
import argparse
import glob
import os
import sys

# TWO KINDS OF RECORDER, AND THE DIFFERENCE IS THE WHOLE POINT. `verdict.sh record` writes a row somebody
# chose to write - in stash-android-emu every one of the six is a PRE-GATE refusal, so a workflow can be full
# of them and still record nothing about the gate that ran. A GATE recorder runs the gate and records what it
# found, which is the row decide is for. A check that accepted any recorder passed the very workflow that
# produced run 52587165304, which is how this rule got its second version.
GATE_RECORDERS = ('device-verdict-run.sh',)
RECORDERS = GATE_RECORDERS + ('verdict.sh record',)
DECIDER = 'verdict.sh decide'


def strip_comments(text):
    """The verbs in a COMMENT are prose, not a call. Found the hard way: the first version of this check read
    the workflow that documents it - hygiene-checks.yml, whose comment says "accepted any `verdict.sh record`" -
    and reported that workflow as recording a row nobody reads. A check that counts a sentence about a call as
    the call is the same mistake as the grep that started this file."""
    out = []
    for line in text.splitlines():
        stripped = line.lstrip()
        if stripped.startswith('#'):
            continue
        hash_at = line.find(' #')
        out.append(line if hash_at < 0 else line[:hash_at])
    return '\n'.join(out)


def scan(text):
    text = strip_comments(text)
    return {
        'decides': text.count(DECIDER),
        'recorders': [r for r in RECORDERS if r in text],
        'gate_recorders': [r for r in GATE_RECORDERS if r in text],
    }


def check(directory):
    files = sorted(glob.glob(os.path.join(directory, '*.yml')) + glob.glob(os.path.join(directory, '*.yaml')))
    if not files:
        print('COULD-NOT-RUN: no workflow was read under %s, so nothing was checked' % directory)
        return 3
    problems = []
    for path in files:
        with open(path, encoding='utf-8', errors='replace') as fh:
            found = scan(fh.read())
        name = os.path.basename(path)
        if found['decides'] and not found['gate_recorders']:
            problems.append('%s: calls %s but nothing in it records THE GATE\'s outcome (looked for %s). '
                            'A row written by hand before the gate is not that row - run the gate through a '
                            'gate recorder, or add the one you use to GATE_RECORDERS in this file with the run '
                            'id that proved it' % (name, DECIDER, ' or '.join(GATE_RECORDERS)))
        elif found['recorders'] and not found['decides']:
            problems.append('%s: records a row through %s but nothing calls %s, so no step ever reads it - a '
                            'row nobody reads is not a verdict' % (name, ', '.join(found['recorders']), DECIDER))
    if problems:
        for p in problems:
            print('FAIL: %s' % p)
        print('FAIL: %d workflow(s) disagree about recording and deciding' % len(problems))
        return 1
    print('verdict recorder: every workflow that decides records, and every workflow that records decides '
          '(%d file(s) read)' % len(files))
    return 0


SELF_CASES = [
    ('a decide with no recorder', 'run: bash tools/ci/verdict.sh decide ev/verdict.txt\n', 1,
     'decides about nothing'),
    ('a decide with only a hand-written record', 'run: bash tools/ci/verdict.sh record ev/verdict.txt 3 tools no\n'
                                                 'run: bash tools/ci/verdict.sh decide ev/verdict.txt\n', 1,
     'run 52587165304 exactly: six refusals recorded, the gate not'),
    ('a decide whose recorder is the helper', 'script: bash tools/release/device-verdict-run.sh gate.sh ev\n'
                                              'run: bash tools/ci/verdict.sh decide ev/verdict.txt\n', 0,
     'the shape majlis and alhayat use - the one a grep for verdict.sh record flagged wrongly'),
    ('a record nobody reads', 'run: bash tools/ci/verdict.sh record ev/verdict.txt 0 row sentence\n', 1,
     'a row nobody reads'),
    ('the verbs in a comment are not calls', '# a comment about verdict.sh record and verdict.sh decide\n'
                                              'run: echo nothing\n', 0,
     'prose about the verbs does not make a workflow a recorder or a decider'),
]


def self_test():
    import tempfile
    bad = 0
    for label, body, want, why in SELF_CASES:
        d = tempfile.mkdtemp()
        with open(os.path.join(d, 'w.yml'), 'w', encoding='utf-8') as fh:
            fh.write(body)
        rc = check(d)
        ok = rc == want
        if not ok:
            bad += 1
        print('%s %-44s exit %d (wanted %d) - %s' % ('PASS' if ok else 'FAIL', label, rc, want, why))
    d = tempfile.mkdtemp()
    rc = check(d)
    ok = rc == 3
    if not ok:
        bad += 1
    print('%s %-44s exit %d (wanted 3) - a directory with no workflow is COULD-NOT-RUN' %
          ('PASS' if ok else 'FAIL', 'nothing to read', rc))
    print('lint-verdict-recorder self-test: %d case(s), %d failed' % (len(SELF_CASES) + 1, bad))
    return 1 if bad else 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='.github/workflows')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    return check(a.dir)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
