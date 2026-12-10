#!/usr/bin/env python3
"""Fail when a commit changes a gate script that nothing a workflow runs can reach.

Why this exists. On 10 Dec commit f5555c0e was titled "the gate reads a moving window: bounded idle
wait, photograph fallback, and a probe that names what draws". It added stash-android-gate/1-run.sh and
stash-android-gate/2-share-twice.sh - 1,716 lines - and touched neither run.sh nor share-twice.sh, which
are the files the workflow runs. The fixes were real, they were reviewed, they were committed, and they
had never executed once: every STASH gate run since was the older code, and the commit message said
otherwise. The same shape appeared in the downloader's install loop, reported as a fix and never run.

A commit message is a claim; the file a workflow names is the fact. So this asks the cheap question the
message cannot, about the files the commit touched and no others: can a workflow reach this file?

Reachability. Start at the workflows (.github/workflows/*.yml and every action.yml), and take every
script name those files mention. Each script that is reached is then read the same way, so a library
sourced by a gate is reached through the gate. Repeat until nothing new is reached. A changed script
outside that closure is one that only ever ran by hand, in someone's terminal, and the commit that
changed it cannot be a behaviour change in CI.

The scope is gate directories - a path with a `gate` component, such as stash-android-gate/,
almahdy-android-src/gate/ or tools/release/gate/. That is where the defect was, and it is where a script
that never runs is a gate that is not a gate. Hand-run tooling elsewhere in the repository is deliberately
not judged: it is not trying to be CI.

Only changed files are judged, so the gate directories' existing hand-run helpers are not debt this check
has to carry. tools/ci/orphan-scripts.json lists the exceptions: a changed script that is deliberately not
run by a workflow, with the reason beside it. The list may only shrink - an entry whose path is no
longer reported must be deleted, and this check fails until it is.

Usage:
  python3 tools/ci/lint-orphan-scripts.py --base <ref>   # judge the scripts changed since <ref>
  python3 tools/ci/lint-orphan-scripts.py --all          # print every script a workflow cannot reach
  python3 tools/ci/lint-orphan-scripts.py --self-test    # prove the check still catches a planted case
"""
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RATCHET = os.path.join(HERE, 'orphan-scripts.json')

SCRIPT_EXT = ('.sh', '.bash', '.mjs', '.js', '.py')
SKIP_DIRS = {'node_modules', '.git', 'fixtures', 'workflows-archive', 'dist', 'build', 'coverage',
             '.next', 'vendor', 'zip-extras'}
SKIP_PREFIXES = ('cortex-recovered-',)
NAME_RE = re.compile(r'[A-Za-z0-9_.\-/]+\.(?:sh|bash|mjs|js|py)\b')
# A gate directory: any path component with "gate" in it, which covers stash-android-gate/, */gate/ and
# tools/release/gate/. Outside these, a script that nothing runs is tooling, not a gate.
GATE_RE = re.compile(r'(^|/)[^/]*gate[^/]*/')


def _walk(root):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith(SKIP_PREFIXES))
        for name in sorted(filenames):
            yield os.path.join(dirpath, name)


def _read(path):
    try:
        with open(path, 'r', encoding='utf-8', errors='replace') as fh:
            return fh.read()
    except OSError:
        return ''


def _by_basename(root):
    out = {}
    for path in _walk(root):
        if path.endswith(SCRIPT_EXT):
            rel = os.path.relpath(path, root)
            out.setdefault(os.path.basename(rel), []).append(rel)
    return out


def workflow_files(root):
    out = []
    for path in _walk(os.path.join(root, '.github')):
        if path.endswith(('.yml', '.yaml')):
            out.append(path)
    return out


def reachable(root):
    """Every script a workflow can reach, following names from one script into the next."""
    index = _by_basename(root)
    seen = set()
    queue = []
    for wf in workflow_files(root):
        for m in NAME_RE.findall(_read(wf)):
            for rel in index.get(os.path.basename(m), []):
                if rel not in seen:
                    seen.add(rel)
                    queue.append(rel)
    while queue:
        rel = queue.pop()
        for m in NAME_RE.findall(_read(os.path.join(root, rel))):
            for other in index.get(os.path.basename(m), []):
                if other not in seen:
                    seen.add(other)
                    queue.append(other)
    return seen, index


def changed_scripts(base, root):
    out = []
    for cmd in (['git', 'diff', '--name-only', '--diff-filter=ACMR', base, 'HEAD'],
                ['git', 'diff', '--name-only', '--diff-filter=ACMR', base]):
        try:
            r = subprocess.run(cmd, cwd=root, capture_output=True, text=True)
        except OSError:
            return []
        if r.returncode == 0:
            out = [p for p in r.stdout.split() if p.endswith(SCRIPT_EXT)]
            if out:
                break
    return sorted(set(out))


def load_ratchet():
    if not os.path.exists(RATCHET):
        return {}
    try:
        with open(RATCHET, 'r', encoding='utf-8') as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def judge(root, base=None, every=False):
    seen, index = reachable(root)
    in_scope = sorted(p for rels in index.values() for p in rels if GATE_RE.search(p))
    if every:
        return [p for p in in_scope if p not in seen], set(), []
    if not base:
        return [], set(), []
    frozen = load_ratchet()
    changed = changed_scripts(base, root)
    unreached = [p for p in changed if p not in seen and GATE_RE.search(p)
                 and os.path.exists(os.path.join(root, p))]
    new = [p for p in unreached if p not in frozen]
    stale = sorted(p for p in frozen if p not in unreached and p in changed)
    return unreached, set(new), stale


def self_test():
    ok = True
    with tempfile.TemporaryDirectory() as tmp:
        wf = os.path.join(tmp, '.github', 'workflows')
        gate = os.path.join(tmp, 'gate')
        os.makedirs(wf)
        os.makedirs(gate)
        files = {
            '.github/workflows/run.yml': 'steps:\n  - run: bash gate/real.sh\n',
            'gate/real.sh': 'echo real\n. "$(dirname "$0")/lib.sh"\n',
            'gate/lib.sh': 'echo library\n',
            'gate/orphan.sh': 'echo nobody runs me\n',
        }
        for rel, body in files.items():
            with open(os.path.join(tmp, rel), 'w', encoding='utf-8') as fh:
                fh.write(body)
        seen, _ = reachable(tmp)
        if 'gate/real.sh' not in seen:
            print('SELF-TEST FAILED: a script the workflow names was not reached')
            ok = False
        if 'gate/lib.sh' not in seen:
            print('SELF-TEST FAILED: a library sourced by a reached script was not reached through it')
            ok = False
        if 'gate/orphan.sh' in seen:
            print('SELF-TEST FAILED: a script nothing names was reported as reachable')
            ok = False
        with open(os.path.join(tmp, 'notes.md'), 'w', encoding='utf-8') as fh:
            fh.write('the gate runs gate/doc-only.sh\n')
        with open(os.path.join(tmp, 'gate', 'doc-only.sh'), 'w', encoding='utf-8') as fh:
            fh.write('echo only a doc names me\n')
        seen, _ = reachable(tmp)
        if 'gate/doc-only.sh' in seen:
            print('SELF-TEST FAILED: a Markdown mention counted as a runner')
            ok = False
        if ok:
            print('SELF-TEST ok: a workflow-named script is reached, a library is reached through the '
                  'script that sources it, an unreferenced script is not reached, and a doc is not a runner')
    return 0 if ok else 1


def main():
    args = sys.argv[1:]
    if '--self-test' in args:
        return self_test()
    if '--all' in args:
        unreached, _, _ = judge(ROOT, every=True)
        for p in unreached:
            print(p)
        print(f'orphan-scripts: {len(unreached)} gate script(s) no workflow can reach')
        return 0
    base = None
    if '--base' in args:
        i = args.index('--base')
        if i + 1 >= len(args):
            print('orphan-scripts: --base needs a ref', file=sys.stderr)
            return 2
        base = args[i + 1]
    if not base:
        print('orphan-scripts: give --base <ref>, --all or --self-test', file=sys.stderr)
        return 2

    unreached, new, stale = judge(ROOT, base=base)
    for p in unreached:
        if p in new:
            print(f'FINDING {p}: this commit changed it, and nothing a workflow runs names it - so no CI '
                  f'run can execute this change. Wire it into the workflow that should run it, or delete it, '
                  f'or add it to {os.path.relpath(RATCHET, ROOT)} with the reason it is run by hand.')
        else:
            print(f'NOTE {p}: changed by this commit and not reachable from a workflow (frozen, run by hand)')
    for p in stale:
        print(f'NOTE {p}: in the ratchet and no longer reported - delete its entry, the list only shrinks')
    print(f'orphan-scripts: {len(unreached)} changed gate script(s) no workflow can reach, '
          f'{len(new)} new finding(s), {len(stale)} stale entry(ies).')
    return 1 if new or stale else 0


if __name__ == '__main__':
    sys.exit(main())
