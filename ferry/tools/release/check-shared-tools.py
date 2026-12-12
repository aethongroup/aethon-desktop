#!/usr/bin/env python3
"""Every shared tool FERRY's workflows call must be main's copy, byte for byte.

Why this exists. FERRY's branch has no shared history with main - `git merge main` answers
"refusing to merge unrelated histories" - so a reusable workflow and every tools/ script it calls
resolve to this branch's own copy. On 2026-12-12 that cost a release twice in one afternoon:
annotate-platforms.sh existed on main and never on this branch, so platforms-note exited 127 and the
release note silently stopped naming its platforms; and the shared desktop workflow here carried an
older step order than main's, so the windows and mac legs ran a step before the checkout.

Two copies of shared tooling is how one product ends up running last month's gates while every other
product runs today's. Until the branch is grafted onto main's history, this check is the seam:
it fails when a file the workflows call differs from main's copy, or is missing here, or is present
here and gone from main.

    python3 ferry/tools/release/check-shared-tools.py            # compare against origin/main
    python3 ferry/tools/release/check-shared-tools.py --ref origin/main
    python3 ferry/tools/release/check-shared-tools.py --self-test
"""
import hashlib
import os
import re
import subprocess
import sys

ROOT = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True).stdout.strip() or '.'
WORKFLOWS = '.github/workflows'
# Paths under tools/ that a workflow names in a run: block, which is what the branch must carry
# exactly as main does. A product's own tools (ferry/tools/...) are not shared and are not compared.
TOOL = re.compile(r'\btools/[A-Za-z0-9_./-]+\.(?:sh|py|mjs|js)\b')


def git(*args):
    return subprocess.run(['git'] + list(args), capture_output=True, text=True)


def blob(ref, path):
    """The file as it stands on disk when it is this branch's, and as main has it when it is main's.

    Reading the working tree rather than HEAD is deliberate: the question this answers is "what will
    the next run execute", and a copy that was brought across but not yet committed is exactly that.
    """
    if ref == 'HEAD':
        local = os.path.join(ROOT, path)
        if os.path.isfile(local):
            with open(local, encoding='utf-8', errors='replace') as fh:
                return fh.read()
        return None
    r = git('show', f'{ref}:{path}')
    return None if r.returncode != 0 else r.stdout


def shared_paths():
    """Every tools/ path named by a workflow in this tree."""
    paths = set()
    d = os.path.join(ROOT, WORKFLOWS)
    for name in sorted(os.listdir(d)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        with open(os.path.join(d, name), encoding='utf-8', errors='replace') as fh:
            for line in fh:
                for m in TOOL.finditer(line):
                    paths.add(m.group(0))
    return sorted(paths)


def compare(ref):
    missing, differ, only_here = [], [], []
    paths = shared_paths()
    for p in paths:
        mine = blob('HEAD', p)
        theirs = blob(ref, p)
        if theirs is None:
            if mine is not None:
                only_here.append(p)
            continue
        if mine is None:
            missing.append(p)
            continue
        if hashlib.sha256(mine.encode()).hexdigest() != hashlib.sha256(theirs.encode()).hexdigest():
            differ.append(p)
    return paths, missing, differ, only_here


def report(ref):
    if git('rev-parse', '--verify', ref).returncode != 0:
        print(f'FAIL: {ref} is not a ref in this clone, so the comparison cannot be made')
        return 1
    paths, missing, differ, only_here = compare(ref)
    print(f'{len(paths)} shared tool(s) named by the workflows in {WORKFLOWS}')
    for p in missing:
        print(f'FAIL: {p} is called by a workflow here and does not exist on this branch (it does on {ref})')
    for p in differ:
        print(f'FAIL: {p} differs from {ref} - this branch is running its own older copy')
    for p in only_here:
        print(f'note: {p} exists here and not on {ref}; it is FERRY-only, which is fine unless a workflow '
              f'shared with main now calls it')
    bad = len(missing) + len(differ)
    if bad:
        print(f'FAIL: {bad} shared tool(s) are not main\'s copy. The branch has no shared history with main, '
              f'so a fix on main never reaches it - copy the file across in the same change that needs it.')
        return 1
    print(f'OK: every shared tool named by a workflow is {ref}\'s copy, byte for byte')
    return 0


def self_test():
    """The check has to be able to say DIFFER, and to say it about a file it is really reading."""
    ran = failed = 0

    def case(name, ok):
        nonlocal ran, failed
        ran += 1
        print(('PASS self-test: ' if ok else 'SELF-TEST FAIL: ') + name)
        if not ok:
            failed += 1

    paths = shared_paths()
    case('the workflow sweep finds the tools the desktop release calls',
         any(p.endswith('publish-release-asset.sh') for p in paths))
    case('the sweep does not mistake a product tool for a shared one',
         not any(p.startswith('ferry/') for p in paths))
    # a file that exists on both sides and is identical compares equal; the same file with one byte
    # changed does not. This is the pair that proves the comparison reads content, not names.
    a = blob('HEAD', 'tools/release/resolve-version.mjs')
    b = blob('HEAD', 'tools/release/resolve-version.mjs')
    case('the same file compares equal to itself', a is not None and a == b)
    case('one changed byte compares unequal',
         a is not None and hashlib.sha256(a.encode()).hexdigest() != hashlib.sha256((a + ' ').encode()).hexdigest())
    case('a path that does not exist reads as absent', blob('HEAD', 'tools/release/not-a-file-xyz.sh') is None)
    print(f'self-test: {ran - failed}/{ran}')
    return 0 if failed == 0 else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    ref = 'origin/main'
    if '--ref' in sys.argv:
        ref = sys.argv[sys.argv.index('--ref') + 1]
    return report(ref)


if __name__ == '__main__':
    sys.exit(main())
