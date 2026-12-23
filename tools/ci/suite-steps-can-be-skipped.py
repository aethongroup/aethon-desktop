#!/usr/bin/env python3
"""Find suite steps that a red step above them can hide.

WHY. Measured 2026-12-23: two suites were wired into LUCID gate tests and the run recorded both as
SKIPPED, because GitHub skips every step after a failure and they sat below a step that is red on main.
The suites were written to catch a check that reports nothing and reads as a pass - and the wiring
produced exactly that, one step along: a green-looking run with two suites that never ran. A skip does
not shout, so nobody had read those lines.

THE RULE, NAMED ONCE. A suite that must never be skipped either sits above anything in its job that can
be red, or carries an `if:` that still runs after a failure (`always()`, `!cancelled()`, `failure()`).
Anything else is a suite that runs only on the days nothing above it breaks.

WHICH SUITES COUNT. A step whose `run:` touches tests/ or carries --self-test, or whose name says test,
suite, cases, self-test or proof. A step that is first in its job is not counted: nothing above it but
the checkout, and a suite with no tree to test is not a suite that was hidden.

USAGE
  tools/ci/suite-steps-can-be-skipped.py --report
  tools/ci/suite-steps-can-be-skipped.py --baseline      (rewrite the baseline from the tree; a deliberate act)
  tools/ci/suite-steps-can-be-skipped.py                 (compare against the baseline: fail if any job got worse)
  tools/ci/suite-steps-can-be-skipped.py --selftest
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, '.github', 'workflows')
BASELINE = os.path.join(HERE, 'suite-steps-baseline.json')

SUITE = re.compile(r'(tests?/|--self-?test|cases\.mjs|\bsuite\b|self-test|selftest)', re.I)
NAMEISH = re.compile(r'(test|suite|case|self-test|prove|proof)', re.I)
RUNS_ANYWAY = ('always()', '!cancelled()', 'failure()')


def parse_workflow(path):
    """The steps of every job, as (job, index, name, if, run text). Text, not a YAML library: this repo
    ships no YAML parser to a plain runner, and the shapes this needs are two levels of indentation."""
    lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    try:
        jstart = next(i for i, l in enumerate(lines) if l.strip() == 'jobs:' and not l.startswith(' '))
    except StopIteration:
        return {}
    jobs = {}
    job = None
    cur = None
    for l in lines[jstart + 1:]:
        if re.match(r'^  [A-Za-z0-9_.-]+:\s*$', l):
            job = l.strip().rstrip(':')
            jobs.setdefault(job, [])
            cur = None
        elif re.match(r'^      - ', l) and job:
            cur = {'name': '', 'if': None, 'run': []}
            jobs[job].append(cur)
            rest = l[8:]
            m = re.match(r'name:\s*(.*)$', rest)
            if m:
                cur['name'] = m.group(1).strip().strip('"\'')
            if rest.startswith('uses:'):
                cur['name'] = cur['name'] or ('uses ' + rest[5:].strip())
            m = re.match(r'if:\s*(.*)$', rest)
            if m:
                cur['if'] = m.group(1).strip()
        elif cur is not None:
            m = re.match(r'^        (name|if|run):\s*(.*)$', l)
            if m:
                k, v = m.group(1), m.group(2).strip().strip('"\'')
                if k == 'name' and not cur['name']:
                    cur['name'] = v
                elif k == 'if' and cur['if'] is None:
                    cur['if'] = v
                elif k == 'run':
                    cur['run'].append(v)
            elif l.startswith('          '):
                cur['run'].append(l.strip())
    return jobs


def is_suite(step):
    text = ' '.join(step['run'])
    if SUITE.search(text):
        return True
    return bool(step['name'] and NAMEISH.search(step['name']) and
                re.search(r'(test|suite|case|self-test)', step['name'], re.I))


def runs_anyway(step):
    iff = (step['if'] or '').lower()
    return any(t in iff for t in RUNS_ANYWAY)


def survey(root=WF):
    """{workflow: {job: [names of suites a red step above can hide]}}"""
    out = {}
    for fn in sorted(os.listdir(root)):
        if not fn.endswith(('.yml', '.yaml')):
            continue
        jobs = parse_workflow(os.path.join(root, fn))
        per = {}
        for job, steps in jobs.items():
            seen_suite = False
            hidden = []
            for idx, s in enumerate(steps):
                if not is_suite(s):
                    continue
                if idx > 0 and seen_suite and not runs_anyway(s):
                    hidden.append(s['name'] or '(unnamed)')
                seen_suite = True
            if hidden:
                per[job] = hidden
        if per:
            out[fn] = per
    return out


def totals(root=WF):
    """{workflow: {job: suite steps in that job}} - the other half of the ratchet.

    WHY BOTH NUMBERS. The hidden count can fall for two different reasons and they are not the same event:
    a suite MOVED above the red (the fleet got better) and a suite was DELETED (the check is gone). A
    ratchet that watches only the hidden count reads both as progress, which is how a suite disappears
    quietly. So a job's total may not fall either, and lowering it is the deliberate act of rewriting the
    baseline - the same act as accepting a rise, and it should be as visible."""
    out = {}
    for fn in sorted(os.listdir(root)):
        if not fn.endswith(('.yml', '.yaml')):
            continue
        jobs = parse_workflow(os.path.join(root, fn))
        per = {job: sum(1 for s in steps if is_suite(s)) for job, steps in jobs.items()}
        per = {job: n for job, n in per.items() if n}
        if per:
            out[fn] = per
    return out


def counts(surveyed):
    return {wf: {job: len(v) for job, v in jobs.items()} for wf, jobs in surveyed.items()}


def report():
    s = survey()
    c = counts(s)
    t = totals()
    total = sum(n for jobs in c.values() for n in jobs.values())
    # BOTH DENOMINATORS, SAID OUT LOUD. This printed only the first one - "86 workflow(s), 99 job(s), 279
    # suite step(s)" - and read as the size of the fleet, which it is not: 86 is the workflows that HAVE a
    # hidden suite, out of the 219 that have any suite step. Measured 2026-12-23, that reading made a number
    # whose denominator had tripled look like a number that had not moved. The scope and both counts are
    # printed together now, so the next reader does not have to reconstruct which one they are looking at.
    print('scope: %s' % os.path.relpath(WF, ROOT))
    print('the fleet: %d workflow(s) with any suite step, %d job(s), %d suite step(s)' %
          (len(t), sum(len(j) for j in t.values()), sum(n for j in t.values() for n in j.values())))
    print('of those, %d workflow(s) and %d job(s) hide %d suite step(s) behind a red suite above them' %
          (len(c), sum(len(j) for j in c.values()), total))
    for wf, jobs in sorted(c.items(), key=lambda kv: -sum(kv[1].values())):
        print('%3d  %s' % (sum(jobs.values()), wf))
        for job, n in sorted(jobs.items(), key=lambda kv: -kv[1]):
            print('       %3d in job %s' % (n, job))
    return 0


def write_baseline():
    c = counts(survey())
    t = totals()
    base = {}
    for wf in sorted(set(c) | set(t)):
        base[wf] = {}
        for job in sorted(set(c.get(wf, {})) | set(t.get(wf, {}))):
            base[wf][job] = {'hidden': c.get(wf, {}).get(job, 0), 'suites': t.get(wf, {}).get(job, 0)}
    json.dump(base, open(BASELINE, 'w'), indent=1, sort_keys=True)
    open(BASELINE, 'a').write('\n')
    print('wrote %s: %d workflow(s), %d job(s), %d suite step(s) recorded, %d of them hidden' %
          (os.path.relpath(BASELINE, ROOT), len(base), sum(len(j) for j in base.values()),
           sum(v['suites'] for j in base.values() for v in j.values()),
           sum(v['hidden'] for j in base.values() for v in j.values())))
    return 0


def compare(base_path=BASELINE, root=WF):
    if not os.path.exists(base_path):
        print('COULD-NOT-RUN: no baseline at %s, so there is nothing to compare against and this check '
              'cannot fail. Run --baseline once to record the tree as it stands.' % base_path)
        return 3
    base = json.load(open(base_path))
    now_hidden = counts(survey(root))
    now_total = totals(root)
    worse, shrunk = [], []
    for wf in sorted(set(base) | set(now_hidden) | set(now_total)):
        jobs = sorted(set(base.get(wf, {})) | set(now_hidden.get(wf, {})) | set(now_total.get(wf, {})))
        for job in jobs:
            rec = base.get(wf, {}).get(job)
            # A baseline written before this recorded both numbers carries a bare count: treat it as the
            # hidden count and read the total as unknown rather than as zero, so an old file cannot read as
            # "every suite in this job was deleted".
            was_hidden = rec if isinstance(rec, int) else (rec or {}).get('hidden', 0)
            was_total = None if (rec is None or isinstance(rec, int)) else rec.get('suites')
            n_hidden = now_hidden.get(wf, {}).get(job, 0)
            n_total = now_total.get(wf, {}).get(job, 0)
            if n_hidden > was_hidden:
                worse.append((wf, job, was_hidden, n_hidden))
            if was_total is not None and n_total < was_total:
                shrunk.append((wf, job, was_total, n_total))
            elif rec is None and n_total:
                worse.append((wf, job, 0, n_hidden))
            if n_hidden < was_hidden:
                print('IMPROVED: %s job %s: %d -> %d suite step(s) a red step above can hide' %
                      (wf, job, was_hidden, n_hidden))
    for wf, job, was, n in worse:
        print('FAIL: %s job %s: %d -> %d suite step(s) a red suite above can hide. A suite that must never '
              'be skipped sits above the red, or carries if: ${{ !cancelled() }}.' % (wf, job, was, n))
    for wf, job, was, n in shrunk:
        print('FAIL: %s job %s: %d -> %d suite step(s). A suite that disappears is not a suite that moved; if '
              'it was meant to go, lower the baseline deliberately in the same commit and say why.'
              % (wf, job, was, n))
    if worse or shrunk:
        return 1
    print('PASS: no job hides more suite steps than the baseline records, and no job lost one (%d '
          'workflow(s) recorded)' % len(base))
    return 0


def selftest():
    import tempfile
    fails = 0

    def check(name, got, want):
        nonlocal fails
        if got == want:
            print('PASS: %s -> %s' % (name, got))
        else:
            print('FAIL: %s -> %s, expected %s' % (name, got, want))
            fails += 1

    def wf(steps):
        body = '\n'.join(steps)
        return 'name: t\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n' + body + '\n'

    def suite_step(name, iff=None):
        s = '      - name: %s\n' % name
        if iff:
            s += '        if: %s\n' % iff
        s += '        run: bash tests/x.sh\n'
        return s

    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 'a.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            suite_step('the first suite'),
            suite_step('the suite a red one hides'),
        ]))
        s = survey(d)
        check('a suite below another suite is found', s.get('a.yml', {}).get('j'), ['the suite a red one hides'])

        open(os.path.join(d, 'b.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            suite_step('the first suite'),
            suite_step('the suite that still runs', 'if: ${{ !cancelled() }}'),
        ]))
        check('a suite that runs after a failure is not counted', survey(d).get('b.yml'), None)

        open(os.path.join(d, 'c.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            suite_step('the only suite'),
        ]))
        check('a job with one suite has nothing above to hide it', survey(d).get('c.yml'), None)

        open(os.path.join(d, 'd.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            '      - name: a plain build step\n        run: echo hello\n',
            '      - name: The pair is told apart\n        run: bash tests/pair.sh\n',
            '      - name: A proof that does not say test\n        run: node tools/proof.mjs\n',
        ]))
        check('a run that touches tests/ counts, whatever its name', survey(d).get('d.yml'),
              {'j': ['A proof that does not say test']})

        open(os.path.join(d, 'e.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            '      - name: Build it\n        run: make\n',
            suite_step('the first suite'),
            '      - name: A proof by another name\n        run: bash tools/prove.sh\n',
            suite_step('the last suite'),
        ]))
        got = survey(d).get('e.yml', {}).get('j')
        check('two suites under a build step: the second is the hidden one', got, ['the last suite'])

        with tempfile.TemporaryDirectory() as d2:
            # THE RATCHET ITSELF, BOTH DIRECTIONS. A job that hides more fails; a job that LOST a suite fails
            # too, because a deleted suite and a moved suite both lower the hidden count and only one of them
            # is progress. A suite moved above the red passes and says IMPROVED.
            import contextlib, io
            open(os.path.join(d2, 'f.yml'), 'w').write(wf([
                '      - uses: actions/checkout@v4',
                suite_step('the first suite'),
                suite_step('the hidden one'),
            ]))
            base_path = os.path.join(d2, 'base.json')
            json.dump({'f.yml': {'j': {'hidden': 1, 'suites': 2}}}, open(base_path, 'w'))
            with contextlib.redirect_stdout(io.StringIO()):
                same = compare(base_path, d2)
            check('the ratchet is quiet when nothing moved', same, 0)

            json.dump({'f.yml': {'j': {'hidden': 0, 'suites': 2}}}, open(base_path, 'w'))
            with contextlib.redirect_stdout(io.StringIO()):
                rose = compare(base_path, d2)
            check('the ratchet fails when a job hides one more suite', rose, 1)

            open(os.path.join(d2, 'f.yml'), 'w').write(wf([
                '      - uses: actions/checkout@v4',
                suite_step('the only suite left'),
            ]))
            json.dump({'f.yml': {'j': {'hidden': 0, 'suites': 2}}}, open(base_path, 'w'))
            with contextlib.redirect_stdout(io.StringIO()):
                deleted = compare(base_path, d2)
            check('the ratchet fails when a suite disappears instead of moving', deleted, 1)

            open(os.path.join(d2, 'f.yml'), 'w').write(wf([
                '      - uses: actions/checkout@v4',
                suite_step('the hidden one', 'if: ${{ !cancelled() }}'),
                suite_step('the other suite'),
            ]))
            json.dump({'f.yml': {'j': {'hidden': 1, 'suites': 2}}}, open(base_path, 'w'))
            with contextlib.redirect_stdout(io.StringIO()):
                moved = compare(base_path, d2)
            check('a suite that moved above the red is progress, not a failure', moved, 0)

    print()
    if fails:
        print('SELFTEST FAILED: %d case(s) did not behave' % fails)
        return 1
    print('SELFTEST PASSED')
    return 0


if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else ''
    if arg == '--report':
        sys.exit(report())
    if arg == '--baseline':
        sys.exit(write_baseline())
    if arg == '--selftest':
        sys.exit(selftest())
    if arg:
        print('usage: suite-steps-can-be-skipped.py [--report|--baseline|--selftest]', file=sys.stderr)
        sys.exit(2)
    sys.exit(compare())
