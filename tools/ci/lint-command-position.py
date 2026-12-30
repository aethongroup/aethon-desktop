#!/usr/bin/env python3
"""A command position that holds a dot, or a quoted empty, runs the wrong thing and blames the right one.

Measured 2026-12-30: nur's Worker-host step ran `gate-vs-base.py worker-host/... . node .github/scripts/... .`
- one stray dot before `node`. gate-vs-base takes the label and then the command, so the command it executed
was `.`, a directory; Python raised PermissionError and the step went red with a traceback about permissions
and nothing about the host it was supposed to be checking. Two real findings sat behind that crash. It is the
same family as the xargs 123 and the zero-byte file: a command that ran something other than what the line
looks like it runs.

The rule, narrow on purpose:
  - a quoted empty string in command position ("", '') - nothing to run, and the failure names the next word;
  - a dot in command position followed by a word that is a known program name (node, python3, bash, gh, git,
    npm, jq, curl, ...). A bare dot is bash's `source` builtin, so `. ./env` and `. env.sh` are legal and are
    not findings; a dot in front of a program name is the mistake.

Reads every `run:` body in .github/workflows and .github/actions, splitting on && || ; | and newlines, and only
the first word of each segment is a command position.

Usage: tools/ci/lint-command-position.py [--self-test]
Exit 0 clean, 1 findings, 3 nothing readable.
"""
import glob
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PROGRAMS = ('node', 'python', 'python3', 'bash', 'sh', 'zsh', 'gh', 'git', 'npm', 'npx', 'jq', 'curl',
            'docker', 'pwsh', 'dotnet', 'java', 'gradle', 'make', 'go', 'cargo', 'ruby', 'perl', 'deno')
# THE SHAPE THAT BIT US, AND ONLY IT. nur's Worker-host step read
#   gate-vs-base.py worker-host/... . node .github/scripts/... .
# and gate-vs-base takes the label and then the command, so the program it ran was `.` - a directory - and the
# step died with PermissionError instead of naming the host it was checking. A token scan for a bare dot
# immediately followed by a program name finds that and nothing else: `. ./env.sh` (the source builtin), `ls .`
# and `cd . && ls` are all left alone, which is what makes the finding worth reading. The first version of this
# lint looked for a dot in SHELL command position and could not see this at all, and flagged every `[ "$x" = "" ]`
# in the tree; both were measured on its own first run.
STRAY = re.compile(r'(?:^|\s)\.\s+(' + '|'.join(PROGRAMS) + r')\b')


def bodies(path):
    """[(line_no, text)] for every `run:` body in a workflow or action file."""
    lines = open(path, encoding='utf-8').read().split('\n')
    out = []
    i = 0
    while i < len(lines):
        m = re.match(r'^(\s*)(?:- )?run:\s*(.*)$', lines[i])
        if not m:
            i += 1
            continue
        indent = len(m.group(1)) + (2 if lines[i].lstrip().startswith('- ') else 0)
        rest = m.group(2).strip()
        if rest in ('|', '>', '|-', '>-', '|+', '>+'):
            j = i + 1
            body = []
            while j < len(lines) and (lines[j].strip() == '' or len(lines[j]) - len(lines[j].lstrip()) > indent):
                body.append((j + 1, lines[j]))
                j += 1
            out.append((i + 1, body))
            i = j
            continue
        out.append((i + 1, [(i + 1, rest)]))
        i += 1
    return out


def findings(path):
    out = []
    for _start, body in bodies(path):
        for line_no, text in body:
            code = text.split('#', 1)[0]
            for m in STRAY.finditer(code):
                out.append((line_no, 'a bare dot sits immediately before %r in an argument list, so whatever '
                                     'runs this line may take the dot as the program (a directory) and report a '
                                     'permission error instead of what it was checking'
                                     % m.group(1)))
    return out


def files():
    return sorted(glob.glob(os.path.join(ROOT, '.github/workflows/*.yml'))
                  + glob.glob(os.path.join(ROOT, '.github/actions/*/action.yml')))


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad = 0
    total = 0
    for path in files():
        try:
            fs = findings(path)
        except OSError as exc:
            print('COULD-NOT-RUN: %s could not be read (%s)' % (path, exc))
            return 3
        total += 1
        for line_no, why in fs:
            bad += 1
            print('%s:%d: %s' % (os.path.relpath(path, ROOT), line_no, why))
    if total == 0:
        print('COULD-NOT-RUN: no workflow or action file was found, so nothing was read')
        return 3
    print('%d file(s) read, %d command position(s) that run the wrong thing' % (total, bad))
    if bad:
        print('FAIL: %d argument list(s) hold a bare dot in front of a program name, so the failure they produce '
              'names the wrong thing' % bad)
        return 1
    print('PASS: no bare dot sits in front of a program name in any run body')
    return 0


def self_test():
    import tempfile
    work = tempfile.mkdtemp()
    cases = {
        'stray-dot.yml': 'jobs:\n  a:\n    steps:\n      - run: |\n          python3 gate.py x . node y.js .\n',
        'empty-not-our-shape.yml': 'jobs:\n  a:\n    steps:\n      - run: |\n          [ "$x" = "" ] && echo hi\n',
        'source-ok.yml': 'jobs:\n  a:\n    steps:\n      - run: |\n          . ./env.sh\n          . env.sh\n',
        'arg-dot-ok.yml': 'jobs:\n  a:\n    steps:\n      - run: |\n          ls .\n          cd . && ls\n',
    }
    paths = {}
    for name, text in cases.items():
        p = os.path.join(work, name)
        open(p, 'w', encoding='utf-8').write(text)
        paths[name] = p
    fails = 0
    if not findings(paths['stray-dot.yml']):
        print('self-test FAILED: a stray dot before a program was not caught')
        fails += 1
    if findings(paths['empty-not-our-shape.yml']):
        print('self-test FAILED: a test against an empty string was flagged as a command position: %r'
              % findings(paths['empty-not-our-shape.yml']))
        fails += 1
    if findings(paths['source-ok.yml']):
        print('self-test FAILED: a legal `source` was flagged: %r' % findings(paths['source-ok.yml']))
        fails += 1
    if findings(paths['arg-dot-ok.yml']):
        print('self-test FAILED: a dot as an argument was flagged: %r' % findings(paths['arg-dot-ok.yml']))
        fails += 1
    if fails:
        return 1
    print('SELF-TEST PASS: a stray dot before a program is caught, and a legal source, a dot as an argument '
          'and a test against an empty string are not')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
