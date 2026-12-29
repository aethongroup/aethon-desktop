#!/usr/bin/env python3
"""Every path a workflow runs must exist in the tree that runs it.

Why: on 2026-12-18 two gate scripts were written, self-tested and referenced by two workflows without
ever being committed - `git commit -a` stages modified files, not new ones. The first dispatch that ran
one of them died with "bash: tools/release/assert-tag-is-free.sh: No such file or directory", exit 127,
and every leg behind it was skipped. The scripts worked; they were simply not in the repository, and
nothing between the editor and the runner asked the question.

What is checked: every `run:` block in .github/workflows, for a command word followed by a repository
path - bash/sh/node/python3/python, and a bare path at the start of a line. A path is only judged when it
is a plain relative path under a top-level directory of this repository: anything with a shell variable,
a glob, a redirection, /tmp, /downloads, an absolute path or a leading ./ is somebody else's to resolve,
and guessing about those is how a lint starts crying wolf and gets switched off.

Exit: 0 every referenced path exists; 1 at least one does not, named with its workflow and line;
3 nothing was measured (no workflows found, or a workflow could not be read).

THE FIRST TWO REDS THIS CHECK EVER PRODUCED WERE FALSE, on 2026-12-29: prism/tools/release/* are checked out
from another repository beside the tree, and the check did not know it - which is the crying-wolf failure this
docstring warns about, committed by the check itself before it found one true red. Both are in KNOWN_ELSEWHERE
now, with the checkout line and the run that shows the step succeeding. The next person to see this red should
check the exception list before believing it.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WF = os.path.join(ROOT, '.github', 'workflows')
COMMANDS = ('bash', 'sh', 'node', 'python3', 'python', 'source', '.')
SUFFIXES = ('.sh', '.py', '.mjs', '.js', '.cjs', '.ts')

# Paths that are not in THIS tree because the workflow checks another one out beside it. Two entries, each
# with the line that proves it - a list without a reason is how a lint's exceptions become permanent.
KNOWN_ELSEWHERE = {
    'shared/tools/ci/tree-check.sh':
        'eon-checks.yml checks out the shared repository at path: shared (line 78) and runs this out of it.',
    'tools/build-win.mjs':
        'lucid-island-verify.yml runs npm ci first, so the workspace is the lucid-island tree, not this one.',
    # 2026-12-29: prism-android-build.yml checks out aethongroup/prism into path: prism (.github/workflows/
    # prism-android-build.yml lines 84-86), so these exist when the step runs. TWO KINDS OF PROOF BESIDE EACH
    # ENTRY: the static line that shows the checkout, and the run that shows the step succeeding - 52411413277
    # (2026-12-28) has "The shell's string table must not lose a key in a shipped language" SUCCESS and the
    # "Read the APK back" step SUCCESS. An exception with both is one nobody deletes in a hurry.
    'prism/tools/release/i18n_surface_gate.mjs': 'prism-android-build.yml:84-86 checks aethongroup/prism out at path: prism; step SUCCESS in run 52411413277',
    'prism/tools/release/debuggable-gate.sh': 'same checkout (prism-android-build.yml:84-86); the APK read-back step that runs it is SUCCESS in run 52411413277',
}

CALL = re.compile(r'(?:^|[\s;&|(])(?:' + '|'.join(re.escape(c) for c in COMMANDS) + r')\s+([^\s;&|()\'"]+)')
# A CASE LABEL IS NOT A PATH. Measured 2026-12-23 on i18n-route-fill.yml:333, whose line reads
#     tools/i18n-chrome.mjs) node "site-repo/$gate" check ...
# - the leading word is a `case` pattern, and the file it runs is "site-repo/$gate", a path in the OTHER
# repository. The lookahead refuses a token that closes a case branch, so a label cannot be read as a file.
BARE = re.compile(r'^\s*(?:-\s+)?([A-Za-z0-9_.\-]+/[A-Za-z0-9_./\-]+\.(?:sh|py|mjs|js|cjs|ts))\b(?!\))')


def run_blocks(path):
    """(line number, text) for every line inside a `run:` block. Line numbers are the file's own.

    A step with `working-directory:` set to anything but `.` is skipped: its paths resolve against that
    directory, which may not even be this repository, and a lint that judged them would report files as
    missing because it looked in the wrong place. That is how a guard starts crying wolf.
    """
    out = []
    inside = False
    indent = None
    step_wd = None
    with open(path, encoding='utf-8', errors='ignore') as fh:
        for n, line in enumerate(fh, 1):
            stripped = line.rstrip('\n')
            if re.match(r'^\s*-\s', stripped):
                step_wd = None
            mwd = re.match(r'^\s*working-directory:\s*(\S+)\s*$', stripped)
            if mwd:
                step_wd = mwd.group(1).strip('"\'')
            if not inside:
                m = re.match(r'^(\s*)(?:-\s+)?run:\s*[|>]?\s*$', stripped)
                if m:
                    if step_wd in (None, '.'):
                        inside = True
                        indent = stripped.index('run:')
                    continue
                # An inline `run: bash tools/...` is a command like any other, and the free-tag step that
                # died with exit 127 was exactly this shape - a block-only parser would have missed the
                # very step this lint exists to protect.
                mi = re.match(r'^(\s*)(?:-\s+)?run:\s+(.+?)\s*$', stripped)
                if mi and step_wd in (None, '.'):
                    out.append((n, mi.group(2)))
                continue
            if not stripped.strip():
                continue
            cur = len(stripped) - len(stripped.lstrip())
            if cur <= indent:
                inside = False
                m = re.match(r'^(\s*)(?:-\s+)?run:\s*[|>]?\s*$', stripped)
                if m:
                    if step_wd in (None, '.'):
                        inside = True
                        indent = stripped.index('run:')
                continue
            out.append((n, stripped))
    # A block that changes directory is not judged: a relative path after a `cd` is relative to somewhere
    # this lint cannot know. Measured 2026-12-18 - alhayat-pointer-site.yml runs `cd site-repo` and then
    # `bash tools/deploy-site.sh`, forge-site-deploy.yml runs `cd /tmp/forge-src` and then
    # `node tools/stamp-version.mjs`, hygiene-checks.yml runs `( cd cortex/site-src && node
    # tools/guard-build-stamp.mjs )`. Every one of those was a false finding, and a guard that reports
    # eight things that are not defects is a guard that gets switched off.
    return [b for b in _drop_cd_blocks(out)]


def _drop_cd_blocks(blocks):
    """Blocks (runs of consecutive lines) that contain a cd anywhere are dropped whole."""
    kept, run = [], []
    prev = None
    for n, line in blocks:
        if prev is not None and n != prev + 1:
            if not any(re.search(r'(^|[\s;&|(])cd\s', l) for _, l in run):
                kept.extend(run)
            run = []
        run.append((n, line))
        prev = n
    if run and not any(re.search(r'(^|[\s;&|(])cd\s', l) for _, l in run):
        kept.extend(run)
    return kept


def judgeable(token):
    if not token or '$' in token or '*' in token or '`' in token:
        return False
    # A PATH UNDER site-repo/ BELONGS TO THE REPOSITORY CHECKED OUT THERE. Several workflows check out the
    # repository that holds a product's packs at site-repo/ and run its tools from there; judging those
    # against this tree reports a missing file every time the step runs, and a red that is always wrong is
    # how people learn to ignore the record.
    if token.startswith('site-repo/'):
        return False
    if token.startswith(('/tmp', '/downloads', '/home', '/usr', '/opt', '/dev', '/proc', './', '../', '~')):
        return False
    if not token.endswith(SUFFIXES):
        return False
    head = token.split('/')[0]
    return os.path.isdir(os.path.join(ROOT, head)) or os.path.exists(os.path.join(ROOT, head))


def scan(root=ROOT):
    """(missing, checked) - each missing item is (workflow file, line, path)."""
    wfdir = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(wfdir):
        return None, 0
    missing, checked = [], 0
    for name in sorted(os.listdir(wfdir)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        p = os.path.join(wfdir, name)
        try:
            blocks = run_blocks(p)
        except OSError:
            return None, 0
        for n, line in blocks:
            for m in CALL.finditer(line):
                tok = m.group(1).strip('"\'')
                if judgeable(tok):
                    checked += 1
                    if not os.path.exists(os.path.join(root, tok)) and tok not in KNOWN_ELSEWHERE:
                        missing.append((name, n, tok))
            for m in BARE.finditer(line):
                tok = m.group(1)
                if judgeable(tok):
                    checked += 1
                    if not os.path.exists(os.path.join(root, tok)) and tok not in KNOWN_ELSEWHERE:
                        missing.append((name, n, tok))
    return missing, checked


def self_test():
    import tempfile
    import shutil
    bad = 0

    def say(ok, msg):
        nonlocal bad
        print(('PASS self-test: ' if ok else 'SELF-TEST FAIL: ') + msg)
        if not ok:
            bad += 1

    tmp = tempfile.mkdtemp()
    try:
        os.makedirs(os.path.join(tmp, '.github', 'workflows'))
        os.makedirs(os.path.join(tmp, 'tools', 'release'))
        open(os.path.join(tmp, 'tools', 'release', 'here.sh'), 'w').write('#!/bin/sh\n')
        wf = os.path.join(tmp, '.github', 'workflows', 'a.yml')
        # THE CASE THAT HAPPENED: a workflow runs a script that is not in the tree.
        open(wf, 'w').write(
            'jobs:\n  a:\n    steps:\n'
            '      - name: one\n        run: |\n'
            '          bash tools/release/here.sh\n'
            '          bash tools/release/gone.sh\n')
        missing, checked = scan(tmp)
        say(missing is not None and any(m[2] == 'tools/release/gone.sh' for m in missing),
            'a referenced script that is not in the tree is reported, with its workflow and line')
        say(missing is not None and not any(m[2] == 'tools/release/here.sh' for m in missing),
            'a referenced script that is in the tree is not reported')
        say(checked >= 2, 'both references were judged (%d checked)' % checked)
        # a variable, a glob and /tmp are not judged
        open(wf, 'w').write(
            'jobs:\n  a:\n    steps:\n      - run: |\n'
            '          bash "$SCRIPT"\n'
            '          bash tools/release/*.sh\n'
            '          bash /tmp/x.sh\n'
            '          node tools/release/maybe.mjs\n')
        missing, checked = scan(tmp)
        say(missing is not None and [m[2] for m in missing] == ['tools/release/maybe.mjs'],
            'a variable, a glob and an absolute path are left alone, and a plain missing path is still caught')
        # A PATH UNDER site-repo/ IS ANOTHER REPOSITORY'S, AND A CASE LABEL IS NOT A PATH.
        open(wf, 'w').write(
            'jobs:\n  a:\n    steps:\n      - run: |\n'
            '          node site-repo/tools/gone.mjs\n'
            '          case "$g" in\n'
            '            tools/other.mjs) node "site-repo/$g" check ;;\n'
            '          esac\n'
            '          bash tools/release/gone.sh\n')
        missing, checked = scan(tmp)
        say(missing is not None and not any(m[2].startswith('site-repo/') for m in missing),
            'a path under site-repo/ is another repository\'s and is not this tree\'s red')
        say(missing is not None and not any(m[2] == 'tools/other.mjs' for m in missing),
            'a case label is not read as a path it runs')
        say(missing is not None and any(m[2] == 'tools/release/gone.sh' for m in missing),
            'a missing file that is NOT under site-repo/ is still a red')
        # no workflows at all is could-not-measure, never a pass
        shutil.rmtree(os.path.join(tmp, '.github'))
        missing, checked = scan(tmp)
        say(missing is None, 'a tree with no workflows answers could-not-measure rather than passing')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if bad:
        print('SELF-TEST FAIL: %d case(s)' % bad)
        return 1
    print('selftest passed: 8 cases')
    return 0


# -----------------------------------------------------------------------------------------------------------
# A COMMENT THAT NAMES A FILE IS A CLAIM.
#
# Measured 2026-12-29: five workflows told a reader to run tools/ci/lint-push-trigger-branches.py, which is not [gone: 2026-12-29]
# in the tree - advice that reads as coverage. The same sweep found 1,442 path-shaped references in comments,
# 1,370 of which exist and 48 distinct ones that do not, and only ONE family was genuinely false. The other 47
# are paths in another repository, sentences recording a file that was removed, quoted error output, and
# docstring placeholders. A checker that flags all 48 is a checker that gets switched off inside a week.
#
# So the discriminator is not "the path is missing" - it is "the line ASSERTS the path can be run here". Two
# markers on the same line say what the line means instead, and the writer adds them:
#
#     [gone: <date>]        the file was removed; the sentence is history and stays
#     [elsewhere: <repo>]   the file lives in another repository, named
#
# Only an IMPERATIVE sentence with an unmarked missing path fails. The imperatives are listed here rather than
# implied, because the list IS the rule:
IMPERATIVES = ('run ', 'runs ', 'run it', 'before you push', 'dispatch ', 'execute ', 'invoke ')
# Lines that are quoting output rather than asserting a command: a path inside a quoted error message is
# evidence, not advice.
QUOTED_MARKERS = ('STOP:', 'REFUSING', 'error:', 'Error:', 'exit 127', 'No such file')
COMMENT_PATH = re.compile(r'(?<![\w./-])((?:tools|tests|\.github)/[\w./-]+\.[A-Za-z0-9]+)')


def _claim_skipped(line):
    """Why this comment line is not a claim about a runnable path here, or None if it is one."""
    for marker in ('[gone:', '[elsewhere:'):
        if marker in line:
            return 'marked'
    for q in QUOTED_MARKERS:
        if q in line:
            return 'quoted'
    if any(c in line for c in '<>*${}`'):
        return 'placeholder'
    return None


def comment_claims(root=ROOT):
    """(missing, checked): comment lines that assert a path can be run here, and the path is not in the tree."""
    missing, checked = [], 0
    dirs = [os.path.join(root, '.github', 'workflows'), os.path.join(root, 'tools', 'ci'),
            os.path.join(root, 'tools', 'tests')]
    for d in dirs:
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            full = os.path.join(d, name)
            if not os.path.isfile(full):
                continue
            try:
                lines = open(full, encoding='utf-8', errors='replace').read().splitlines()
            except OSError:
                continue
            for n, line in enumerate(lines, 1):
                st = line.strip()
                if not (st.startswith('#') or st.startswith('//') or st.startswith('*')):
                    continue
                low = st.lower()
                if not any(imp in low for imp in IMPERATIVES):
                    continue
                if _claim_skipped(st):
                    continue
                for m in COMMENT_PATH.finditer(st):
                    path = m.group(1).rstrip('.,);:')
                    checked += 1
                    if not os.path.exists(os.path.join(root, path)):
                        missing.append((os.path.relpath(full, root), n, path))
    return missing, checked


def comment_main(root=ROOT):
    missing, checked = comment_claims(root)
    if not checked:
        print('COULD-NOT-RUN: no comment line asserts a runnable path, so nothing was measured')
        return 3
    if missing:
        for name, n, path in missing:
            print('%s:%d  tells a reader to run %s, which is not in this tree. A comment that names a file is a '
                  'claim nothing else checks.' % (name, n, path))
        print('FAIL: %d comment claim(s) name a path that is not here, of %d judged. To satisfy this, either fix '
              'the path, or mark the line: [gone: <date>] when the file was removed and the sentence is history, '
              '[elsewhere: <repo>] when it lives in another repository.' % (len(missing), checked))
        return 1
    print('PASS: all %d comment claim(s) about runnable paths name files that exist' % checked)
    return 0


def comments_self_test():
    """The must-fail case, in a throwaway tree: an imperative comment naming a file that is not there fails, the
    same line with a marker passes, and a line that is not a claim is not judged."""
    import tempfile, shutil
    bad = 0
    def say(ok, msg):
        nonlocal bad
        print(('PASS self-test: ' if ok else 'SELF-TEST FAIL: ') + msg)
        if not ok:
            bad += 1
    tmp = tempfile.mkdtemp()
    try:
        os.makedirs(os.path.join(tmp, '.github', 'workflows'))
        os.makedirs(os.path.join(tmp, 'tools', 'ci'))
        os.makedirs(os.path.join(tmp, 'tools', 'tests'))
        wf = os.path.join(tmp, '.github', 'workflows', 'a.yml')
        open(wf, 'w').write("# Run tools/ci/nowhere.sh before you push\njobs: {}\n")
        miss, checked = comment_claims(tmp)
        say(len(miss) == 1 and miss[0][2] == 'tools/ci/nowhere.sh' and checked == 1,
            'an imperative comment naming a missing file is a claim, and it fails')
        open(wf, 'w').write("# Run tools/ci/nowhere.sh before you push [gone: 2026-12-29]\njobs: {}\n")
        miss, checked = comment_claims(tmp)
        say(not miss and checked == 0, 'the same line with a marker is not judged')
        open(wf, 'w').write("# tools/ci/nowhere.sh was removed in November\njobs: {}\n")
        miss, checked = comment_claims(tmp)
        say(not miss and checked == 0, 'a history sentence with no imperative is not a claim')
        open(wf, 'w').write("# Run tools/ci/nowhere.sh before you push [elsewhere: datumhq]\njobs: {}\n")
        miss, checked = comment_claims(tmp)
        say(not miss, 'a path in another repository passes when it says which one')
    finally:
        shutil.rmtree(tmp)
    if bad:
        print('FAIL: %d comment-claim self-test case(s) failed' % bad)
        return 1
    print('PASS: the comment-claim check can say yes and no')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if '--comments' in argv:
        return comment_main()
    if '--comments-self-test' in argv:
        return comments_self_test()
    missing, checked = scan()
    if missing is None:
        print('COULD-NOT-RUN: the workflows could not be read, so whether the paths they run exist was not measured')
        return 3
    if missing:
        for name, n, path in missing:
            # PATH:LINE FIRST, THE OBJECTION AFTER. The finding used to begin with "FAIL: " and carry the position
            # inside the sentence, so the parser that gate-vs-base reads (tools/ci/findings.py) could not attribute it -
            # a gate whose findings cannot be recorded is a gate that gets excused by accident.
            print('.github/workflows/%s:%d  runs %s, which is not in the tree at this commit. A step that runs a '
                  'missing file dies with exit 127 before it measures anything.' % (name, n, path))
        print('FAIL: %d referenced path(s) missing, of %d judged' % (len(missing), checked))
        return 1
    print('PASS: all %d path(s) the workflows run exist in the tree' % checked)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
