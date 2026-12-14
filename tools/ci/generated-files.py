#!/usr/bin/env python3
"""A generated file says it is generated, and the build refuses when it differs from its sources.

Two failures on 2026-12-12, both of which passed every check the fleet had:

  - Al-Hayat's lane put its reason-code work into app/app.html. That file is not the source:
    build.mjs reads src/app.js and writes dist/al-hayat.html, then copies it into site/index.html
    and app/app.html. The next build would have overwritten the change and shipped an APK without
    it, and nothing would have complained.
  - Another lane hand-wrote a build id into index.html and VERSION and compared the two hand-written
    values against each other, so the check could not fail.

One rule covers both. Every file a build or stamp step writes carries, in its first lines:

    generated: source=<path[,path...]> command=<shell command>

in whatever comment syntax the file already uses, and this gate walks the files carrying that line,
regenerates each one from its sources in a scratch copy of the tree, and fails on any difference -
naming the file, its source, and the number of bytes that differ. A hand edit is caught at commit
time, and a copy nobody touched is caught when its source moves.

The two directions are the point, so both are fixtures (--self-test): a byte changed in the output
must go red naming the output, and a change in the source alone must go red naming the same output.
A rule that fires on only one direction leaves the same blind spot it was written to close.

A command this gate cannot run (not a repo-relative script that exists, needs the network) is
COULD-NOT-RUN for that file, never a pass: a generated file whose freshness was not measured must
not read as fresh.

  python3 tools/ci/generated-files.py                # the tree this file lives in
  python3 tools/ci/generated-files.py --root DIR
  python3 tools/ci/generated-files.py --self-test
exit: 0 every generated file matches its sources; 1 a difference; 3 something could not be measured
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

MARK = re.compile(r'generated:\s*source=(\S+)\s+command=(.+?)(?:\s*-->|\s*\*/|\s*$)', re.M)
SKIP_DIRS = {'.git', 'node_modules', 'dist', 'build', '.venv', 'venv', '__pycache__'}
HEADER_WINDOW = 20
RUN_TIMEOUT = 180


REGISTRY = 'generated-files.json'


def registered(root):
    """Files declared in generated-files.json: the existing generators, which must not be edited to
    carry a marker. One list, in the repository root, so a new generated file is declared in the same
    place a reader looks."""
    path = os.path.join(root, REGISTRY)
    if not os.path.exists(path):
        return []
    with open(path) as fh:
        data = json.load(fh)
    out = []
    for entry in data.get('generated', []):
        target = entry.get('file')
        sources = entry.get('source') or []
        command = entry.get('command')
        if not target or not command:
            print(f'COULD-NOT-RUN: {REGISTRY} entry {entry!r} names no file or no command')
            continue
        out.append((os.path.join(root, target), sources, command))
    return out


def candidates(root):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            path = os.path.join(dirpath, name)
            try:
                with open(path, 'r', encoding='utf-8', errors='replace') as fh:
                    head = ''.join(fh.readline() for _ in range(HEADER_WINDOW))
            except OSError:
                continue
            if 'generated: source=' not in head:
                continue
            # Documentation that explains the convention writes it with a placeholder
            # (generated: source=<paths>), and a placeholder is not a declaration. Only a marker whose
            # source looks like a path is read, so the prose that describes this rule cannot trip it.
            if 'generated: source=<' in head:
                continue
            yield path, head


def parse(head):
    m = MARK.search(head)
    if not m:
        return None
    sources = [s.strip() for s in m.group(1).split(',') if s.strip()]
    command = m.group(2).strip()
    return sources, command


def runnable(command, root):
    """A command is runnable when its script is repo-relative and exists. Nothing else is executed."""
    first = command.split()[0]
    if first in ('node', 'python3', 'bash', 'sh'):
        rest = command.split()[1:2]
        if not rest:
            return False, 'the command names no script'
        script = rest[0]
    else:
        script = first
    if os.path.isabs(script) or script.startswith('~'):
        return False, f'the command runs {script}, which is not a path inside this tree'
    if not os.path.exists(os.path.join(root, script)):
        return False, f'the command runs {script}, which does not exist in this tree'
    return True, ''


def regenerate(root, command, target, scratch):
    """Copy the tree, run the command in the copy, and return the regenerated bytes of target."""
    copy = os.path.join(scratch, 'tree')
    shutil.copytree(root, copy, ignore=shutil.ignore_patterns(*SKIP_DIRS), symlinks=True)
    env = dict(os.environ, GENERATED_FILES_SCRATCH='1')
    proc = subprocess.run(command, shell=True, cwd=copy, env=env, timeout=RUN_TIMEOUT,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    rel = os.path.relpath(target, root)
    fresh = os.path.join(copy, rel)
    if not os.path.exists(fresh):
        return None, f'the command exited {proc.returncode} and left no {rel}'
    with open(fresh, 'rb') as fh:
        return fh.read(), f'exit {proc.returncode}'


def first_difference(a, b):
    for i in range(min(len(a), len(b))):
        if a[i] != b[i]:
            return i
    return min(len(a), len(b))


def check(root):
    bad = 0
    could = 0
    seen = 0
    subjects = []
    for path, head in sorted(candidates(root)):
        parsed = parse(head)
        if not parsed:
            print(f'COULD-NOT-RUN: {os.path.relpath(path, root)} carries "generated: source=" but not a source and command this gate can read')
            could += 1
            continue
        subjects.append((path, parsed[0], parsed[1]))
    subjects.extend(registered(root))
    # One run per command, not per file: five products share sync-installer-check, and copying the tree
    # and regenerating five times to learn the same thing is how a gate becomes too slow to keep.
    by_command = {}
    for path, sources, command in subjects:
        by_command.setdefault(command, []).append((path, sources))
    for command, group in by_command.items():
      for path, sources in group:
          rel = os.path.relpath(path, root)
          missing = [s for s in sources if not os.path.exists(os.path.join(root, s))]
          if missing:
              print(f'COULD-NOT-RUN: {rel} names sources that are not in this tree: {", ".join(missing)}')
              could += 1
              continue
          ok, why = runnable(command, root)
          if not ok:
              print(f'COULD-NOT-RUN: {rel}: {why}')
              could += 1
              continue
          seen += 1
          with tempfile.TemporaryDirectory() as scratch:
              fresh, note = regenerate(root, command, path, scratch)
          if fresh is None:
              print(f'COULD-NOT-RUN: {rel}: {note}')
              could += 1
              continue
          with open(path, 'rb') as fh:
              committed = fh.read()
          if fresh != committed:
              at = first_difference(fresh, committed)
              bad += 1
              print(f'FAIL: {rel} differs from what {command} produces from {", ".join(sources)}: '
                    f'{abs(len(fresh) - len(committed))} byte(s) of length difference, first difference at byte {at} '
                    f'(committed {len(committed)}, regenerated {len(fresh)})')
          else:
              print(f'ok: {rel} matches its sources ({len(committed)} bytes)')
    print(f'generated files: {seen} regenerated, {bad} differ, {could} could not be measured')
    if bad:
        return 1
    if could:
        return 3
    return 0


FIXTURE_BUILD = """#!/usr/bin/env bash
set -euo pipefail
src=$(cat src.txt)
{ printf '%s\\n' '<!-- generated: source=src.txt command=bash build.sh -->'; printf 'value: %s\\n' "$src"; } > out.txt
"""


def self_test():
    n = bad = 0
    with tempfile.TemporaryDirectory() as root:
        def write(name, text, mode=0o644):
            path = os.path.join(root, name)
            with open(path, 'w') as fh:
                fh.write(text)
            os.chmod(path, mode)
            return path

        write('src.txt', 'one\n')
        write('build.sh', FIXTURE_BUILD, 0o755)

        def regenerate_now():
            subprocess.run('bash build.sh', shell=True, cwd=root, check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        def case(name, want_rc, want_text):
            nonlocal n, bad
            n += 1
            out = check(root)
            printed = out
            if out != want_rc or (want_text and want_text not in LAST_OUTPUT[0]):
                bad += 1
                print(f'SELF-TEST FAIL {name}: exit {out}, wanted {want_rc}; wanted text {want_text!r}')
                print('\n'.join('    ' + l for l in LAST_OUTPUT[0].splitlines()))
            else:
                print(f'PASS self-test: {name} -> exit {out}, and it named out.txt')

        LAST_OUTPUT = ['']
        real_check = check

        def capturing_check(r):
            import io
            import contextlib
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = real_check(r)
            LAST_OUTPUT[0] = buf.getvalue()
            return rc

        globals()['check'] = capturing_check
        try:
            regenerate_now()
            case('fresh-output-is-green', 0, 'ok: out.txt matches its sources')

            # Direction one: the output is edited by hand.
            with open(os.path.join(root, 'out.txt'), 'a') as fh:
                fh.write('hand edit\n')
            case('hand-edited-output-goes-red', 1, 'FAIL: out.txt differs')
            regenerate_now()
            case('regenerating-clears-it', 0, 'ok: out.txt matches its sources')

            # Direction two: the source moves and the output is left alone.
            write('src.txt', 'two\n')
            case('stale-output-goes-red', 1, 'FAIL: out.txt differs')

            # And a file whose generator cannot be run is not a pass. The tree is regenerated first so
            # that the only thing left to report is the one that could not be measured.
            regenerate_now()
            write('odd.txt', '<!-- generated: source=src.txt command=node tools/absent.mjs -->\n')
            case('unrunnable-generator-is-could-not-run', 3, 'COULD-NOT-RUN: odd.txt')
        finally:
            globals()['check'] = real_check
    if bad:
        print(f'SELF-TEST FAILED: {bad} of {n} cases did not behave')
        return 1
    print(f'SELF-TEST PASS: {n} cases - a hand-edited output goes red naming the file, a source that '
          f'moved with the output left alone goes red naming the same file, regenerating clears it, and a '
          f'generator this gate cannot run is COULD-NOT-RUN rather than a pass')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.getcwd()
    if '--root' in argv:
        root = os.path.abspath(argv[argv.index('--root') + 1])
    return check(root)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
