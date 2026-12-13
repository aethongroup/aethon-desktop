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
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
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


def offenders(gate_names):
    found = {}
    wf_dir = os.path.join(ROOT, '.github', 'workflows')
    for name in sorted(os.listdir(wf_dir)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        text = open(os.path.join(wf_dir, name), errors='replace').read()
        if ADAPTER in text:
            continue
        for g in gate_names:
            if re.search(r'tools/[a-z0-9-]+/' + re.escape(g) + r'\b', text):
                found[name] = g
                break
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
    print(f'gate adapter: {len(current)} workflow(s) run a gate without {ADAPTER}; {len(debt)} declared in the debt file; {len(gateset)} gate script(s) that can exit 3')

    new = sorted(set(current) - debt)
    stale = sorted(debt - set(current))
    bad = False
    if new:
        bad = True
        print(f'FAIL: {len(new)} workflow(s) run a gate without {ADAPTER} and are not in the debt file:')
        for n in new:
            print(f'  {n}  (runs {current[n]})')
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


if __name__ == '__main__':
    sys.exit(main())
