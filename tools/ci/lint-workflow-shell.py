#!/usr/bin/env python3
"""A workflow step's shell must parse before the workflow is allowed to be green.

On 2026-12-13 an edit moved a flag off a generator line and left it after the closing `fi`:

    if [ "$gen_rc" != 0 ]; then ...; exit 0; fi --no-check-links

That is a bash syntax error, and bash exits 2 on one. Nothing in the tree could see it. actionlint parses
the workflow, not the shell inside it, so the step was well-formed YAML carrying an unparseable script;
the diff review saw one long line change; and the run died with "exit code 2" on a step whose log had
already printed COULD-NOT-MEASURE, so twenty minutes went into a router that had done nothing wrong.

The rule this enforces is the one that failure taught: every shell block a workflow invokes is parsed
before anything else is believed about it.

Exit codes follow the fleet contract: 0 every block parses, 1 a block does not, 3 could not measure
(no PyYAML, no workflows, or a scan that saw fewer blocks than it has ever seen - a check that looked at
nothing cannot pass).

Usage: tools/ci/lint-workflow-shell.py [--self-test] [--root DIR]
"""
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Measured 2026-12-13: 2365 bash blocks across the workflow tree. A scan that finds fewer than this is a
# broken scan, not a clean fleet, and a lint that has gone blind prints PASS forever.
FLOOR = 1500

# Shells that are not bash. A pwsh block judged by bash -n is a false red, and a false red teaches people
# to ignore the lint.
NOT_BASH = ('pwsh', 'powershell', 'cmd', 'python', 'node', 'sh -e {0}')


def shell_blocks(doc):
    """(label, script, shell) for every `run:` in one parsed workflow."""
    out = []
    jobs = doc.get('jobs') if isinstance(doc, dict) else None
    if not isinstance(jobs, dict):
        return out
    for job in jobs.values():
        if not isinstance(job, dict):
            continue
        steps = job.get('steps')
        if not isinstance(steps, list):
            continue
        for st in steps:
            if not isinstance(st, dict):
                continue
            run = st.get('run')
            if not isinstance(run, str) or not run.strip():
                continue
            out.append((str(st.get('name', '(unnamed step)'))[:60], run, str(st.get('shell', 'bash'))))
    return out


def run(root):
    try:
        import yaml
    except Exception as e:  # noqa: BLE001
        print(f'COULD-NOT-RUN: PyYAML is not importable here ({e}), so no workflow could be read. This is '
              'not a pass. The other workflow lints in tools/ci already require it.')
        return 3
    if subprocess.run(['bash', '--version'], capture_output=True).returncode != 0:
        print('COULD-NOT-RUN: bash is not on this machine, so no shell block could be parsed. Not a pass.')
        return 3
    wf_dir = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(wf_dir):
        print('COULD-NOT-RUN: there is no .github/workflows here, so this looked at nothing and cannot pass.')
        return 3
    files = sorted(f for f in os.listdir(wf_dir) if f.endswith(('.yml', '.yaml')))
    if not files:
        print('COULD-NOT-RUN: .github/workflows holds no workflow files, so this looked at nothing.')
        return 3

    checked = skipped = unreadable = 0
    bad = []
    tmp = tempfile.mkdtemp()
    for name in files:
        try:
            doc = yaml.safe_load(open(os.path.join(wf_dir, name), encoding='utf-8'))
        except Exception as e:  # noqa: BLE001
            unreadable += 1
            bad.append((name, '(whole file)', f'could not be read as YAML: {str(e)[:90]}'))
            continue
        for label, script, shell in shell_blocks(doc):
            if any(x in shell for x in NOT_BASH):
                skipped += 1
                continue
            checked += 1
            f = os.path.join(tmp, 'block.sh')
            with open(f, 'w', encoding='utf-8') as fh:
                fh.write(script + '\n')
            r = subprocess.run(['bash', '-n', f], capture_output=True, text=True)
            if r.returncode != 0:
                err = [l for l in r.stderr.strip().split('\n') if l.strip()]
                bad.append((name, label, err[-1] if err else 'bash -n failed with no message'))

    print(f'workflow shell: {checked} bash block(s) parsed, {skipped} in another shell skipped, '
          f'{unreadable} file(s) unreadable')
    if checked == 0 and skipped == 0:
        print('COULD-NOT-RUN: not one shell block was found, so this looked at nothing and cannot pass.')
        return 3
    # The floor is a property of the real tree, so it is not applied to a --root scan of a planted fixture.
    if os.path.abspath(root) == os.path.abspath(ROOT) and checked < FLOOR:
        print(f'COULD-NOT-RUN: only {checked} bash block(s) were found, under the {FLOOR} this scan has seen '
              'before. The extraction is what broke, so this says nothing about the fleet and is not a pass.')
        return 3
    if bad:
        print(f'FAIL: {len(bad)} shell block(s) a workflow runs do not parse, so those steps cannot run at all:')
        for name, label, err in bad:
            print(f'  {name} :: {label}\n      {err}')
        return 1
    print('PASS: every shell block a workflow runs parses. A step whose shell does not parse cannot be '
          'green, and no YAML or actionlint check can see this.')
    return 0


def self_test():
    d = tempfile.mkdtemp()
    wf = os.path.join(d, '.github', 'workflows')
    os.makedirs(wf)
    fails = 0

    def case(label, body, want):
        nonlocal fails
        open(os.path.join(wf, 'planted.yml'), 'w').write(body)
        r = subprocess.run([sys.executable, os.path.abspath(__file__), '--root', d],
                           capture_output=True, text=True)
        got = r.returncode
        if got == want:
            print(f'PASS self-test: {label} (exit {got})')
        else:
            print(f'SELF-TEST FAIL: {label} wanted exit {want}, got {got}: {r.stdout.strip()[-300:]}')
            fails += 1

    head = 'name: planted\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n'
    case('a good block passes', head + """      - name: fine
        run: |
          set -e
          if true; then echo yes; fi
          python3 - <<'PY'
          print("a heredoc whose terminator is at column 0")
          PY
""", 0)
    case('a flag after fi is refused', head + """      - name: a flag after fi
        run: |
          set -e
          if true; then echo yes; exit 0; fi --no-check-links
""", 1)
    case('an unterminated if is refused', head + """      - name: unterminated if
        run: |
          if [ -n "$X" ]; then
            echo here
""", 1)
    case('a pwsh block is not judged by bash', head + """      - name: powershell is not bash
        shell: pwsh
        run: |
          if ($x -eq 1) { Write-Host "}" }
""", 0)
    case('a file with no shell blocks cannot pass', head + """      - name: nothing to run
        uses: actions/checkout@v4
""", 3)

    print('selftest passed: 5 cases' if not fails else f'SELF-TEST FAILED: {fails} case(s)')
    return 0 if not fails else 1


if __name__ == '__main__':
    args = sys.argv[1:]
    if '--self-test' in args:
        sys.exit(self_test())
    root = args[args.index('--root') + 1] if '--root' in args else ROOT
    sys.exit(run(root))
