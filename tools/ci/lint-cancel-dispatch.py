#!/usr/bin/env python3
"""A gate that cancels in progress must be dispatchable, or its green can never be proved.

Measured on 2026-12-14, and this file exists because of what the measurement cost:

    Between 04:20Z and 06:20Z main took 29 commits - one every four minutes on average, but ten of them inside a
    single ten-minute window. Those 29 commits created 134 workflow runs, 4.6 per commit, and Hygiene checks
    alone was 19 of them. Hygiene's push job carries `cancel-in-progress: true`, and its run takes longer than
    four minutes, so every run it started was cancelled by the next push. Eleven runs in a row, none completed,
    and the same was true of every other gate that cancels on a hot tree. A gate that can never finish is
    indistinguishable from a gate that never ran.

    The escape already existed and nobody had used it: Hygiene's concurrency group is keyed on the event name,
    so a `workflow_dispatch` run is not in the same group as a push run and cannot be cancelled by one. One
    dispatch proved the green that an hour of pushing could not.

So two rules, and this file enforces the half that can be checked mechanically:

  1. A workflow that cancels in progress must have `workflow_dispatch`. FAIL when it does not, naming the file
     and the trigger to add.
  2. A workflow whose run takes longer than the median push interval must not cancel in progress on push. That
     is a judgement about run time and load, so it is REPORTED here rather than enforced: every cancelling
     workflow whose dispatch needs input is named, because supplying values changes what the run does, and a
     dispatch with invented inputs is not the proof rule 1 is asking for.

Exit: 0 every cancelling workflow is dispatchable, 1 one is not, 3 a workflow could not be read.
"""
import glob
import os
import sys
import tempfile

try:
    import yaml
except Exception:
    print('COULD-NOT-RUN: PyYAML is not importable, so no workflow could be read', file=sys.stderr)
    sys.exit(3)


def _triggers(doc):
    on = doc.get('on')
    if on is None:
        on = doc.get(True)          # YAML 1.1 reads an unquoted `on:` as the boolean True
    if isinstance(on, dict):
        return on
    if isinstance(on, str):
        return {on: None}
    if isinstance(on, list):
        return {k: None for k in on}
    return {}


def _cancels(doc):
    vals = []
    wc = doc.get('concurrency')
    if isinstance(wc, dict):
        vals.append(wc.get('cancel-in-progress'))
    for job in (doc.get('jobs') or {}).values():
        if isinstance(job, dict) and isinstance(job.get('concurrency'), dict):
            vals.append(job['concurrency'].get('cancel-in-progress'))
    return any(v is True or (isinstance(v, str) and 'true' in v.lower()) for v in vals)


def check(files):
    """(problems, needs_input, could_not_read) over the given workflow files."""
    problems, needs_input, unreadable = [], [], []
    cancelling = 0
    for f in files:
        try:
            doc = yaml.safe_load(open(f, encoding='utf-8'))
        except Exception as e:
            unreadable.append('%s: %s' % (f, str(e)[:120]))
            continue
        if not isinstance(doc, dict) or not _cancels(doc):
            continue
        cancelling += 1
        on = _triggers(doc)
        if 'workflow_dispatch' not in on:
            problems.append('%s cancels in progress and has no workflow_dispatch, so a green can only be had by '
                            'waiting for a quiet tree - which, on a tree taking a push every few minutes, is never. '
                            'Add workflow_dispatch.' % f)
            continue
        wd = on.get('workflow_dispatch') or {}
        inputs = (wd.get('inputs') or {}) if isinstance(wd, dict) else {}
        req = [n for n, v in inputs.items() if isinstance(v, dict) and v.get('required')]
        if req:
            needs_input.append('%s: dispatching it needs %s - supplying values changes what the run does, so a '
                               'dispatch with invented inputs is not the proof this rule asks for'
                               % (f, ', '.join(req)))
    return problems, needs_input, unreadable, cancelling


def main(paths):
    files = paths or sorted(glob.glob('.github/workflows/*.yml'))
    if not files:
        print('COULD-NOT-RUN: no workflow files were found, so nothing was measured', file=sys.stderr)
        return 3
    problems, needs_input, unreadable, cancelling = check(files)
    if unreadable:
        for u in unreadable:
            print('COULD-NOT-RUN: ' + u, file=sys.stderr)
        return 3
    for p in problems:
        print('FAIL: ' + p)
    if needs_input:
        print('note: %d cancelling workflow(s) can be dispatched only with inputs, so their green still needs a '
              'person who knows the values:' % len(needs_input))
        for n in needs_input[:10]:
            print('  ' + n)
        if len(needs_input) > 10:
            print('  ... and %d more' % (len(needs_input) - 10))
    if problems:
        return 1
    print('cancel-dispatch: %d workflow(s) cancel in progress, and every one of them can be dispatched on a ref '
          '(%d of them only with inputs, named above)' % (cancelling, len(needs_input)))
    return 0


def self_test():
    cases = []
    with tempfile.TemporaryDirectory() as d:
        def wf(name, body):
            p = os.path.join(d, name)
            open(p, 'w', encoding='utf-8').write(body)
            return p

        def case(name, body, want_problem, want_input):
            p = wf('w%d.yml' % len(cases), body)
            problems, needs_input, unreadable, _ = check([p])
            ok = (bool(problems) == want_problem) and (bool(needs_input) == want_input) and not unreadable
            cases.append((ok, name, problems + needs_input))

        case('a cancelling workflow with no dispatch is a finding',
             'on:\n  push:\njobs:\n  a:\n    concurrency:\n      group: g\n      cancel-in-progress: true\n    runs-on: ubuntu-latest\n    steps: []\n',
             True, False)
        case('a cancelling workflow that can be dispatched passes',
             'on:\n  push:\n  workflow_dispatch:\njobs:\n  a:\n    concurrency:\n      group: g\n      cancel-in-progress: true\n    runs-on: ubuntu-latest\n    steps: []\n',
             False, False)
        case('a workflow that does not cancel needs nothing',
             'on:\n  push:\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps: []\n',
             False, False)
        case('a dispatch that needs input is reported rather than passed silently',
             'on:\n  push:\n  workflow_dispatch:\n    inputs:\n      version:\n        required: true\njobs:\n  a:\n    concurrency:\n      group: g\n      cancel-in-progress: true\n    runs-on: ubuntu-latest\n    steps: []\n',
             False, True)
        case('workflow-level cancel-in-progress counts as well',
             'on:\n  push:\nconcurrency:\n  group: g\n  cancel-in-progress: true\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps: []\n',
             True, False)
        case('cancel-in-progress set from an expression containing true is a cancelling workflow',
             'on:\n  push:\njobs:\n  a:\n    concurrency:\n      group: g\n      cancel-in-progress: ${{ github.event_name == \'push\' && true }}\n    runs-on: ubuntu-latest\n    steps: []\n',
             True, False)

    bad = [c for c in cases if not c[0]]
    for ok, name, detail in cases:
        print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else ' -> ' + '; '.join(detail)[:160]))
    print(('SELF-TEST PASS: %d cases' % len(cases)) if not bad else ('SELF-TEST FAIL: %d of %d' % (len(bad), len(cases))))
    return 1 if bad else 0


if __name__ == '__main__':
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if '--self-test' in sys.argv or '--selftest' in sys.argv:
        sys.exit(self_test())
    sys.exit(main([a for a in sys.argv[1:] if not a.startswith('-')]))
