#!/usr/bin/env python3
"""Which scripts the tree actually calls, for the record's `runs` bucket to be measured against.

WHY THIS EXISTS. tools/ci/selftest-suites.json declares a script in `runs` when the record says the
runner executes it. That is a declaration, and tonight's lesson is that a declaration outranks live
state until somebody measures it: the record said 367 scripts run while 272 scripts in the tree were in
no bucket at all. This finds the call sites, so a declaration can be compared with the tree that is
supposed to call it. The answer goes into a NAMED bucket the record prints on every run - a number
somebody can read, not a gate. Nothing here reds anything, and nothing here deletes a declaration.

THREE TRAPS, AND ALL THREE WERE REAL WHILE THIS WAS BEING WRITTEN. They are the same family and a reader
should meet them before the code:

  1. A WORKFLOW `paths:` FILTER LOOKS EXACTLY LIKE A GLOB. `on: push: paths: ['tools/release/*.mjs']`
     names every node script in that directory and runs none of them. Read as text, it was a call site
     for all of them and turned 7 uncalled declarations into 0. So workflows are PARSED and only their
     `run:` bodies are read.
  2. AN ENUMERATION IS NOT A CALL. tools/ci/lint-fixture-coverage.py has
     `for pat in ('tools/**/*.sh', 'tools/**/*.py', 'tools/**/*.mjs', ...)` - a tuple of patterns being
     listed, not executed. Counted as a call site it swallowed every script under tools (0 -> 20 the
     other way). So a glob counts only when the same line also names an interpreter, and a line that
     iterates a tuple (`in (`) is not a call.
  3. A COMMAND QUOTED INSIDE A STRING IS NOT A CALL. tools/ci/lint-referenced-paths-exist.py carries
     '          bash tools/release/*.sh\\n' as an EXAMPLE of a line to look at. A line whose first
     character is a quote is a string, and `git ls-files 'tools/release/*.mjs'` is plumbing that lists
     files rather than running them - neither is a call site.

  4. A CALL HANDED TO ANOTHER WORKFLOW AS A `script:` INPUT IS A CALL. `with: script: bash
     tools/release/cortex-open-proof.sh` runs that script; reading only `run:` bodies called it nothing,
     and four of the twenty names in the first bucket were called exactly that way. So `script:` inputs
     count, at the job and at the step.

THE BLIND SPOTS, and they are why the number is A FLOOR AND NOT A FACT: a path built at run time, a
call through a variable (`bash "$tool"`), and a call from another repository are all invisible here. So
"20 declared but not called" means "20 that nothing in this tree visibly calls", not "20 that nothing
calls". Read it as the floor of the drift, never as the whole of it, and never as a reason to delete a
declaration.

Usage:
  python3 tools/ci/selftest-suites-calls.py --paths tools/a.sh tools/b.py   # what each one's call site is
  python3 tools/ci/selftest-suites-calls.py --record                        # the record's runs, bucketed
  python3 tools/ci/selftest-suites-calls.py --record --json                 # the same, for a writer
  python3 tools/ci/selftest-suites-calls.py --self-test
Exit: 0 always unless the tree cannot be read (3). This tool reports; nothing decides on it.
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

    def take(d):
        # A STEP'S `run:` BODY, AND ANY `script:` INPUT. The fourth costume of the same trap, found by
        # reading the bucket by hand on 2026-12-29: `with: script: bash tools/release/cortex-open-proof.sh`
        # hands a script to a reusable workflow that runs it. Reading only `run:` bodies called that
        # nothing - four of the twenty "not called" names were called exactly this way (alhayat-open-proof,
        # cortex-open-proof, in-app-update-step, redline-publish-install). A `script:` input is a call.
        if not isinstance(d, dict):
            return
        body = d.get('run')
        if isinstance(body, str):
            out.extend(body.splitlines())
        for key in ('script',):
            val = d.get(key)
            if isinstance(val, str):
                out.extend(val.splitlines())
            with_ = d.get('with')
            if isinstance(with_, dict) and isinstance(with_.get(key), str):
                out.extend(with_[key].splitlines())

    for job in ((doc or {}).get('jobs') or {}).values():
        take(job)
        for step in (job or {}).get('steps') or []:
            take(step)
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
                    'tools/release/dl/two.test.mjs', 'tools/b.sh', 'tools/release/dl/three.test.mjs',
                    'tools/filtered.mjs', 'tools/quoted.sh'):
            with open(os.path.join(root, rel), 'w', encoding='utf-8') as fh:
                fh.write('#!/usr/bin/env bash\necho "--self-test"\n')
        with open(os.path.join(root, '.github', 'workflows', 'w.yml'), 'w', encoding='utf-8') as fh:
            # THE FOUR TRAPS IN ONE FIXTURE, so a regression in any of them fails here: a paths: filter
            # that names tools/filtered.mjs and runs nothing, a script handed over as a `script:` input,
            # a glob in a loop that really does run every match, and a name that only appears in a comment.
            fh.write('on:\n  push:\n    paths:\n      - \'tools/filtered.mjs\'\n'
                     'jobs:\n  x:\n    steps:\n      - run: |\n'
                     '          bash tools/a.sh --self-test\n'
                     '          for t in tools/release/dl/*.test.mjs; do node "$t"; done\n'
                     '          # see tools/quiet.sh for the reason this is not run\n'
                     '      - uses: ./.github/actions/thing\n'
                     '        with:\n'
                     '          script: bash tools/b.sh --self-test\n')
        # a shell command quoted inside a python string is an example, not a call
        with open(os.path.join(root, 'tools', 'lint.py'), 'w', encoding='utf-8') as fh:
            fh.write('EXAMPLES = [\n    \'          bash tools/quoted.sh\\n\',\n]\n')
        declared = ['tools/a.sh', 'tools/quiet.sh', 'tools/release/dl/one.test.mjs',
                    'tools/release/dl/two.test.mjs', 'tools/b.sh', 'tools/release/dl/three.test.mjs',
                    'tools/filtered.mjs', 'tools/quoted.sh']
        yes, no = bucket(declared, root)
        got = {p for p, _ in yes}
        # three.test.mjs is CALLED: the glob in the loop matches it, and a glob in a loop really does run
        # every match. That is the difference between a glob that is a call and a paths: filter that is not.
        want = {'tools/a.sh', 'tools/release/dl/one.test.mjs', 'tools/release/dl/two.test.mjs',
                'tools/release/dl/three.test.mjs', 'tools/b.sh'}
        if got != want:
            bad += 1
            print('  WRONG called set: wanted %r, got %r' % (sorted(want), sorted(got)))
        if sorted(p for p, _ in no) != ['tools/filtered.mjs', 'tools/quiet.sh', 'tools/quoted.sh']:
            bad += 1
            print('  WRONG not-called set: %r' % ([p for p, _ in no],))
    finally:
        shutil.rmtree(root, ignore_errors=True)
    if bad:
        print('FAIL: %d case(s) above' % bad, file=sys.stderr)
        return 1
    print('PASS: a script a workflow runs or hands over as a script: input is called, every file a glob '
          'in a loop matches is called, and a name that is only a paths: filter, a comment or a quoted '
          'example is not called')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--paths', nargs='*')
    ap.add_argument('--record', action='store_true')
    ap.add_argument('--json', action='store_true')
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
    if args.json:
        print(json.dumps({'called': [p for p, _ in yes], 'not_called': [p for p, _ in no]}, indent=2))
        return 0
    print('called: %d, not called: %d' % (len(yes), len(no)))
    for p, how in no:
        print('  declared but nothing calls it: %s' % p)
    return 0


if __name__ == '__main__':
    sys.exit(main())
