#!/usr/bin/env python3
"""Which scripts the tree actually calls, for the record's `runs` bucket to be measured against.

WHY THIS EXISTS. tools/ci/selftest-suites.json declares a script in `runs` when the record says the
runner executes it. That is a declaration, and tonight's whole lesson is that a declaration outranks
live state until somebody measures it: the record said 367 scripts run while 272 scripts in the tree
were in no bucket at all. This finds the call sites, so a script the record declares can be compared
with the tree that is supposed to call it - and the answer goes into a NAMED bucket the check prints,
not into silence.

THE RULE, and it is deliberately mechanical:
  - an invocation line is a line in a workflow, shell script, python, node file or package.json that is
    not a comment and not a doc line;
  - a path is called when it appears in one of those lines, or its file name does, or it matches a glob
    that appears in one of them (`for t in tools/release/datum-dl-worker/*.test.mjs` is a call site for
    every file that glob matches - a tool that missed that would call four called tests uncalled);
  - the record itself and documentation files are not call sites: a name in a sentence is not a call.
What this cannot see, said here rather than discovered later: a script invoked through a variable, a
path built at run time, or a call in another repository. Those read as not called, which is why the
bucket is PRINTED and counted rather than used to delete a declaration.

Usage:
  python3 tools/ci/selftest-suites-calls.py --paths tools/a.sh tools/b.py   # what each one's call site is
  python3 tools/ci/selftest-suites-calls.py --record                        # the record's runs, bucketed
  python3 tools/ci/selftest-suites-calls.py --self-test
Exit: 0 always unless the tree cannot be read (3). This tool reports; the check decides.
"""
import argparse
import fnmatch
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RECORD = os.path.join(ROOT, 'tools', 'ci', 'selftest-suites.json')
SKIP_DIRS = {'.git', 'node_modules', 'dist', 'build', '__pycache__', '.trees'}
SUFFIXES = ('.yml', '.yaml', '.sh', '.py', '.mjs', '.js', '.json')
TOKEN = re.compile(r"[A-Za-z0-9_./*?\[\]-]+\.(?:sh|py|mjs|js)\b")
COMMENT_STARTS = ('#', '//', '*', '/*', '<!--')
# A line whose first character is a quote is a string in a fixture or a doc string, not a call:
# tools/ci/lint-referenced-paths-exist.py carries '          bash tools/release/*.sh\\n' as an
# example of a line to look at, and reading it as a call site called every script in that folder.
QUOTED_STARTS = ("'", '"', '`')


def _workflow_run_lines(path):
    """The `run:` bodies of a workflow, and nothing else.

    A workflow also contains `on: push: paths: ['tools/release/*.mjs']`, which looks exactly like a call
    site and calls nothing. Measured 2026-12-29: reading the file as text made `tools/release/*.mjs` a
    call site for every node script in that directory and turned 7 uncalled declarations into 0 - the
    filter was calling the scripts. So the workflows are parsed and only their run bodies count.
    """
    import yaml
    try:
        doc = yaml.safe_load(open(path, encoding='utf-8', errors='replace'))
    except Exception:
        return []
    out = []
    for job in ((doc or {}).get('jobs') or {}).values():
        for step in (job or {}).get('steps') or []:
            body = (step or {}).get('run')
            if isinstance(body, str):
                out.extend(body.splitlines())
    return out


def invocation_lines(root):
    """(line, where) for every line that could be a call: a workflow run body, or a script line that is
    not a comment. This record and markdown are never call sites: a name in a sentence is not a call."""
    out = []
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            p = os.path.join(base, f)
            rel = os.path.relpath(p, root).replace(os.sep, '/')
            if rel == 'tools/ci/selftest-suites.json' or f.endswith('.md'):
                continue
            if f.endswith(('.yml', '.yaml')):
                for line in _workflow_run_lines(p):
                    s = line.strip()
                    if s and not s.startswith(COMMENT_STARTS):
                        out.append((s, rel))
                continue
            if not f.endswith(SUFFIXES):
                continue
            try:
                text = open(p, encoding='utf-8', errors='replace').read()
            except Exception:
                continue
            if f == 'package.json':
                try:
                    for name, cmd in (json.loads(text).get('scripts') or {}).items():
                        if isinstance(cmd, str):
                            out.append((cmd, rel + ' scripts.' + name))
                except Exception:
                    pass
                continue
            for line in text.splitlines():
                s = line.strip()
                if not s or s.startswith(COMMENT_STARTS) or s.startswith(QUOTED_STARTS):
                    continue
                out.append((s, rel))
    return out


def index(lines):
    """(literal tokens, globs). A token is a call site only if it looks like a path in this tree."""
    literal, globs = set(), set()
    for s, _where in lines:
        if s.startswith(COMMENT_STARTS):
            continue  # a name in a comment is not a call site, whoever calls this
        if s.startswith('git '):
            continue  # git plumbing LISTS files: `git ls-files 'tools/release/*.mjs'` runs none of them
        for tok in TOKEN.findall(s):
            if '*' in tok or '?' in tok or '[' in tok:
                # A GLOB IS A CALL SITE ONLY WHEN IT NAMES A DIRECTORY. `*.py` matches every python
                # file in the tree and would call them all; `tools/release/x/*.test.mjs` names a place
                # and calls what lives there. The first literal component is what makes it a place.
                head = tok.split('*')[0].split('?')[0].split('[')[0]
                if not ('/' in tok and not tok.startswith(('*', '/')) and '/' in head):
                    continue
                # AND THE LINE HAS TO RUN SOMETHING. A glob is a call site when an interpreter is named on
                # the same line - `for t in tools/x/*.test.mjs; do node "$t"; done` runs them, and
                # `for pat in ('tools/**/*.sh', ...)` in tools/ci/lint-fixture-coverage.py enumerates
                # patterns, and `git ls-files 'tools/release/*.mjs'` lists files. Measured 2026-12-29: both
                # of those read as call sites and turned 7 uncalled declarations into 0.
                if not re.search(r'(^|[\s;&|(])(bash|sh|node|python3?|\.\/)\s', s):
                    continue
                if re.search(r'\bin\s*\(', s):
                    continue  # `for pat in ('tools/**/*.sh', ...)` enumerates patterns and runs nothing
                globs.add(tok)
            literal.add(tok)
            literal.add(os.path.basename(tok))
    return literal, globs


def called(path, literal, globs):
    """(is it called, what called it)."""
    base = os.path.basename(path)
    if path in literal or base in literal:
        return True, path if path in literal else base
    for g in globs:
        if fnmatch.fnmatch(path, g) or fnmatch.fnmatch(base, g):
            return True, g
    return False, ''


def bucket(paths, root=ROOT):
    """(called, not_called) for a list of tree-relative paths."""
    lines = invocation_lines(root)
    literal, globs = index(lines)
    yes, no = [], []
    for p in paths:
        ok, how = called(p, literal, globs)
        (yes if ok else no).append((p, how))
    return yes, no


def self_test():
    """A tree built for the purpose: one called, one globbed, one in a comment, one called by nothing."""
    import shutil
    import tempfile
    bad = 0
    root = tempfile.mkdtemp()
    try:
        os.makedirs(os.path.join(root, 'tools', 'release', 'dl'), exist_ok=True)
        os.makedirs(os.path.join(root, '.github', 'workflows'), exist_ok=True)
        for rel in ('tools/a.sh', 'tools/quiet.sh', 'tools/release/dl/one.test.mjs',
                    'tools/release/dl/two.test.mjs'):
            with open(os.path.join(root, rel), 'w', encoding='utf-8') as fh:
                fh.write('#!/usr/bin/env bash\necho "--self-test"\n')
        with open(os.path.join(root, '.github', 'workflows', 'w.yml'), 'w', encoding='utf-8') as fh:
            fh.write('jobs:\n  x:\n    steps:\n      - run: |\n'
                     '          bash tools/a.sh --self-test\n'
                     '          for t in tools/release/dl/*.test.mjs; do node "$t"; done\n'
                     '          # see tools/quiet.sh for the reason this is not run\n')
        yes, no = bucket(['tools/a.sh', 'tools/quiet.sh', 'tools/release/dl/one.test.mjs',
                          'tools/release/dl/two.test.mjs'], root)
        got = {p for p, _ in yes}
        want = {'tools/a.sh', 'tools/release/dl/one.test.mjs', 'tools/release/dl/two.test.mjs'}
        if got != want:
            bad += 1
            print('  WRONG called set: wanted %r, got %r' % (sorted(want), sorted(got)))
        if [p for p, _ in no] != ['tools/quiet.sh']:
            bad += 1
            print('  WRONG not-called set: %r' % ([p for p, _ in no],))
    finally:
        shutil.rmtree(root, ignore_errors=True)
    if bad:
        print('FAIL: %d case(s) above' % bad, file=sys.stderr)
        return 1
    print('PASS: a script a workflow runs is called, every file a glob in a loop matches is called, a '
          'script named only in a comment is not called, and neither is one nothing names')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--paths', nargs='*')
    ap.add_argument('--record', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if args.record:
        try:
            rec = json.load(open(RECORD, encoding='utf-8'))
        except Exception as exc:
            print('COULD-NOT-RUN: %s could not be read (%s)' % (RECORD, exc), file=sys.stderr)
            return 3
        paths = rec.get('runs') or []
    elif args.paths:
        paths = args.paths
    else:
        ap.error('pass --record, --paths, or --self-test')
    yes, no = bucket(paths)
    print('called: %d, not called: %d' % (len(yes), len(no)))
    for p, how in no:
        print('  declared but nothing calls it: %s' % p)
    return 0


if __name__ == '__main__':
    sys.exit(main())
