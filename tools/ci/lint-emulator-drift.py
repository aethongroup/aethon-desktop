#!/usr/bin/env python3
"""Fail when a workflow configures an emulator inline without saying what machine it asked for.

Why this exists. The shared action (.github/actions/android-emu) declares the shape of the machine in
one place - cores 4, guest RAM from its `memory` input - and emulator-state.sh reads those numbers back
from the guest, so a row can say which machine measured the app. A workflow that calls
reactivecircus/android-emulator-runner itself declares nothing: the guest gets whatever the system
image defaults to, two runs on two images are not the same machine, and no row can tell. On 10 Dec the
back row was read on an emulator that had been killing processes, and nothing in the run said what it
had been given.

So: every workflow file that configures an emulator inline gets a NOTE naming it and what it states.
A file that configures an emulator inline and states neither cores nor RAM is a finding, because the
numbers the app was measured on are then the image's, not anyone's decision.

The ratchet. tools/ci/emulator-inline-files.json lists the files that already do this today. They are
NOT passes - each one is printed as a NOTE on every run, with the count, and the list may only shrink:
a file that starts stating cores and RAM must be removed from it, and this check fails until it is.
A new file that configures an emulator inline has to state both.

Usage:
  python3 tools/ci/lint-emulator-drift.py                # check the repo
  python3 tools/ci/lint-emulator-drift.py --self-test    # prove the check still catches a planted case
"""
import glob
import json
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import findings  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RATCHET = os.path.join(HERE, 'emulator-inline-files.json')

INLINE_ACTION = 'reactivecircus/android-emulator-runner'
INLINE_SHELL = re.compile(r'(?<![-\w])emulator\s+-avd\b')
SHARED = './.github/actions/android-emu'
CORES_KEY = re.compile(r'^\s*cores:\s*\S')
RAM_KEY = re.compile(r'^\s*ram-size:\s*\S')
CORES_FLAG = re.compile(r'(?<![-\w])-cores\s+\S+')
RAM_FLAG = re.compile(r'(?<![-\w])-memory\s+\S+')


def _indent(line):
    return len(line) - len(line.lstrip())


def inline_blocks(lines):
    """Every place this file configures an emulator itself, as (first_line_index, block_lines)."""
    out = []
    for i, line in enumerate(lines):
        if INLINE_ACTION in line:
            # The step's own `with:` block: everything more indented than the `uses:` line.
            base = _indent(line)
            block = []
            # A step's keys (env:, with:) sit at the same indent as its `uses:`, and the next step starts
            # with a dash at that same indent, so "deeper than uses" would stop at `env:` and read a step
            # that states cores and RAM as stating neither. Stop at the next dash or anything shallower.
            for nxt in lines[i + 1:]:
                if not nxt.strip():
                    block.append(nxt)
                    continue
                ind = _indent(nxt)
                if ind < base or (ind == base and nxt.lstrip().startswith('- ')):
                    break
                block.append(nxt)
            out.append((i, block))
        elif INLINE_SHELL.search(line) and not line.lstrip().startswith('#'):
            # A shell launch line, plus its continuations, is its own block.
            block = [line]
            for nxt in lines[i + 1:]:
                block.append(nxt)
                if not nxt.rstrip().endswith('\\'):
                    break
            out.append((i, block))
    return out


def analyse(path):
    # The shared action is the definition of the shape, not a caller of it: its own `cores: 4` and its
    # `-memory` input are the numbers every other file inherits. Reading it as a file that states
    # nothing would put the one place the numbers live in the ratchet.
    if path.replace(os.sep, '/').endswith('/.github/actions/android-emu/action.yml'):
        return None
    with open(path, encoding='utf-8', errors='replace') as fh:
        lines = fh.read().splitlines()
    blocks = inline_blocks(lines)
    if not blocks:
        return None
    stated = {'cores': False, 'ram': False}
    for _, block in blocks:
        for line in block:
            if line.lstrip().startswith('#'):
                continue
            if CORES_KEY.match(line) or CORES_FLAG.search(line):
                stated['cores'] = True
            if RAM_KEY.match(line) or RAM_FLAG.search(line):
                stated['ram'] = True
    return {'path': path, 'cores': stated['cores'], 'ram': stated['ram'],
            'blocks': len(blocks)}


def _rel(path, root):
    try:
        return os.path.relpath(path, root).replace(os.sep, '/')
    except ValueError:
        return path


def findings(targets, ratchet, root=ROOT):
    frozen = set(ratchet)
    bad, seen = [], set()
    for path in targets:
        rel = _rel(path, root)
        a = analyse(path)
        if a is None:
            continue
        seen.add(rel)
        if rel in frozen:
            if a['cores'] and a['ram']:
                bad.append((rel, 'is in the ratchet but now states cores and RAM, so it must come off '
                                  'tools/ci/emulator-inline-files.json - the list may only shrink'))
            continue
        if a['cores'] and a['ram']:
            continue
        missing = [name for name, ok in (('cores', a['cores']), ('RAM', a['ram'])) if not ok]
        bad.append((rel, 'configures an emulator inline and states no ' + ' and no '.join(missing) +
                    ', so the guest got the image\'s default and no row can say what machine measured the app'))
    for rel in sorted(frozen - seen):
        bad.append((rel, 'is listed in tools/ci/emulator-inline-files.json but no longer configures an '
                         'emulator inline, so the entry is stale'))
    return bad


def notes(targets, ratchet, root=ROOT):
    out = []
    frozen = set(ratchet)
    for path in targets:
        rel = _rel(path, root)
        a = analyse(path)
        if a is None:
            continue
        says = []
        says.append('cores ' + ('stated' if a['cores'] else 'NOT stated'))
        says.append('RAM ' + ('stated' if a['ram'] else 'NOT stated'))
        out.append(f'NOTE {rel}: configures the emulator inline, {", ".join(says)}'
                   + (', in the ratchet (not a pass)' if rel in frozen else ''))
    return out


def targets(root=ROOT):
    paths = sorted(glob.glob(os.path.join(root, '.github/workflows/*.yml')))
    paths += sorted(glob.glob(os.path.join(root, '.github/actions/*/action.yml')))
    return paths


def load_ratchet(path=RATCHET):
    if not os.path.exists(path):
        raise SystemExit(f'FAIL: {path} is missing, so nothing says which files are frozen and every '
                         f'inline emulator would read as new')
    with open(path, encoding='utf-8') as fh:
        data = json.load(fh)
    files = data.get('files')
    if not isinstance(files, list):
        raise SystemExit(f'FAIL: {path} has no "files" list, so nothing says which files are frozen')
    return files


def self_test():
    """Plant the shapes and prove they are caught, so this check cannot quietly stop working."""
    root = tempfile.mkdtemp(prefix='emu-drift-')
    wf = os.path.join(root, '.github', 'workflows')
    os.makedirs(wf)

    def write(name, body):
        with open(os.path.join(wf, name), 'w', encoding='utf-8') as fh:
            fh.write(body)

    # 1. inline, states neither -> a finding
    write('neither.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - uses: reactivecircus/android-emulator-runner@v2\n'
        '        with:\n'
        '          api-level: 33\n'
        '          profile: pixel_2\n'))
    # 2. inline, states both -> no finding
    write('both.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - uses: reactivecircus/android-emulator-runner@v2\n'
        '        with:\n'
        '          cores: 4\n'
        '          emulator-options: -no-window -memory 3072 -no-boot-anim\n'))
    # 3. inline, states neither, but frozen -> no finding, and it is printed as a NOTE
    write('frozen.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - uses: reactivecircus/android-emulator-runner@v2\n'
        '        with:\n'
        '          api-level: 33\n'))
    # 4. the shared action only -> not inline at all
    write('shared.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - uses: ./.github/actions/android-emu\n'
        '        with:\n'
        '          script: bash gate.sh\n'))
    # 5. a shell launch line, states RAM but no cores -> a finding naming cores
    write('shell.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - run: |\n'
        '          emulator -avd test -memory 2048 -no-window\n'))
    # 6. frozen but now states both -> a finding: it has to come off the list
    write('now-complete.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - uses: reactivecircus/android-emulator-runner@v2\n'
        '        with:\n'
        '          cores: 2\n'
        '          ram-size: 2048\n'))
    # 7. a description that mentions -memory 3072 outside any emulator block must not count as stated
    write('prose.yml', (
        'jobs:\n  x:\n    steps:\n'
        '      - uses: ./.github/actions/android-emu\n'
        '        with:\n'
        '          extra-emulator-options: -memory 4096\n'
        '      - uses: reactivecircus/android-emulator-runner@v2\n'
        '        with:\n'
        '          api-level: 33\n'))

    pre = '.github/workflows/'
    ratchet = [pre + 'frozen.yml', pre + 'now-complete.yml', pre + 'gone.yml']
    bad = findings(targets(root), ratchet, root=root)
    caught = {rel: why for rel, why in bad}
    problems = []
    if pre + 'neither.yml' not in caught:
        problems.append('an inline emulator that states neither cores nor RAM was not caught')
    if pre + 'both.yml' in caught:
        problems.append('an inline emulator that states cores and RAM was flagged')
    if pre + 'frozen.yml' in caught:
        problems.append('a frozen file was flagged for stating neither - the ratchet is not being honoured')
    if pre + 'shared.yml' in caught:
        problems.append('a file that delegates to the shared action was flagged')
    if pre + 'shell.yml' not in caught or 'cores' not in caught.get(pre + 'shell.yml', ''):
        problems.append('a shell launch that states RAM but not cores was not caught naming cores')
    if pre + 'now-complete.yml' not in caught:
        problems.append('a frozen file that now states both was not caught as stale')
    if pre + 'gone.yml' not in caught:
        problems.append('a ratchet entry that matches no file was not caught as stale')
    # prose.yml is inline and states neither, so it must be caught - and caught for BOTH numbers, which
    # is what proves the -memory it passes to the shared action was not read as its own RAM.
    if pre + 'prose.yml' not in caught or 'no cores and no RAM' not in caught.get(pre + 'prose.yml', ''):
        problems.append('a -memory passed to the shared action was read as the inline emulator stating RAM')
    noted = notes(targets(root), ratchet, root=root)
    if not any(n.startswith('NOTE ' + pre + 'frozen.yml:') for n in noted):
        problems.append('the frozen file was not printed as a NOTE')
    if problems:
        print('FAIL: the emulator-drift check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: the check still catches an inline emulator that states neither cores nor RAM, a shell '
          'launch that states one of them, and a stale ratchet entry - and still ignores the shared '
          'action, a complete inline block, and a frozen file')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    ratchet = load_ratchet()
    files = targets()
    bad = findings(files, ratchet)
    for line in notes(files, ratchet):
        print(line)
    inline = len(notes(files, ratchet))
    neither = sum(1 for n in notes(files, ratchet) if 'NOT stated' in n)
    print(f'emulator-drift: {len(files)} workflow and action file(s) read, {inline} configure an emulator '
          f'inline, {neither} state neither cores nor RAM')
    if bad:
        print(f'FAIL: {len(bad)} finding(s)')
        for rel, why in bad:
            findings.emit(rel, None, why)
        return 1
    print(f'PASS: no new inline emulator is configured without saying what machine it asked for. This is '
          f'not "no drift": {neither} of the {inline} files that configure an emulator inline state neither '
          f'cores nor RAM, they are frozen in tools/ci/emulator-inline-files.json, and that list may only '
          f'shrink. A green here does not mean every workflow states its machine.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
