#!/usr/bin/env python3
"""A workflow that runs a gate must run it through gate-exit.sh.

The contract every gate in this repo follows is 0 pass, 1 fail, 3 could not measure. GitHub's runner
knows one thing: a non-zero exit is a red step. So a gate that honestly says "I could not see" arrives
as a failure and blames whatever ran it - on 2026-12-13 that was a 429 from the Worker's daily
allowance reading as a defect in the console, twice in one evening. tools/release/gate-exit.sh is the
one place that turns the three codes into a step conclusion.

This lint does not convert anything. It makes the debt visible and keeps it shrinking:

  * a workflow that runs a gate and is not in gates-without-adapter.txt fails the lint, so nothing new
    can be added without the adapter;
  * a workflow in that file that no longer needs to be there fails it too, so the debt cannot stay
    after it is paid, and cannot quietly grow back;
  * the count prints on every run, pass or fail, because a number that only appears when something is
    wrong is a number nobody watches.

What counts as a gate: a script under tools/release or tools/ci that can exit 3. That is the contract's
own marker, so the set is derived from the scripts rather than from a list somebody maintains.
"""
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEBT = os.path.join(ROOT, 'tools', 'ci', 'gates-without-adapter.txt')
if '--root' in sys.argv:
    ROOT = os.path.abspath(sys.argv[sys.argv.index('--root') + 1])
    DEBT = os.path.join(ROOT, 'tools', 'ci', 'gates-without-adapter.txt')
ADAPTER = 'gate-exit.sh'
EXIT3 = re.compile(r'exit\s+3|exit\(3\)|exitCode\s*=\s*3')


def gates():
    """Scripts that can say could-not-measure: the ones the adapter exists for."""
    out = set()
    # Every tools/ directory, not just release and ci: a gate lives where its lane keeps it, and the first
    # version of this lint scanned two of them and missed tools/android - which is how alhayat-pointer-watch
    # went red on a 429 without ever appearing in the debt. A definition that reads two folders is a
    # definition with a blind spot, and the blind spot is always where the next gate lands.
    tools_root = os.path.join(ROOT, 'tools')
    for d in sorted(os.listdir(tools_root)):
        p = os.path.join(tools_root, d)
        if not os.path.isdir(p):
            continue
        for name in os.listdir(p):
            if not name.endswith(('.mjs', '.sh', '.py')):
                continue
            try:
                text = open(os.path.join(p, name), errors='replace').read()
            except OSError:
                continue
            if EXIT3.search(text):
                out.add(name)
    return out


def steps_of(path):
    """(label, text) for every step in a workflow, as the text a person would read."""
    try:
        import yaml
    except Exception:  # noqa: BLE001
        return None
    try:
        doc = yaml.safe_load(open(path, encoding='utf-8', errors='replace'))
    except Exception:  # noqa: BLE001
        return None
    out = []
    jobs = doc.get('jobs') if isinstance(doc, dict) else None
    if not isinstance(jobs, dict):
        return out
    for job in jobs.values():
        if not isinstance(job, dict):
            continue
        for st in job.get('steps') or []:
            if not isinstance(st, dict):
                continue
            body = st.get('run')
            if not isinstance(body, str):
                body = ''
            # `uses:` steps are judged on the whole step: a reusable workflow call can carry the gate.
            text = body + '\n' + str(st.get('uses', '')) + '\n' + str(st.get('with', ''))
            out.append((str(st.get('name', '(unnamed step)'))[:60], text))
    return out


def offenders(gate_names):
    """workflow -> [(step, gate)] for every step that runs a gate without the adapter in that same step.

    Per step, not per file. The first version skipped a whole workflow if gate-exit.sh appeared anywhere
    in it, so a workflow with one converted step and nine raw ones left the debt file - the count fell
    without a gate being converted, which is the exact shape of a green nobody reads. Measured 2026-12-13:
    that rule would have taken hygiene-checks off the list while it still ran nine gates without it.
    """
    found = {}
    wf_dir = os.path.join(ROOT, '.github', 'workflows')
    for name in sorted(os.listdir(wf_dir)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        path = os.path.join(wf_dir, name)
        steps = steps_of(path)
        if steps is None:
            # No YAML reader, or a file it cannot parse: judge the whole file rather than skip it, because
            # a lint that cannot see a workflow must not quietly count it as converted.
            text = open(path, errors='replace').read()
            if ADAPTER in text:
                continue
            for g in gate_names:
                if re.search(r'tools/[a-z0-9-]+/' + re.escape(g) + r'\b', text):
                    found[name] = [('(unparsed file)', g)]
                    break
            continue
        bad = []
        for label, text in steps:
            if ADAPTER in text:
                continue
            for g in gate_names:
                if re.search(r'tools/[a-z0-9-]+/' + re.escape(g) + r'\b', text):
                    bad.append((label, g))
                    break
        if bad:
            found[name] = bad
    return found


def main():
    if not os.path.exists(DEBT):
        print(f'FAIL: {os.path.relpath(DEBT, ROOT)} is missing, so there is no record of which workflows still need the adapter')
        return 1
    debt = {line.strip() for line in open(DEBT) if line.strip() and not line.startswith('#')}
    gateset = gates()
    if not gateset:
        print('FAIL: no gate script was found at all, which means this lint is reading nothing and its green would mean nothing')
        return 1
    current = offenders(gateset)
    step_total = sum(len(v) for v in current.values())
    print(f'gate adapter: {len(current)} workflow(s) run a gate without {ADAPTER}, in {step_total} step(s); {len(debt)} declared in the debt file; {len(gateset)} gate script(s) that can exit 3')

    new = sorted(set(current) - debt)
    stale = sorted(debt - set(current))
    bad = False
    if new:
        bad = True
        print(f'FAIL: {len(new)} workflow(s) run a gate without {ADAPTER} and are not in the debt file:')
        for n in new:
            print(f'  {n}  (runs {current[n][0][1]} in "{current[n][0][0]}", {len(current[n])} step(s) in all)')
        print(f'  Either wrap the step: bash tools/release/{ADAPTER} "<what it grades>" "$rc" <log> - or, if this is deliberate debt for tonight, add the workflow name to {os.path.relpath(DEBT, ROOT)} and say why in the commit.')
    if stale:
        bad = True
        print(f'FAIL: {len(stale)} line(s) in the debt file no longer need to be there - the workflow calls the adapter now, or is gone:')
        for n in stale:
            print(f'  {n}')
        print(f'  Delete those lines. The file only shrinks; a name left behind makes the count a lie.')
    if bad:
        return 1
    print(f'PASS: no new workflow runs a gate without {ADAPTER}, and every line in the debt file is still owed')
    return 0


def self_test():
    """This lint is a gate too, and it had never been seen to fail on a planted offender.

    tools/ci/lint-fixture-coverage.py caught that on 2026-12-13: the file carried four refusals and no
    case at all. Each case below plants a tree and requires the exact verdict, including the per-step
    rule - one converted step does not convert a workflow that still runs a gate raw.
    """
    import shutil
    import tempfile

    fails = 0

    def tree(debt_lines, workflows, with_gate=True):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, 'tools', 'release'))
        os.makedirs(os.path.join(d, 'tools', 'ci'))
        os.makedirs(os.path.join(d, '.github', 'workflows'))
        if with_gate:
            with open(os.path.join(d, 'tools', 'release', 'fake-gate.sh'), 'w') as fh:
                fh.write('#!/usr/bin/env bash\nexit 3\n')
        with open(os.path.join(d, 'tools', 'ci', 'gates-without-adapter.txt'), 'w') as fh:
            fh.write(''.join(line + '\n' for line in debt_lines))
        for name, body in workflows.items():
            with open(os.path.join(d, '.github', 'workflows', name), 'w') as fh:
                fh.write(body)
        return d

    def case(label, want, debt_lines, workflows, with_gate=True):
        nonlocal fails
        d = tree(debt_lines, workflows, with_gate)
        r = subprocess.run([sys.executable, os.path.abspath(__file__), '--root', d],
                           capture_output=True, text=True)
        if r.returncode == want:
            print(f'PASS self-test: {label} (exit {r.returncode})')
        else:
            print(f'SELF-TEST FAIL: {label} wanted exit {want}, got {r.returncode}: {r.stdout.strip()[-300:]}')
            fails += 1
        shutil.rmtree(d, ignore_errors=True)

    head = 'name: planted\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n'
    raw = head + '      - name: raw\n        run: bash tools/release/fake-gate.sh\n'
    wrapped = head + ('      - name: wrapped\n        run: |\n          rc=0\n'
                      '          bash tools/release/fake-gate.sh || rc=$?\n'
                      '          bash tools/release/gate-exit.sh "the fake gate" "$rc" /tmp/log\n')

    case('an undeclared offender fails', 1, [], {'a.yml': raw})
    case('a declared offender passes', 0, ['a.yml'], {'a.yml': raw})
    case('a declared line that is converted is stale', 1, ['b.yml'], {'b.yml': wrapped})
    # The hole this lint had: one converted step used to mark the whole workflow converted.
    mixed = head + ('      - name: wrapped\n        run: |\n          rc=0\n'
                    '          bash tools/release/fake-gate.sh || rc=$?\n'
                    '          bash tools/release/gate-exit.sh "the fake gate" "$rc" /tmp/log\n'
                    '      - name: raw\n        run: bash tools/release/fake-gate.sh\n')
    case('one converted step does not convert the workflow', 1, [], {'c.yml': mixed})
    # A lint that found no gate script has read nothing, and its green would mean nothing.
    case('a tree with no gate script at all cannot pass', 1, [], {'d.yml': head + '      - name: nothing\n        run: echo hi\n'}, with_gate=False)

    print('selftest passed: 5 cases' if not fails else f'SELF-TEST FAILED: {fails} case(s)')
    return 0 if not fails else 1


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
