#!/usr/bin/env python3
"""A workflow that exists, and a reader that never heard of it.

On 2026-12-11 the hygiene workflow split in two: every push became workflow-hygiene-push.yml and the
sweep stayed workflow-hygiene.yml. Two readers that named one of them kept working and kept reporting,
and neither said anything about the file it had never been told about - the red-reporter watched a
workflow name that no longer produced runs, and the coverage record read one workflow's runs while the
other cancelled the most commits in the repository. Both were found by reading the code, hours apart,
because nothing in the repo knows what a reader is supposed to cover.

That is a property of the repository, not of a diff, so no path filter can catch it: the commit that
split the workflow never opened the reader. This check is the property, written down.

The rule, narrow on purpose:

  1. A reader that names a workflow FILE that does not exist is a finding. A name that resolves to
     nothing is a reader reporting on nothing.
  2. A reader that names one workflow file while a sibling shares its stem - workflow-hygiene.yml
     beside workflow-hygiene-push.yml - is a finding unless it names the sibling too, or unless the
     omission is recorded in tools/ci/workflow-reader-exceptions.json with a reason. The sibling is
     exactly the file a split creates, and it is exactly the file nobody tells.

A reader is any tracked script (.sh, .py, .mjs, .js) that names a workflow file by path or through
--workflow. A glob is the answer the rule wants: a reader that names workflow-hygiene*.yml covers the
family and cannot go stale.

Usage:
  python3 tools/ci/lint-workflow-readers.py              # report, exit 1 on findings
  python3 tools/ci/lint-workflow-readers.py --self-test  # prove the rule still catches a planted case
Exit: 0 clean, 1 findings, 3 could not run.
"""
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
EXCEPTIONS = os.path.join(HERE, 'workflow-reader-exceptions.json')
SCRIPT_SUFFIXES = ('.sh', '.py', '.mjs', '.js')

# A workflow file named by path, with or without the directory, or through --workflow.
PATH_REF = re.compile(r'(?:\.github/)?workflows/([A-Za-z0-9_.-]+\.ya?ml)')
FLAG_REF = re.compile(r'--workflow[= ]([A-Za-z0-9_.-]+\.ya?ml)')
GLOB_REF = re.compile(r'(?:\.github/)?workflows/([A-Za-z0-9_.*-]*\*[A-Za-z0-9_.*-]*)')


def workflows(root):
    out = []
    for path in sorted(glob.glob(os.path.join(root, '.github', 'workflows', '*.yml'))):
        out.append(os.path.basename(path))
    return out


def tracked_scripts(root):
    try:
        listed = subprocess.run(['git', '-C', root, 'ls-files'], capture_output=True, text=True, check=True).stdout
    except (subprocess.CalledProcessError, OSError):
        return None
    # A lint's own fixtures are plants, not readers. lint-workflow-readers.py names alpha.yml and its
    # siblings inside --self-test so the rule can be watched failing; reading those as coverage made this
    # check fail on itself, four findings about workflows that exist only as test strings. Every lint in
    # tools/ci is out of scope for the same reason.
    return [f for f in listed.split('\n') if f.endswith(SCRIPT_SUFFIXES)
            and not (f.startswith('tools/ci/lint-') and f.endswith('.py'))]


def readers(root, files):
    """(file, named workflow files, globs) for every script that names a workflow."""
    out = []
    for rel in files:
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        # Only lines that actually call something: a fixture, a docstring or a comment that mentions a
        # workflow path is not a reader, and treating it as one would make this check the noise it exists
        # to prevent. A reader reaches the API or the CLI - `gh ...` or `.../actions/workflows/`.
        named, globs = set(), set()
        for line in text.split('\n'):
            if not ('gh ' in line or 'actions/workflows/' in line or '--workflow' in line):
                continue
            named |= set(PATH_REF.findall(line)) | set(FLAG_REF.findall(line))
            globs |= set(GLOB_REF.findall(line))
        if named or globs:
            out.append((rel, named, globs))
    return out


def stem(name):
    return name[:-4] if name.endswith('.yml') else name


def judge(root, files, exceptions):
    known = set(workflows(root))
    if not known:
        return None
    findings = []
    for rel, named, globs in readers(root, files):
        # A glob covers whatever exists: it is the shape this rule asks for, so it cannot go stale.
        covered_by_glob = set()
        for g in globs:
            covered_by_glob |= set(os.path.basename(p) for p in glob.glob(os.path.join(root, '.github', 'workflows', g)))
        for name in sorted(named - covered_by_glob):
            if name not in known:
                findings.append({'file': rel, 'workflow': name, 'why': 'names a workflow file that does not exist'})
                continue
            siblings = sorted(w for w in known if w != name and stem(w).startswith(stem(name) + '-'))
            missing = [s for s in siblings if s not in named and s not in covered_by_glob]
            if not missing:
                continue
            if exceptions.get('%s\t%s' % (rel, name)):
                continue
            findings.append({'file': rel, 'workflow': name,
                             'why': 'names %s but not %s, which shares its stem' % (name, ', '.join(missing))})
    return findings


def load_exceptions(path):
    try:
        data = json.load(open(path, encoding='utf-8'))
    except OSError:
        return {}, {}
    entries = data.get('exceptions', [])
    return {'%s\t%s' % (e['file'], e['workflow']): e.get('why', '') for e in entries}, data


def self_test():
    root = tempfile.mkdtemp(prefix='readers-')
    try:
        os.makedirs(os.path.join(root, '.github', 'workflows'))
        os.makedirs(os.path.join(root, 'tools'))
        for wf in ('alpha.yml', 'alpha-push.yml', 'beta.yml'):
            open(os.path.join(root, '.github', 'workflows', wf), 'w').write('name: %s\n' % wf)
        subprocess.run(['git', 'init', '-q', root], check=True)
        cases = [
            ('names one of two siblings', 'tools/one.sh', 'gh run list --workflow alpha.yml\n', {}, 1),
            ('names both siblings', 'tools/both.sh',
             'gh run list --workflow alpha.yml\ngh run list --workflow alpha-push.yml\n', {}, 0),
            ('names the family by glob', 'tools/family.sh', 'gh api "repos/x/actions/workflows/alpha*.yml/runs"\n', {}, 0),
            ('names a workflow that is gone', 'tools/ghost.sh', 'gh run list --workflow delta.yml\n', {}, 1),
            ('a recorded omission', 'tools/excused.sh', 'gh run list --workflow alpha.yml\n',
             {'tools/excused.sh\talpha.yml': 'only the sweep produces the runs this one reads'}, 0),
            ('names a file with no siblings', 'tools/single.sh', 'gh run list --workflow beta.yml\n', {}, 0),
        ]
        bad = 0
        for name, rel, body, exc, want in cases:
            path = os.path.join(root, rel)
            open(path, 'w').write(body)
            subprocess.run(['git', '-C', root, 'add', '-A'], check=True)
            found = judge(root, tracked_scripts(root), exc)
            got = len(found or [])
            ok = got == want
            print('  %-28s %-4s %s' % (name, got, 'ok' if ok else 'FAILED (wanted %d)' % want))
            if not ok:
                bad += 1
            os.remove(path)
            subprocess.run(['git', '-C', root, 'rm', '-q', '--cached', rel], check=False)
        if bad:
            print('self-test: FAILED on %d case(s)' % bad)
            return 1
        print('self-test: all cases behaved - one of two siblings fails, both pass, a glob passes, a name that '
              'resolves to nothing fails, a recorded omission passes, and a workflow with no sibling passes')
        return 0
    finally:
        import shutil
        shutil.rmtree(root, ignore_errors=True)


def main(argv):
    if '--self-test' in argv:
        return self_test()
    files = tracked_scripts(ROOT)
    if files is None:
        print('COULD-NOT-RUN: git ls-files could not be read, so which scripts are readers is unknown')
        return 3
    exceptions, _ = load_exceptions(EXCEPTIONS)
    found = judge(ROOT, files, exceptions)
    if found is None:
        print('COULD-NOT-RUN: no workflow files were found, so there is nothing to compare readers against')
        return 3
    reads = readers(ROOT, files)
    print('workflow-readers: %d workflow file(s), %d reader(s), %d recorded omission(s)'
          % (len(workflows(ROOT)), len(reads), len(exceptions)))
    for rel, named, globs in sorted(reads):
        print('  %-44s names %-40s globs %s' % (rel, ', '.join(sorted(named)) or '-', ', '.join(sorted(globs)) or '-'))
    for f in found:
        print('FAIL: %s names %s - %s' % (f['file'], f['workflow'], f['why']))
    if found:
        print('FAIL: %d reader(s) cover a workflow family incompletely. Name the sibling too, name the family '
              'by glob, or record the omission in tools/ci/workflow-reader-exceptions.json with a reason.'
              % len(found))
        return 1
    print('PASS: every reader names a workflow that exists, and every reader that names one of a family names '
          'the family or has a recorded reason not to')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
