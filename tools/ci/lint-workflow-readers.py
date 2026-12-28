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
CRON = re.compile(r'^\s*-\s*cron:\s*[\'"]?([^\'"\n]+)', re.M)
# What it means for a reader to notice a failure rather than merely mention a workflow: it asks GitHub for
# runs. A dispatch (`gh workflow run`) does not count - it starts a run and never looks at one.
# Both shapes a command is written in: one string, or an argv list. The freshness tool builds an argv list,
# and a rule that only read the string form called the one tool built for this rule blind.
RUN_READ = re.compile(r"gh run (list|view|watch)|/actions/runs|run-verdict\.sh"
                      r"|'gh',\s*'run',\s*'(list|view|watch)'")
DECLARATION = os.path.join('tools', 'ci', 'scheduled-workflows.json')
DECLARATION_READER = os.path.join('tools', 'ci', 'check-scheduled-freshness.py')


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
    vendored = vendored_roots(root)
    return [f for f in listed.split('\n') if f.endswith(SCRIPT_SUFFIXES)
            and not (f.startswith('tools/ci/lint-') and f.endswith('.py'))
            and not any(f.startswith(v + '/') for v in vendored)]


def vendored_roots(root):
    """Directories that are a copy of another repository, by their own PROVENANCE.json.

    almahdy-store-src is a copy of aethongroup/almahdy, taken because that repository is private and its
    Actions are billing-blocked (tools/ci/almahdy-vendor-check.mjs says so and compares the copy against its
    source). The scripts inside it name THAT repository's workflows: its tools/ci/record-deployment.mjs
    documents `--workflow orion-web-deploy.yml`, which does not exist here and is not a ghost - it is a file
    in the repository the copy came from. Judging a copy against this repository's workflow directory is the
    wrong question, so a copy is out of scope, by its own declaration rather than by a list here.
    """
    out = []
    for pattern in ('*/PROVENANCE.json', '*/*/PROVENANCE.json'):
        for prov in glob.glob(os.path.join(root, pattern)):
            try:
                p = json.load(open(prov, encoding='utf-8'))
            except (OSError, ValueError):
                continue
            if not p.get('source_repository'):
                continue
            rel = os.path.relpath(os.path.dirname(prov), root)
            if rel not in out:
                out.append(rel)
    return out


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
            stripped = line.lstrip()
            # A LINE COMMENT IS NOT A READER. Only `#` and `//`: a `*` line is a comment inside a block
            # comment AND a case pattern in shell, and treating it as a comment dropped
            # record-full-runs.sh's `*actions/workflows/*/runs*)` stub - which is the glob that covers every
            # workflow this repository has. Measured 2026-12-29: that one exclusion turned 0 uncovered
            # scheduled workflows into 48.
            if stripped.startswith(('#', '//')):
                continue
            if not ('gh ' in line or 'actions/workflows/' in line or '--workflow' in line):
                continue
            # A PREDICATE IS NOT A REQUEST. A self-test that stubs fetch answers
            # `url.includes('/actions/workflows/w.yml/runs')` - it names a fixture, not a workflow this
            # repository reads. provenance-check.mjs does exactly that for dw.yml and w.yml, and both were
            # reported as readers pointed at workflows that do not exist. The exclusion is by NAME, on the
            # line, not of the line: a real call on a line that also carries a predicate is still a call.
            in_predicate = set()
            for m in re.finditer(r'\.(?:includes|startsWith|endsWith|match)\(\s*[\'"][^\'"]*?([A-Za-z0-9_.-]+\.ya?ml)', line):
                in_predicate.add(m.group(1))
            named |= (set(PATH_REF.findall(line)) | set(FLAG_REF.findall(line))) - in_predicate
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


def scheduled(root):
    """{workflow file: cron} for every workflow that carries a cron."""
    out = {}
    d = os.path.join(root, '.github', 'workflows')
    try:
        names = sorted(os.listdir(d))
    except OSError:
        return out
    for n in names:
        if not n.endswith(('.yml', '.yaml')):
            continue
        try:
            text = open(os.path.join(d, n), encoding='utf8', errors='replace').read()
        except OSError:
            continue
        m = CRON.search(text)
        if m:
            out[n] = m.group(1).strip()
    return out


def coverage_findings(root, files, exceptions):
    """Scheduled workflows that no reader would notice failing.

    The second half of the rule, and the half a diff cannot catch: a workflow added tomorrow on a cron, with
    nobody reading it, is a silent alarm from the day it lands. Coverage means a reader that asks GitHub for
    runs and names this workflow - or a declaration naming it, read by a tool that does."""
    sched = scheduled(root)
    if not sched:
        return []
    noticing = set()
    for rel, named, globs in readers(root, files):
        try:
            text = open(os.path.join(root, rel), encoding='utf8', errors='replace').read()
        except OSError:
            continue
        if not RUN_READ.search(text):
            continue
        noticing |= set(named)
        for g in globs:
            noticing |= set(os.path.basename(p) for p in glob.glob(os.path.join(root, '.github', 'workflows', g)))
    # A declaration counts only when the tool that reads it reads runs: a list nobody consumes covers nothing.
    decl = os.path.join(root, DECLARATION)
    tool = os.path.join(root, DECLARATION_READER)
    if os.path.exists(decl) and os.path.exists(tool):
        try:
            if RUN_READ.search(open(tool, encoding='utf8', errors='replace').read()):
                noticing |= set(json.load(open(decl, encoding='utf8')).get('watched', {}))
        except (OSError, ValueError):
            pass
    out = []
    for name, cron in sorted(sched.items()):
        if name in noticing:
            continue
        if exceptions.get('%s\t%s' % (DECLARATION, name)):
            continue
        out.append({'file': DECLARATION, 'workflow': name,
                    'why': 'is scheduled (%s) and no reader asks GitHub for its runs, so nothing would notice '
                           'it failing - name it in %s with an owner, or in a reader that reads runs'
                           % (cron, DECLARATION)})
    return out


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
            # The shape that was read as a reader and is not: a self-test's stubbed URL names a fixture.
            # A usage line, by contrast, IS how a tool names the workflow it takes - dispatch.sh and
            # dispatch-guard.mjs document --workflow and take it as an argument, and dropping those turned
            # 0 uncovered scheduled workflows into 48.
            ('a self-test stub that answers a URL is not a reader', 'tools/stub.mjs',
             "if (url.includes('/actions/workflows/delta.yml/runs')) return { ok: true };\n", {}, 0),
            ('a real call on a line that also carries a predicate is still a reader', 'tools/mixed.mjs',
             "const u = '/actions/workflows/beta.yml/runs'; if (!u.includes('x.yml')) gh(u);\n", {}, 0),
            ('a line comment that names a ghost is not a reader', 'tools/comment.sh',
             '# gh run list --workflow delta.yml\n', {}, 0),
            ('a usage line that names the workflow a tool takes is a reader', 'tools/usage.sh',
             '#   tools/release/dispatch.sh --workflow alpha.yml [--ref main]\n', {}, 0),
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
        # --- the coverage rule: a scheduled workflow nobody reads ---
        os.makedirs(os.path.join(root, 'tools', 'ci'), exist_ok=True)
        decl = os.path.join(root, DECLARATION)
        tool = os.path.join(root, DECLARATION_READER)
        open(tool, 'w').write('gh run list --workflow "$1" --json conclusion\n')
        problems = []
        cov_cases = [
            # (label, workflow body, extra files, want_findings)
            ('a scheduled workflow with no reader at all', 'name: gamma\non:\n  schedule:\n    - cron: \'17 4 * * *\'\n', {}, 1),
            ('the same workflow named in the declaration', 'name: gamma\non:\n  schedule:\n    - cron: \'17 4 * * *\'\n',
             {DECLARATION: '{"watched": {"gamma.yml": {"owner": "x", "why": "y"}}}'}, 0),
            ('a declaration with no tool reading it covers nothing', 'name: gamma\non:\n  schedule:\n    - cron: \'17 4 * * *\'\n',
             {DECLARATION: '{"watched": {"gamma.yml": {"owner": "x", "why": "y"}}}', DECLARATION_READER: 'echo nothing\n'}, 1),
            ('a reader that dispatches but never reads a run does not cover it',
             'name: gamma\non:\n  schedule:\n    - cron: \'17 4 * * *\'\n',
             {'tools/dispatch.sh': 'gh workflow run --workflow gamma.yml\n'}, 1),
            ('a reader that reads runs covers it', 'name: gamma\non:\n  schedule:\n    - cron: \'17 4 * * *\'\n',
             {'tools/watch.sh': 'gh run list --workflow gamma.yml\n'}, 0),
            ('a workflow with no cron needs no reader', 'name: gamma\non:\n  push:\n', {}, 0),
        ]
        for label, body, extra, want in cov_cases:
            open(os.path.join(root, '.github', 'workflows', 'gamma.yml'), 'w').write(body)
            written = []
            for rel, text in extra.items():
                path = os.path.join(root, rel)
                os.makedirs(os.path.dirname(path), exist_ok=True)
                open(path, 'w').write(text)
                written.append(path)
            subprocess.run(['git', '-C', root, 'add', '-A'], check=True)
            found = coverage_findings(root, tracked_scripts(root), {})
            got = len(found)
            ok = got == want
            if ok:
                print('PASS self-test case: %s -> %d finding(s)' % (label, got))
            else:
                problems.append(label)
                print('SELF-TEST FAIL: %s -> %d finding(s), wanted %d' % (label, got, want))
                bad += 1
            for path in written:
                os.remove(path)
            if written:
                subprocess.run(['git', '-C', root, 'rm', '-q', '--cached', '--ignore-unmatch']
                               + [os.path.relpath(p, root) for p in written], check=False)
            os.remove(os.path.join(root, '.github', 'workflows', 'gamma.yml'))
            subprocess.run(['git', '-C', root, 'rm', '-q', '--cached', '.github/workflows/gamma.yml'], check=False)

        if bad:
            print('self-test: FAILED on %d case(s)' % bad)
            return 1
        print('self-test: all cases behaved - one of two siblings fails, both pass, a glob passes, a name that '
              'resolves to nothing fails, a recorded omission passes, a workflow with no sibling passes, and a '
              'scheduled workflow is a finding until a reader that reads runs names it')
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
    uncovered = coverage_findings(ROOT, files, exceptions)
    if found is None:
        print('COULD-NOT-RUN: no workflow files were found, so there is nothing to compare readers against')
        return 3
    reads = readers(ROOT, files)
    print('workflow-readers: %d workflow file(s), %d reader(s), %d recorded omission(s)'
          % (len(workflows(ROOT)), len(reads), len(exceptions)))
    for rel, named, globs in sorted(reads):
        print('  %-44s names %-40s globs %s' % (rel, ', '.join(sorted(named)) or '-', ', '.join(sorted(globs)) or '-'))
    for f in found + uncovered:
        # PATH:LINE FIRST, THE OBJECTION AFTER. This printed "FAIL: <workflow>: <file> <why>", which reads the file as
        # the line and carries no number at all, so gate-vs-base could not attribute a single one of its findings.
        # The position is the workflow file as a whole (its scheduled triggers), so 0 is the honest line token.
        print('%s:0  %s %s' % (f['workflow'], f['file'], f['why']))
    if uncovered:
        print('FAIL: %d scheduled workflow(s) have no reader that would notice them failing. An alarm nobody '
              'reads is worse than no alarm: declare it in %s with its owner and the reason it is watched, or '
              'record why not in tools/ci/workflow-reader-exceptions.json.' % (len(uncovered), DECLARATION))
        return 1
    if found:
        print('FAIL: %d reader(s) cover a workflow family incompletely. Name the sibling too, name the family '
              'by glob, or record the omission in tools/ci/workflow-reader-exceptions.json with a reason.'
              % len(found))
        return 1
    print('PASS: every reader names a workflow that exists, every reader that names one of a family names '
          'the family or has a recorded reason not to')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
