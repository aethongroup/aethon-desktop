#!/usr/bin/env python3
"""Fail when a piped assignment in a strict shell script dies on the empty case.

The rule, in one line: a pipe that starts with a command that fails on "none" must not kill the run
before the run can say what it found.

From the Almahdy gate's own finding: `REC_PNGS=$(ls ev/frames/*.png | wc -l)` under `set -e -o
pipefail`. `ls` exits 2 when nothing matched, `pipefail` carries that through the pipe, and the
assignment fails - so the block that exists to describe zero frames could never describe them. The
script that was supposed to report "no frames" reported nothing at all and stopped.

It flags ANY piped assignment - `VAR=$(cmd ... | ...)` - inside a script that sets both `-e` and
`pipefail`, where the FIRST command in the pipe is one that exits non-zero on empty output:

    ls       2 when the path matched nothing
    grep     1 when nothing matched
    pgrep    1 when no process matched
    find     1 when the start path does not exist
    diff     1 when the two files differ, which is not an error and is still a non-zero status

`sort`, `du`, `awk`, `sed`, `head`, `tail` and `wc` all exit 0 on empty input, so a pipe starting with
one of those is not this shape.

The first version of this check only looked at pipelines ending in `wc -l`, and the lane whose file it
flagged found two more instances the same evening: `APK=$(ls Almahdy-Android-*.apk | head -1)`, which
killed the run before "this build will not install" could print, and `INS=$(grep "insets status=" ...
| tail -1)`, where grep's 1 on no match meant the line saying "the app reported no insets" could never
run. A lint that under-reports its own rule is quieter than the defect it names, so the matcher is the
rule and nothing narrower.

Every finding prints the commit the file was read at, because a line number is only checkable against
a tree: the first version flagged a line that had been fixed three commits earlier in another lane's
tree, which is a finding about the reader rather than about the file.

Two things it must not call a finding, both learned from its own first run:

  * a substitution that already carries a `||` branch. `SS=$(grep -m1 ... file || echo 'not printed')`
    is the author saying what happens when the read finds nothing, so the assignment cannot die; only a
    substitution with no such branch is this shape.
  * a substitution that spans lines with a trailing backslash. `hits=$(grep ... file \` followed by
    `| grep ... || true)` has its guard on the second line, and a reader that looked only at the first
    called it a defect.

An exception is a decision someone wrote down, not a marker someone typed: a comment on the line or
within three lines above it that starts `pipefail-empty-ok:` and gives a reason.

Usage:
  python3 tools/ci/lint-pipefail-empty.py              # check the repo
  python3 tools/ci/lint-pipefail-empty.py --self-test  # prove it still catches planted cases
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SKIP_DIRS = {'node_modules', '.git', 'fixtures', 'workflows-archive', 'public', 'dist', 'build'}
MARKER = 'pipefail-empty-ok:'
MARKER_REASON = 12

# The commands that fail on an empty result, and what they exit with. Anything not named here exits 0
# on empty output, so a pipe starting with it cannot be the run-killer this check is about.
EMPTY_FAILS = {'ls': 2, 'grep': 1, 'pgrep': 1, 'find': 1, 'diff': 1}

SET_RE = re.compile(r'^\s*set\s+[^\n]*')
ASSIGN_RE = re.compile(r'^\s*(?:local\s+|export\s+|readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)=\$\((.*)$')


def strict_script(lines):
    """True when the file sets both -e and pipefail somewhere before its first assignment."""
    strict = False
    for line in lines:
        m = SET_RE.match(line)
        if not m:
            continue
        opts = m.group(0)
        has_e = re.search(r'(?:^|\s)-[a-zA-Z]*e[a-zA-Z]*\b', opts) or re.search(r'\s-o\s+errexit', opts)
        has_pipefail = 'pipefail' in opts
        if has_e and has_pipefail:
            strict = True
    return strict


def first_command(pipe):
    """The first command of the pipe, as a bare word, or '' when it cannot be read statically."""
    seg = pipe.split('|')[0].strip()
    if not seg:
        return ''
    # Strip a leading env assignment, a `sudo`, or a command substitution wrapper.
    words = seg.split()
    while words and ('=' in words[0] and not words[0].startswith('-') and '/' not in words[0].split('=')[0]):
        words = words[1:]
    if not words:
        return ''
    cmd = os.path.basename(words[0].strip('"\'('))
    return cmd


def excused(lines, idx):
    """A written-down reason within three lines above the line, or on it."""
    for i in range(max(0, idx - 3), idx + 1):
        if MARKER in lines[i]:
            after = lines[i].split(MARKER, 1)[1].strip()
            if len(after) >= MARKER_REASON:
                return True
    return False


def logical_lines(lines):
    """[(first_lineno, joined_text)] with trailing-backslash continuations joined into one line.

    A substitution that spans lines has its guard on the last line, so a reader that looks at the first
    line alone calls a guarded assignment a defect. The line number kept is the first line, which is
    where a reader would go.
    """
    out = []
    buf = ''
    start = None
    for i, line in enumerate(lines):
        if start is None:
            start = i
        if line.rstrip().endswith('\\'):
            buf += line.rstrip()[:-1] + ' '
            continue
        out.append((start, buf + line))
        buf = ''
        start = None
    if buf:
        out.append((start, buf))
    return out


def check(path, text):
    """Return [(lineno, varname, first_command)] for this file's violations."""
    lines = text.splitlines()
    if not strict_script(lines):
        return []
    out = []
    for i, line in logical_lines(lines):
        if line.lstrip().startswith('#'):
            continue
        m = ASSIGN_RE.match(line)
        if not m:
            continue
        var, body = m.group(1), m.group(2)
        if '|' not in body:
            continue
        # An explicit || branch is the author saying what happens when the read finds nothing, so the
        # assignment cannot die. This check is about the substitutions that have no such branch.
        if '||' in body:
            continue
        cmd = first_command(body)
        if cmd not in EMPTY_FAILS:
            continue
        if excused(lines, i):
            continue
        out.append((i + 1, var, cmd))
    return out


def scripts():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if name.endswith(('.sh', '.bash')):
                yield os.path.join(dirpath, name)


def head_ref():
    """The commit the files are read at, so a line number can be checked against a tree."""
    import subprocess
    try:
        out = subprocess.run(['git', '-C', ROOT, 'rev-parse', '--short', 'HEAD'],
                             capture_output=True, text=True, timeout=10)
        ref = out.stdout.strip()
        return ref or 'unknown'
    except Exception:
        return 'unknown'


def main():
    bad = 0
    ref = head_ref()
    print('pipefail-empty: reading the tree at %s' % ref)
    for path in sorted(scripts()):
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for lineno, var, cmd in check(path, text):
            rel = os.path.relpath(path, ROOT)
            print('%s:%d (at %s): %s=$(... | ...) starts with %s, which exits %d on an empty result'
                  % (rel, lineno, ref, var, cmd, EMPTY_FAILS[cmd]))
            print('    under set -e with pipefail that failure is the pipe\'s, so the assignment dies '
                  'on the empty case - often the very case the next line exists to describe.')
            print('    Say "|| true" inside the substitution, or use a command that reports nothing '
                  'with status 0.')
            bad += 1
    if bad:
        print('FAIL: %d piped assignment(s) would kill the run on the empty case.' % bad)
        print('pipefail-empty: %d assignment(s) would kill the run on the empty case' % bad)
        return 1
    print('pipefail-empty: no piped assignment dies on the empty case')
    return 0


SELF_TEST_CASES = [
    ('#!/usr/bin/env bash\nset -euo pipefail\nn=$(ls ev/*.png | wc -l)\n', 1, 'a count of frames'),
    ('#!/usr/bin/env bash\nset -e -o pipefail\nn=$(grep -l x dir/*.json | wc -l)\n', 1, 'a grep count'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nINS=$(grep "insets status=" /tmp/w.txt | tail -1)\n', 1, 'the grep form the first version missed'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nAPK=$(ls Almahdy-Android-*.apk | head -1)\n', 1, 'the path form the first version excused'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nD=$(diff a.txt b.txt | head -1)\n', 1, 'diff exits 1 on a difference'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nhits=$(grep -nE "x" log.txt \\\n        | grep -iE "y" || true)\n', 0, 'a guard on the continuation line'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nhits=$(grep -nE "x" log.txt \\\n        | grep -iE "y")\n', 1, 'a continuation with no guard'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nSS=$(grep -m1 x f.txt || echo "not printed")\n', 0, 'a fallback branch that is not true'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nn=$(ls ev/*.png 2>/dev/null | wc -l || true)\n', 0, 'a guarded count'),
    ('#!/usr/bin/env bash\nset -euo pipefail\nn=$(sort ev/list.txt | head -1)\n', 0, 'sort exits 0 on empty'),
    ('#!/usr/bin/env bash\nset -eu\nn=$(ls ev/*.png | wc -l)\n', 0, 'no pipefail, so the pipe cannot kill it'),
    ('#!/usr/bin/env bash\nset -euo pipefail\n# pipefail-empty-ok: the directory always exists and a missing one is a real failure here\nn=$(ls ev/*.png | wc -l)\n', 0, 'an exception with a reason'),
    ('#!/usr/bin/env bash\nset -euo pipefail\n# pipefail-empty-ok:\nn=$(ls ev/*.png | wc -l)\n', 1, 'a marker with no reason'),
]


def self_test():
    rc = 0
    for i, (text, want, label) in enumerate(SELF_TEST_CASES, 1):
        got = len(check('/self-test-%d.sh' % i, text))
        ok = got == want
        print('  case %d (%s): %d finding(s), expected %d - %s'
              % (i, label, got, want, 'OK' if ok else 'WRONG'))
        if not ok:
            rc = 1
    print('self-test: %s (%d planted cases)' % ('PASS' if rc == 0 else 'FAIL', len(SELF_TEST_CASES)))
    return rc


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        raise SystemExit(self_test())
    raise SystemExit(main())
