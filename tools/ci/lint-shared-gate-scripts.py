#!/usr/bin/env python3
"""A gate script is shared or it is a copy, and a gate that cannot measure exits 3 - never 0, never 1.

Two rules, both learned from the same afternoon.

1. A COPY IS A FINDING. A file whose name matches a script under tools/ci, tools/release or gate-common,
   but which lives somewhere else in the tree, is a copy of a shared gate script. Point at the shared file
   instead. The copies in this tree today have drifted a long way: three opening.sh copies differ from
   tools/release/gate/opening.sh by 503, 388 and 417 lines, and window-dots.mjs by 493 - which means every
   fix to the shared one stopped at the tree it was made in. A copy that is deliberately a fork gets its
   own name and a sentence saying so; a copy that shares a name is a version that will silently fall behind.

2. AN ABSENT TOOL IS EXIT 3. When a gate cannot measure because a binary is missing, the run is
   COULD-NOT-RUN: exit 3. Exiting 1 turns "the instrument was not there" into "the product failed", which is
   the red-about-the-product that rule 8 of gate-common/gate-rules.md forbids; exiting 0 turns it into a
   pass. The tree's own helper is tools/ci/require-binaries.sh, and the failure branch must end in exit 3.
   A branch that calls a could-not-run helper (stop, not_measured, gate_could_not_run, could_not_run,
   unmeasured) is fine, because those exit 3 by their own contract.

The baseline, tools/ci/shared-gate-scripts-baseline.json, holds what was already there. It may only shrink:
a new finding fails, and a baselined one that disappears fails too, because an entry left behind after its
finding is fixed is an amnesty - a revert would match it again and pass silently.

    python3 tools/ci/lint-shared-gate-scripts.py
    python3 tools/ci/lint-shared-gate-scripts.py --write
    python3 tools/ci/lint-shared-gate-scripts.py --self-test
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import findings  # noqa: E402

SHARED_DIRS = ('tools/ci/', 'tools/release/', 'gate-common/')
SHARED_EXT = ('.sh', '.py', '.mjs', '.js')
BASELINE = 'tools/ci/shared-gate-scripts-baseline.json'
CNR_HELPERS = ('stop', 'not_measured', 'gate_could_not_run', 'could_not_run', 'unmeasured',
               'couldnot', 'harness_missing')
GATE_MARKS = ('COULD-NOT-RUN', 'FAIL:', 'GATE:')


def tracked(root):
    out = subprocess.run(['git', '-C', root, 'ls-files'], capture_output=True, text=True)
    if out.returncode == 0:
        return [f for f in out.stdout.split('\n') if f]
    # gate-vs-base runs this gate against an EXPORTED copy of the base, which is a tree and not a
    # repository, so git cannot list it. Until 11 December that ended the base run with exit 1 and the
    # line "COULD-NOT-RUN: git could not list the tree" - an exit code the wrapper reads as a real red
    # with no findings, so every push was told it had introduced this gate's findings. Walking the tree
    # is the same list for an export, which has no untracked files by construction, and the note keeps
    # the difference visible instead of silent.
    files = []
    for base, dirs, names in os.walk(root):
        dirs[:] = [d for d in dirs if d not in ('.git', 'node_modules')]
        for n in names:
            files.append(os.path.relpath(os.path.join(base, n), root).replace(os.sep, '/'))
    if not files:
        print('COULD-NOT-RUN: neither git nor a walk of %s found a file, so no script was read' % root)
        raise SystemExit(3)
    print('note: git could not list %s (%s), so this run walked the tree instead: %d file(s)'
          % (root, (out.stderr or '').strip()[:80] or 'no error text', len(files)))
    return files


def copies(root, files):
    """A tracked file whose basename is a shared GATE script's, but which is not that script.

    Only a shared file that prints verdicts - or that lives in a gate directory - can be a gate script
    worth calling rather than copying. A worker.js in a product tree shares a name with a worker.js under
    tools/ and is nobody's copy; that is why the canonical has to look like a gate before the name counts.
    """
    shared = {}
    for f in files:
        if not (f.startswith(SHARED_DIRS) and f.endswith(SHARED_EXT)):
            continue
        path = os.path.join(root, f)
        looks_like_gate = '/gate/' in f or f.startswith('tools/ci/')
        if not looks_like_gate and os.path.exists(path):
            text = open(path, encoding='utf-8', errors='replace').read()
            looks_like_gate = any(m in text for m in GATE_MARKS)
        if looks_like_gate:
            shared.setdefault(os.path.basename(f), []).append(f)
    found = []
    for f in files:
        if not f.endswith(SHARED_EXT):
            continue
        b = os.path.basename(f)
        if b in shared and f not in shared[b]:
            found.append({'rule': 'copy', 'file': f, 'line': 0,
                          'text': 'a copy of %s' % sorted(shared[b])[0],
                          'why': 'a shared gate script is called, not copied - a copy falls behind the file it came from'})
    return found


def missing_tool_exits(root, files):
    """A missing-tool branch that does not end in exit 3, in a script that prints verdicts."""
    found = []
    for f in files:
        if not f.endswith('.sh') or f.startswith(SHARED_DIRS) and os.path.basename(f) == 'require-binaries.sh':
            continue
        path = os.path.join(root, f)
        if not os.path.exists(path):
            continue
        text = open(path, encoding='utf-8', errors='replace').read()
        if not any(m in text for m in GATE_MARKS):
            continue
        # Read the real lines, so a finding names a line a person can open, and let the failure branch run
        # over the next few lines - `|| {`, the echo, then the exit - without renumbering anything.
        lines = text.split('\n')
        # A script may spell could-not-run as a helper of its own - `cannot() { echo ...; exit 3; }` - and
        # calling it is an exit 3. Resolving the file's own helpers stops the check from flagging the
        # cleanest spelling of the rule it exists to enforce, which is what it did to
        # emulator-provenance-gate.sh on 2026-12-11.
        local_exits = {}
        for d in re.finditer(r'^\s*([A-Za-z_][A-Za-z0-9_]*)\s*\(\)\s*\{(.*)$', text, re.M):
            m = re.search(r'exit\s+(\d+)', d.group(2))
            if m:
                local_exits[d.group(1)] = m.group(1)
        for n, line in enumerate(lines, 1):
            s = line.strip().rstrip('\\').strip()
            if s.startswith('#'):
                continue
            if 'require-binaries.sh' in s and 'require-binaries.sh [' not in s:
                pass
            elif not re.search(r'command -v [^|]*', s) and not re.match(r'(?:\.|source)\s+\S', s):
                continue
            if not re.search(r'no\s+\w|not (found|installed)|missing|cannot measure|could not', s, re.I):
                continue
            window = ' '.join([s] + [x.strip().rstrip('\\').strip() for x in lines[n:n + 3]])
            if any(re.search(r'\b%s\b' % h, window) for h in CNR_HELPERS):
                continue
            if re.search(r'exit\s+"?\$\{?GATE_COULD_NOT_RUN', window):
                continue
            # A function returns rather than exits, and a row-based gate prints its verdict instead of
            # ending the process: both are could-not-run, spelled the way that script spells it.
            if re.search(r'return\s+(3|"?\$\{?GATE_COULD_NOT_RUN)', window):
                continue
            if 'COULD-NOT-RUN' in window:
                continue
            # A helper of this file's own is an exit with a name. Checked here, after every way the branch
            # can already say could-not-run, so a helper call cannot turn a correct branch into a finding.
            helper = next((h for h in local_exits if re.search(r'\b%s\b' % re.escape(h), window)), None)
            if helper is not None:
                if local_exits[helper] == '3':
                    continue
                found.append({'rule': 'absent-tool-exit-' + local_exits[helper], 'file': f, 'line': n, 'text': s[:200],
                              'why': 'a tool that is absent is could-not-run: exit 3, not %s (through %s)' % (local_exits[helper], helper)})
                continue
            ex = re.search(r'exit\s+(\d+)', window)
            if ex is None:
                found.append({'rule': 'absent-tool-no-exit', 'file': f, 'line': n, 'text': s[:200],
                              'why': 'a missing tool has no exit here, so the run ends with whatever the next command says'})
            elif ex.group(1) != '3':
                found.append({'rule': 'absent-tool-exit-' + ex.group(1), 'file': f, 'line': n, 'text': s[:200],
                              'why': 'a tool that is absent is could-not-run: exit 3, not %s' % ex.group(1)})
    return found


def scan(root):
    files = tracked(root)
    return copies(root, files) + missing_tool_exits(root, files)


def key(f):
    return '%s|%s|%s' % (f['rule'], f['file'], ' '.join(f['text'].split()))


def compare(found, frozen):
    cur, old = {}, {}
    for f in found:
        cur.setdefault(key(f), []).append(f)
    for f in frozen:
        old.setdefault(key(f), []).append(f)
    new = [f for k in cur for f in cur[k][len(old.get(k, [])):]]
    gone = [f for k in old for f in old[k][len(cur.get(k, [])):]]
    return new, gone


def self_test():
    root = tempfile.mkdtemp(prefix='shared-gate-')
    try:
        os.makedirs(os.path.join(root, 'tools', 'ci'))
        os.makedirs(os.path.join(root, 'tools', 'release', 'gate'))
        os.makedirs(os.path.join(root, 'a-lane', 'gate'))
        open(os.path.join(root, 'tools', 'ci', 'require-binaries.sh'), 'w').write('#!/bin/sh\nexit 3\n')
        open(os.path.join(root, 'tools', 'release', 'gate', 'opening.sh'), 'w').write('#!/bin/sh\necho GATE: x\n')
        subprocess.run(['git', 'init', '-q', root], check=True)
        subprocess.run(['git', '-C', root, 'add', '-A'], check=True)

        cases = {
            'clean-gate': '#!/bin/sh\necho "COULD-NOT-RUN: no adb"\nexit 3\n',
            'exit-1-on-missing': '#!/bin/sh\ncommand -v magick >/dev/null || { echo "FAIL: no ImageMagick"; exit 1; }\n',
            'helper-branch': '#!/bin/sh\nbash tools/ci/require-binaries.sh --no-install adb || stop "this gate cannot measure without adb"\n',
            'require-exit-1': '#!/bin/sh\nbash tools/ci/require-binaries.sh --no-install adb || { echo "FAIL: no adb"; exit 1; }\n',
            'source-exit-1': '#!/bin/sh\n. tools/ci/gate-codes.sh || { echo "FAIL: no gate-codes.sh, so this gate cannot report a verdict"; exit 1; }\n',
            'source-exit-3': '#!/bin/sh\n. tools/ci/gate-codes.sh || { echo "COULD-NOT-RUN: no gate-codes.sh"; exit 3; }\n',
            'copy': '#!/bin/sh\necho "GATE: copy"\n',
            'local-helper-3': '#!/bin/sh\ncannot() { echo "FAIL: $*"; exit 3; }\ncommand -v gh >/dev/null 2>&1 || cannot "gh is not on this machine, so no log could be read"\n',
            'local-helper-1': '#!/bin/sh\ncannot() { echo "FAIL: $*"; exit 1; }\ncommand -v gh >/dev/null 2>&1 || cannot "gh is not on this machine, so no log could be read"\n',
        }
        failures = []

        def run(name, body, target, expect):
            path = os.path.join(root, target)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, 'w').write(body)
            subprocess.run(['git', '-C', root, 'add', '-A'], check=True)
            found = scan(root)
            mine = [f for f in found if f['file'] == target]
            kinds = sorted({f['rule'] for f in mine})
            ok = kinds == sorted(expect)
            print('  %-20s %-24s %s' % (name, ','.join(kinds) or 'none', 'ok' if ok else 'FAILED (wanted %s)' % (sorted(expect),)))
            if not ok:
                failures.append(name)
            os.remove(path)
            subprocess.run(['git', '-C', root, 'rm', '-q', '--cached', target], check=False)

        run('clean gate', cases['clean-gate'], 'a-lane/gate/clean.sh', [])
        run('exit 1 on missing', cases['exit-1-on-missing'], 'a-lane/gate/mark.sh', ['absent-tool-exit-1'])
        run('could-not-run helper', cases['helper-branch'], 'a-lane/gate/helper.sh', [])
        run('require-binaries 1', cases['require-exit-1'], 'a-lane/gate/req.sh', ['absent-tool-exit-1'])
        run('source exits 1', cases['source-exit-1'], 'a-lane/gate/src1.sh', ['absent-tool-exit-1'])
        run('source exits 3', cases['source-exit-3'], 'a-lane/gate/src3.sh', [])
        run('copy of shared', cases['copy'], 'a-lane/gate/opening.sh', ['copy'])
        # The planted pair: a file-local helper that exits 3 is a could-not-run and must not be a finding;
        # the same helper exiting 1 must be one. A rule that only ever passes is not proved.
        run('local helper exits 3', cases['local-helper-3'], 'a-lane/gate/local3.sh', [])
        run('local helper exits 1', cases['local-helper-1'], 'a-lane/gate/local1.sh', ['absent-tool-exit-1'])

        # the baseline may hold what is already there, and may not silently lose it
        open(os.path.join(root, 'a-lane', 'gate', 'old.sh'), 'w').write(cases['exit-1-on-missing'])
        subprocess.run(['git', '-C', root, 'add', '-A'], check=True)
        found = scan(root)
        frozen = [f for f in found if f['file'] == 'a-lane/gate/old.sh']
        new, gone = compare(found, frozen)
        ok = not [f for f in new if f['file'] == 'a-lane/gate/old.sh'] and not [f for f in gone if f['file'] == 'a-lane/gate/old.sh']
        print('  %-20s %-24s %s' % ('baselined', 'none', 'ok' if ok else 'FAILED'))
        failures += [] if ok else ['baselined']
        os.remove(os.path.join(root, 'a-lane', 'gate', 'old.sh'))
        subprocess.run(['git', '-C', root, 'rm', '-q', '--cached', 'a-lane/gate/old.sh'], check=False)
        new, gone = compare(scan(root), frozen)
        ok = [f['file'] for f in gone] == ['a-lane/gate/old.sh']
        print('  %-20s %-24s %s' % ('vanished', 'baseline-vanished' if ok else 'none', 'ok' if ok else 'FAILED'))
        failures += [] if ok else ['vanished']

        print('')
        print('self-test: %s' % ('all cases behaved' if not failures else 'FAILED on ' + ', '.join(failures)))
        return 1 if failures else 0
    finally:
        shutil.rmtree(root, ignore_errors=True)


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    found = scan(root)
    if '--write' in argv:
        json.dump({'note': 'Shared gate scripts: copies of a shared script, and missing-tool branches that do '
                           'not exit 3. This list may only shrink.',
                   'findings': sorted(found, key=lambda f: (f['file'], f['line']))},
                  open(os.path.join(root, BASELINE), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        print('wrote %d frozen finding(s) to %s' % (len(found), BASELINE))
        return 0
    base = os.path.join(root, BASELINE)
    if not os.path.isfile(base):
        print('COULD-NOT-RUN: the baseline %s is missing, so nothing was compared' % BASELINE)
        return 3
    frozen = json.load(open(base, encoding='utf-8'))['findings']
    new, gone = compare(found, frozen)
    for f in new:
        findings.emit(f['file'], f['line'], 'NEW  %s :: %s' % (f['why'], f['text']))
    for f in gone:
        findings.emit(f['file'], f['line'],
                      'GONE  frozen and no longer there - remove it from the baseline so the list keeps shrinking')
    if new or gone:
        print('RESULT: FAIL - %d new, %d stale, %d frozen' % (len(new), len(gone), len(frozen)))
        return 1
    print('RESULT: PASS - %d frozen finding(s), none new, none stale. No copy of a shared gate script, and every '
          'absent-tool branch exits 3.' % len(frozen))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
