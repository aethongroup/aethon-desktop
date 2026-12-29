#!/usr/bin/env python3
"""A step that prints COULD-NOT-RUN must fail the run it is in.

COULD-NOT-RUN means the measurement did not happen. A run whose measurement did
not happen has not concluded anything, so it may not conclude success. On
2026-12-26 alhayat-room-files-column-frame.yml printed "COULD-NOT-RUN: the tree
could not be read", photographed the sign-in screen, and concluded SUCCESS; the
frame sat in the record as a picture of the room's files column until
2026-12-29. This check is the rule that run needed.

The shape to copy when a step reports a verdict it did not itself measure is
alhayat-glass.yml: it reads GLASS_EXIT and has a separate arm for "the run's own
exit code was not read". A verdict that cannot say where it came from is not a
verdict - and naming a FILE is not naming a source, because a file can be written
by any of three steps.

Three kinds of finding, in the order they are reported:

  exit-zero   the COULD-NOT-RUN branch ends in `exit 0` - it says "unmeasured"
              and then says "fine". The worst of the three, because it is
              deliberate: somebody wrote the exit. A call to
              tools/ci/could-not-run.sh counts as a branch here too, and it is
              an exit-zero finding only when its exit is discarded on the same
              line (`could_not_run "..." || true`).
  no-exit     the branch reaches no non-zero exit at all, so the step falls
              through to whatever the next command returns.
  unnamed     a verdict-style step (a step whose name reports a conclusion)
              prints COULD-NOT-RUN without naming the step whose exit it is
              reporting. A verdict that echoes nothing is not a verdict.

"Same statement" is read mechanically: the printing line and the three lines
after it. That window is generous in one direction and stingy in the other - a
branch that exits inside a `case` arm more than three lines down reads as
no-exit, and a branch that exits for an unrelated reason three lines down reads
as covered. Both errors are reported rather than hidden, because this check's
job is to be re-read, not to be trusted blind.

A FOURTH CLASS THIS CHECK CANNOT SEE, and it must not be mistaken for a clean tree
when the three rules are at zero: A STEP CAN BE RIGHT AND THE WRAPPER CAN EAT IT.
apk-in-app-update.yml records it - run 48986895847, 2026-12-12: the script said
COULD-NOT-RUN and exited 3, and the job went green, because the emulator action does
not pass on the exit code of the script it runs. The exit is there, it is correct,
and something above it swallowed it. No static read of the file can see that. The
detectors are a run whose log shows the script's exit and the job's conclusion
disagreeing, and a step id read through ${{ steps.<id>.outcome }} - which is why the
id on that emulator step is not decoration, it is the only read-out of the real
outcome through an action that does not propagate it.

A rule is wired when it has ZERO findings and its plant is in the record. Wiring at
one finding means either a baseline entry or a false green, and neither is worth the
green.

All three rules have been seen to fire on a real workflow file, not only in the
self-test. Rule three had to be repaired first: as written it anchored on `name:`
and compared against a step name that already had the prefix stripped, and it
matched step names against job names, so it reported unnamed=0 on the whole tree -
which is not a clean tree, it is a rule that could not fire. Found by planting a
verdict step that names nothing in alhayat-bidi-ime.yml and watching the run stay
green. --explain prints the window it
used for every finding so a reader can disagree with it.

Usage:
  could-not-run-exits.py [--root .] [--explain] [--self-test]
Exit: 0 clean, 1 findings, 3 could not read the tree.
"""
import argparse, os, re, sys

NONZERO = re.compile(r'(?:^|[;&|(\s])(?:exit|return)\s+([1-9][0-9]*)\b')
EXITZERO = re.compile(r'(?:^|[;&|(\s])exit\s+0\b')
# THE BRANCH HAS TWO SHAPES, AND THIS CHECK MUST SEE BOTH. A branch can print the
# sentence itself, or it can call tools/ci/could-not-run.sh, which prints it and
# exits 3. Only the first shape carries the literal string, so a tree that moves its
# branches into the helper would report a falling count without one branch being
# fixed - a number that came from the guard going blind, not from the work.
# A helper call exits 3 by construction, so it is clean unless its exit is thrown
# away on the same line (`|| true`), which is the one way it can still go green.
HELPER = re.compile(r'\bcould_not_run(?:_soft)?\s+["\']')
DISCARDED = re.compile(r'\|\|\s*(?:true\b|:\s*(?:$|[;&)])|exit\s+0\b)')
# The step name as read_steps returns it, with the `name:` prefix already gone.
# The first version anchored on `name:` and so could never match a real step - the
# rule reported unnamed=0 on the whole tree, which is not a clean tree, it is a
# rule that could not fire (found 2026-12-29 by planting a verdict step that names
# nothing in a real workflow and watching it stay green).
VERDICT_NAME = re.compile(r'(verdict|what the app said|what this run is evidence of|against the live)', re.I)


def read_steps(path):
    """Yield (step_name, [(lineno, text), ...]) for each step's run body.

    Text scan rather than YAML: a workflow that will not parse is exactly the
    tree this check must not fall over on, and the share of YAML we need is
    small - the last `name:` seen above a `run: |` block owns it.
    """
    lines = open(path, encoding='utf-8', errors='replace').read().splitlines()
    step_name, body, run_indent = '', [], None
    for i, line in enumerate(lines, 1):
        stripped = line.strip()
        indent = len(line) - len(line.lstrip())
        if run_indent is not None:
            if stripped and indent <= run_indent:
                yield step_name, body
                step_name, body, run_indent = '', [], None
            else:
                body.append((i, line))
                continue
        if re.match(r'^\s*-\s', line):
            # A new list item is a new step: the previous step's name must not leak
            # into a step that has none. Without this, a step with only `run:` was
            # reported under the name of the step above it - or, before the `- ` was
            # allowed for, under its JOB's name, which is how the unnamed rule came
            # to report a job title as a verdict step.
            step_name = ''
        if re.match(r'^\s*run:\s*[|>]', line):
            run_indent = indent
            continue
        m = re.match(r'^\s*(?:-\s*)?name:\s*(.+?)\s*$', line)
        if m:
            step_name = m.group(1).strip('"\'')
    if run_indent is not None:
        yield step_name, body


def findings_for(body, step_name):
    out = []
    for idx, (lineno, line) in enumerate(body):
        helper = HELPER.search(line)
        if 'COULD-NOT-RUN' not in line and not helper:
            continue
        if line.strip().startswith('#'):
            continue  # a comment about the rule is not a branch of it
        window = [t for _, t in body[idx:idx + 4]]
        joined = '\n'.join(window)
        if helper:
            kind = 'exit-zero' if DISCARDED.search(line) else 'ok'
        elif EXITZERO.search(joined) and not NONZERO.search(joined):
            kind = 'exit-zero'
        elif NONZERO.search(joined):
            kind = 'ok'
        else:
            kind = 'no-exit'
        if kind == 'ok' and VERDICT_NAME.search(step_name or ''):
            # A verdict must name the STEP whose exit it reports, not a path: a file can be
            # written by any of three steps and a reader cannot tell which. Searching the whole
            # step body, not the window, because the naming is usually above the print.
            whole = '\n'.join(t for _, t in body)
            if not re.search(r'steps\.[\w-]+\.(outcome|conclusion)', whole):
                kind = 'unnamed'
        if kind != 'ok':
            out.append((lineno, kind, (step_name or '(unnamed step)'), line.strip(), joined))
    return out


def uses_translator(path):
    """Does this file call the fleet's single exit translator, tools/release/gate-exit.sh?

    Two faults look identical in a count and are fixed differently. A file that never calls
    gate-exit.sh has never had the contract applied to it: the branch is a gap. A file that calls
    it and then hand-writes `exit 0` on a COULD-NOT-RUN has bypassed a contract it already knows:
    the branch is a bypass. gate-exit.sh's own header names the second as the repair it forbids
    ("copy this script into a local path and edit the branch").
    """
    return 'gate-exit.sh' in open(path, encoding='utf-8', errors='replace').read()


def run(root, explain, only=None, triage=False):
    wf = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(wf):
        print(f'COULD-NOT-RUN: no .github/workflows under {root}', file=sys.stderr)
        return 3
    files = sorted(f for f in os.listdir(wf) if f.endswith(('.yml', '.yaml')))
    if not files:
        print(f'COULD-NOT-RUN: {wf} holds no workflow files', file=sys.stderr)
        return 3
    found, steps, branches = [], 0, 0
    translator = {}
    for name in files:
        path = os.path.join(wf, name)
        translator[name] = uses_translator(path)
        for step_name, body in read_steps(path):
            steps += 1
            branches += sum(1 for _, t in body
                            if ('COULD-NOT-RUN' in t or HELPER.search(t))
                            and not t.strip().startswith('#'))
            for lineno, kind, sname, text, window in findings_for(body, step_name):
                if only and kind != only:
                    continue
                found.append((name, lineno, kind, sname, text, window))
    print(f'could-not-run-exits: {len(files)} workflow files, {steps} run steps, {branches} COULD-NOT-RUN branches')
    if triage:
        gap = bypass = 0
        for name, lineno, kind, sname, text, window in found:
            if kind != 'exit-zero':
                continue
            where = 'bypass' if translator.get(name) else 'gap'
            gap += where == 'gap'
            bypass += where == 'bypass'
            print(f'{where:6s} {name}:{lineno}: [{sname}] {text[:150]}')
        print(f'triage: exit-zero={gap + bypass} of which gap (the file never calls gate-exit.sh)={gap}, bypass (it does, and this branch ignores it)={bypass}')
    for name, lineno, kind, sname, text, window in found:
        print(f'{name}:{lineno}: {kind}: [{sname}] {text[:120]}')
        if explain:
            print('    window: ' + window.replace('\n', '\n            '))
    by_kind = {}
    for _, _, kind, _, _, _ in found:
        by_kind[kind] = by_kind.get(kind, 0) + 1
    print('findings: ' + ', '.join(f'{k}={v}' for k, v in sorted(by_kind.items())) if found else 'findings: none')
    return 1 if found else 0


SELFTEST_CASES = [
    ('exit-zero is a finding', 'name: The verdict\n  run: |\n    echo "COULD-NOT-RUN: unmeasured"\n    exit 0\n', 'exit-zero'),
    ('no exit is a finding', 'name: Collect\n  run: |\n    echo "COULD-NOT-RUN: no logcat" > f\n', 'no-exit'),
    ('non-zero exit is clean', 'name: Collect\n  run: |\n    [ -s f ] || { echo "COULD-NOT-RUN: empty"; exit 3; }\n', None),
    ('a comment is not a branch', 'name: Doc\n  run: |\n    # COULD-NOT-RUN used to be printed here\n    echo hi\n', None),
    ('a verdict that names its source step is clean',
     'name: The verdict, in a word\n  run: |\n    if [ "${{ steps.measure.outcome }}" != success ]; then\n      echo "COULD-NOT-RUN: the measure step did not conclude"; exit 3\n    fi\n', None),
    ('a verdict that names nothing is a finding',
     'name: The verdict, in a word the caller can read\n  run: |\n    echo "COULD-NOT-RUN: no verdict written"\n', 'no-exit'),
    ('a helper call is a branch, and it exits 3',
     'name: Collect\n  run: |\n    . tools/ci/could-not-run.sh\n    could_not_run "the log was never written"\n', None),
    ('a helper call whose exit is discarded is an exit-zero finding',
     'name: Collect\n  run: |\n    could_not_run "the log was never written" || true\n', 'exit-zero'),
    ('a python variable named could_not_run is not a branch',
     'name: Collect\n  run: |\n    could_not_run_early = True\n    print(could_not_run_early)\n', None),
]


def self_test():
    bad = 0
    for label, text, want in SELFTEST_CASES:
        body = [(i + 1, l) for i, l in enumerate(text.splitlines())]
        name = text.splitlines()[0]
        got = findings_for(body, name)
        got_kind = got[0][1] if got else None
        ok = got_kind == want
        print(f'{"ok  " if ok else "FAIL"} {label}: want {want}, got {got_kind}')
        bad += 0 if ok else 1
    print(f'self-test: {len(SELFTEST_CASES) - bad}/{len(SELFTEST_CASES)}')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--explain', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--triage', action='store_true',
                    help='for each exit-zero branch, say whether its file calls gate-exit.sh at all: '
                         'gap (never) or bypass (it does, and this branch ignores it). Two faults that '
                         'look alike in a count and are fixed differently.')
    ap.add_argument('--only', choices=['exit-zero', 'no-exit', 'unnamed'],
                    help='report one kind of finding, so a rule can be wired on its own '
                         'while the others are still being cleared. The full run is the default.')
    a = ap.parse_args()
    return self_test() if a.self_test else run(a.root, a.explain, a.only, a.triage)


if __name__ == '__main__':
    sys.exit(main())
