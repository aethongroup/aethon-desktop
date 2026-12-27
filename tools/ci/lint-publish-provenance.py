#!/usr/bin/env python3
"""Fail when a workflow can publish a release without calling the provenance guard.

Why. tools/release/provenance-step.sh writes and verifies the line that says which commit built the bytes on
a release. On 2026-12-19 nur-android-v1.0.14 went public with no such line, and the reason was not that the
guard was missing from the repository: it was that the guard lived inside a publish job that had failed
earlier, so the one release whose provenance mattered was the one that never reached it. A guard that only
exists on a path that succeeds is a guard for the easy case.

What counts. A workflow "can publish" when its text creates or uploads a release asset, or calls one of the
scripts that does (publish-platforms.sh, publish-release-asset.sh, promote-release.sh). It "guards" when it
calls provenance-step.sh anywhere in that file. A workflow that publishes and does not guard is a finding,
and the finding carries the line that publishes, so a reader can see what it is without opening the file.

Exit: 0 every publishing workflow guards; 1 at least one does not, named with its publishing line.
"""
import glob
import os
import re
import sys

PUBLISH_CALLS = (
    'gh release create',
    'gh release upload',
    'publish-platforms.sh',
    'publish-release-asset.sh',
    'promote-release.sh',
)
GUARD = 'provenance-step.sh'


SEGMENT = re.compile(r'&&|\|\||;|\|')


def _commands(line):
    """The command word of every command in a shell line, with its following words.

    A CALL IS NOT A MENTION. The lint used to ask whether the line contained "gh release create" or a script
    name anywhere, which counted a URL that fetches the script (gh api .../contents/tools/release/
    publish-release-asset.sh), a presence test (test -f tools/release/promote-release.sh) and an echo that
    prints the command - three ways to describe publishing without publishing. Each was a workflow told to
    add a guard it may not need, and a lint that cries wolf is one people start skipping.
    """
    for seg in SEGMENT.split(line):
        words = seg.strip().split()
        # Strip a leading bash/env/sudo, and quotes around the command word.
        while words and (words[0] in ('-', 'run:', 'shell:') or words[0] in ('bash', 'sh', 'env', 'sudo', 'time')):
            words = words[1:]
        if not words:
            continue
        yield [w.strip('"\'') for w in words]


def publishing_command(line):
    """True when this line *runs* something that can publish a release."""
    for words in _commands(line):
        head = words[0]
        base = os.path.basename(head)
        if base in ('gh',) and len(words) >= 3 and words[1] == 'release' and words[2] in ('create', 'upload'):
            return True
        if base in ('publish-platforms.sh', 'publish-release-asset.sh', 'promote-release.sh'):
            return True
    return False


def scan(paths):
    findings = []
    for path in paths:
        text = open(path, encoding='utf-8', errors='replace').read()
        if GUARD in text:
            continue
        for n, line in enumerate(text.split('\n'), 1):
            # A COMMENT IS NOT A CALL. The first version of this lint counted "# ... gh release create ..." and
            # reported a file that only explained the script as one that publishes.
            if line.strip().startswith('#'):
                continue
            hit = publishing_command(line)
            if hit:
                findings.append((path, n, line.strip()))
                break
    return findings


def self_test():
    import tempfile
    ok = 0

    def check(cond, what):
        nonlocal ok
        if not cond:
            # PATH:LINE FIRST. `what` begins with the workflow path, so the finding reads
            # ".github/workflows/x.yml:0  ..." - the position is the file as a whole (a missing call in it), so 0 is the
            # honest line token. Printed as "FAIL: " + what, nothing could attribute it.
            wf, _, rest = what.partition(' ')
            print('%s:0  %s' % (wf, rest) if '/' in wf else what)
            sys.exit(1)
        print('  ok ' + what)
        ok += 1

    d = tempfile.mkdtemp()
    a = os.path.join(d, 'publishes.yml')
    open(a, 'w').write('jobs:\n  p:\n    steps:\n      - run: gh release create "$TAG" --draft\n')
    check(len(scan([a])) == 1, 'a workflow that creates a release without the guard is a finding')
    found = scan([a])
    check(found and 'gh release create' in found[0][2],
          'the finding carries the publishing line as its evidence')
    b = os.path.join(d, 'guards.yml')
    open(b, 'w').write('jobs:\n  p:\n    steps:\n      - run: gh release create "$TAG"\n'
                       '      - run: bash tools/release/provenance-step.sh "$TAG"\n')
    check(len(scan([b])) == 0, 'the same workflow with the guard is not a finding')
    c = os.path.join(d, 'neither.yml')
    open(c, 'w').write('jobs:\n  p:\n    steps:\n      - run: echo nothing\n')
    check(len(scan([c])) == 0, 'a workflow that publishes nothing is not a finding')
    e = os.path.join(d, 'script.yml')
    open(e, 'w').write('jobs:\n  p:\n    steps:\n      - run: bash tools/release/publish-platforms.sh "$TAG"\n')
    check(len(scan([e])) == 1, 'a workflow that publishes through the shared script without the guard is a finding')
    print('\nself-test: %d checks passed' % ok)
    return 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    paths = sorted(glob.glob('.github/workflows/*.yml'))
    if not paths:
        print('COULD-NOT-RUN: no .github/workflows/*.yml here - run this from the repository root')
        return 3
    findings = scan(paths)
    print('publish provenance: %d workflow(s) read, %d publish a release without calling the guard'
          % (len(paths), len(findings)))
    if not findings:
        print('every workflow that can publish a release calls tools/release/provenance-step.sh')
        return 0
    for path, n, line in findings:
        # PATH:LINE FIRST AND NOTHING IN FRONT. It printed "  FAIL <path>:<line>: <text>" - a word, two spaces of
        # indent and a colon after the number, none of which the shape gate-vs-base reads can parse.
        print('%s:%d  %s' % (path, n, line[:140]))
    print('FAIL: a workflow that can publish a release must call tools/release/provenance-step.sh, so the')
    print('      release says which commit built its bytes - including when the publish job fails earlier.')
    return 1


if __name__ == '__main__':
    sys.exit(main())
