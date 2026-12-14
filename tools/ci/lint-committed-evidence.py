#!/usr/bin/env python3
"""Fail when a directory a run writes evidence into is committed to the tree.

2026-12-14: the ORION layout proof went red for a cause the build step had already reported, because its
guard asked whether ev/ was empty to decide whether the gate had run. ev/ was never empty: this tree
tracked ev/install.txt, with the content "Success", so every checkout began with a line from an install no
run performed. The file had already been deleted once - 541803e7d, "no stray evidence in the tree: ev/ is
written by a run, not committed by one" - and swept back in eleven hours later by a `git add -A`.

A .gitignore rule stops the sweep, but only for a directory somebody thought to ignore. This is the half
that catches the next directory nobody has invented yet: ev12/, or a new lane's apk-proof-evidence/.

The rule: a tracked file under a directory named ev, ev<digits>, evidence, or <something>-evidence is a
finding. The evidence belongs in the run artifact, which carries the run id and the commit that produced
it; a copy in the tree outlives the run and reads as a fact about the tree.

The named exceptions in tools/ci/evidence-exceptions.txt are debt recorded, not permission: each line names
the directory and the lane that has to move it, every run prints them, and a line whose directory no longer
carries tracked files is a finding of its own, so the list can only shrink.

Usage:
  python3 tools/ci/lint-committed-evidence.py              # check the tree
  python3 tools/ci/lint-committed-evidence.py --self-test  # prove it still catches planted cases
  python3 tools/ci/lint-committed-evidence.py --paths-from FILE --exceptions FILE   # what the self-test uses
"""
import os
import re
import subprocess
import sys
import tempfile

EVIDENCE_DIR = re.compile(r'^(?:ev[0-9]*|evidence|[a-z0-9][a-z0-9._-]*-evidence)$')
EXCEPTIONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'evidence-exceptions.txt')


def tracked_paths(git='git'):
    """Every path git tracks, one per line. Exit 3 if git cannot answer: nothing was measured."""
    try:
        got = subprocess.run([git, 'ls-files', '-z'], capture_output=True, text=True, timeout=120)
    except (OSError, subprocess.SubprocessError) as exc:
        print('COULD-NOT-RUN: the tracked files could not be listed (%s), so whether any evidence directory '
              'is committed was not measured' % exc)
        raise SystemExit(3)
    if got.returncode != 0:
        print('COULD-NOT-RUN: `git ls-files` exited %d (%s), so the tree was not listed'
              % (got.returncode, (got.stderr.strip().splitlines() or ['no reason given'])[-1][:200]))
        raise SystemExit(3)
    return [p for p in got.stdout.split('\0') if p]


def evidence_dirs(paths):
    """{directory: [files]} for every tracked path under an evidence directory, at any depth."""
    found = {}
    for path in paths:
        parts = path.split('/')[:-1]
        for i, part in enumerate(parts):
            if EVIDENCE_DIR.match(part):
                d = '/'.join(parts[:i + 1])
                found.setdefault(d, []).append(path)
                break
    return found


def read_exceptions(path):
    """[(directory, why)] - the lane and the reason written beside each carried directory."""
    out = []
    if not os.path.exists(path):
        return out
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        parts = line.split(None, 1)
        out.append((parts[0], parts[1] if len(parts) > 1 else ''))
    return out


def main(argv):
    paths_from = ''
    exceptions = EXCEPTIONS
    i = 0
    while i < len(argv):
        if argv[i] == '--paths-from':
            paths_from = argv[i + 1]
            i += 2
        elif argv[i] == '--exceptions':
            exceptions = argv[i + 1]
            i += 2
        elif argv[i] == '--self-test':
            return self_test()
        else:
            print('unknown argument: %s' % argv[i])
            return 3
    paths = [l.strip() for l in open(paths_from, encoding='utf-8') if l.strip()] if paths_from else tracked_paths()
    dirs = evidence_dirs(paths)
    carried = read_exceptions(exceptions)
    carried_dirs = {d for d, _ in carried}
    bad = 0
    for d, why in carried:
        if not why.strip():
            bad += 1
            print('FAIL: tools/ci/evidence-exceptions.txt carries %s with no lane and no reason written beside '
                  'it. A directory carried without a name on it is debt nobody picks up.' % d)
    for d in sorted(dirs):
        if d in carried_dirs:
            print('carried: %s/ (%d tracked file(s)) - %s' % (d, len(dirs[d]), dict(carried)[d]))
            continue
        bad += 1
        print('FAIL: %s/ carries %d tracked file(s) under an evidence directory. Evidence is written by a run '
              'and belongs in that run\'s artifact, which names the commit that produced it; in the tree it '
              'outlives the run and reads as a fact about the tree. Remove it from the index, and ignore the '
              'directory so a `git add -A` cannot put it back.' % (d, len(dirs[d])))
    for d, why in carried:
        if d not in dirs:
            bad += 1
            print('FAIL: tools/ci/evidence-exceptions.txt carries %s, and no tracked file is under it. The list '
                  'records debt that exists; an entry that outlives its directory is a licence for the next one, '
                  'so delete the line in the commit that moved it.' % d)
    if bad:
        print('committed evidence: %d finding(s)' % bad)
        return 1
    print('committed evidence: no tracked file under an evidence directory (%d carried, named in '
          'tools/ci/evidence-exceptions.txt)' % len(carried))
    return 0


def self_test():
    tmp = tempfile.mkdtemp()
    ok = 0
    total = 0

    def case(name, paths, exceptions_text, want):
        nonlocal ok, total
        pf = os.path.join(tmp, 'paths.txt')
        ef = os.path.join(tmp, 'exceptions.txt')
        open(pf, 'w', encoding='utf-8').write('\n'.join(paths) + '\n')
        open(ef, 'w', encoding='utf-8').write(exceptions_text)
        got = main(['--paths-from', pf, '--exceptions', ef])
        total += 1
        if got == want:
            ok += 1
            print('PASS self-test: %s (exit %d)' % (name, got))
        else:
            print('FAIL self-test: %s: exit %d, wanted %d' % (name, got, want))

    case('a committed evidence directory is a finding',
         ['ev6/01-opened.png', 'ev6/install.txt', 'tools/release/x.sh'], '', 1)
    case('a lane-named evidence directory is a finding too',
         ['tools/release/apk-proof-evidence/failure-screen.png'], '', 1)
    case('the ordinary tree is clean',
         ['tools/release/apk-install-proof.sh', 'orion-android-src/gate/run.sh'], '', 0)
    case('a file whose name mentions evidence is not a directory',
         ['docs/evidence.md', 'tools/ci/evidence-exceptions.txt'], '', 0)
    case('a carried directory passes and is printed',
         ['ev6/a.png'], 'ev6\talhayat installer lane, 2026-12-14: their sideload evidence, moving\n', 0)
    case('a carried directory with no lane and no reason is a finding',
         ['ev6/a.png'], 'ev6\n', 1)
    case('a carried directory that no longer exists is a finding',
         ['tools/release/x.sh'], 'ev6\talhayat installer lane, 2026-12-14\n', 1)
    case('a new evidence directory next to a carried one is still a finding',
         ['ev6/a.png', 'ev12/b.png'], 'ev6\talhayat installer lane, 2026-12-14\n', 1)
    print('self-test: %d/%d' % (ok, total))
    return 0 if ok == total else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
