#!/usr/bin/env python3
"""lint-pipe-status.py - a pipeline's exit status is its last command's, and the last command is usually the
one nobody cares about.

On 10 Dec the row that proves the Al-Mahdi APK is signed read the signature as
`"$APKSIGNER" verify --print-certs -v "$APK" | tee /tmp/certs.txt`. Under `set -e` alone that returns tee's
status, so the check could not fail the row. `set -e; false | tee f` reaches the end and exits 0.

The same shape covers every stage that swallows a status: tee, head, tail, wc, grep -q, cat, sort, uniq. A
gate that reads `aapt2 dump ... | head` cannot tell a dump that worked from one that failed, and a gate that
reads `ls ... | wc -l` cannot tell an empty directory from a missing one.

What this finds: inside a workflow `run:` block that does not set pipefail, a pipeline whose last stage is one
of those commands, where the pipeline is used as a check - it carries `||`, or it sits in an `if`, or the block
sets -e (so its status is meant to stop the step).

A frozen finding is matched on its file and its text, with the line only a hint: a baseline keyed on
file:line turns every line inserted above a finding into a NEW plus a GONE, which is the lint reporting the
tree's bookkeeping instead of the code. A finding whose line moved is printed as MOVED and does not fail.

Two endings, from tools/gate/codes.json: 0 nothing new, 1 a finding that is not in the baseline, 3 the files
could not be read. The baseline may only shrink: a frozen finding that has gone is reported, so the list cannot
rot into a wall of things nobody is fixing.

  python3 tools/ci/lint-pipe-status.py            # the tree-wide COUNT, with the lanes it belongs to
  python3 tools/ci/lint-pipe-status.py --only DIR [--only FILE ...]
                                                  # a lane's own files; fails on that lane's findings
  python3 tools/ci/lint-pipe-status.py --self-test
  python3 tools/ci/lint-pipe-status.py --write    # rewrite the frozen list from what is there now

A LANE RUNS THIS OVER ITS OWN FILES, and that is the wiring: the check fails a build in the workflow that owns
the file, in front of the person who can fix it. One shared tree-wide job that failed on everything would turn
every lane's debt into one lane's red, and the only way to a green would be a frozen list - which grows until
nobody reads it. So the tree-wide run is a count that should reach zero, and the per-lane run is the gate:

    - name: No check in this lane pipes its verdict into a filter
      run: python3 tools/ci/lint-pipe-status.py --only <this lane's dirs and workflows>

Two things this rule learned by being wrong first, kept here because they are the same defect it exists to
catch. sed and awk were excluded as filters whose own status is the interesting one, which is backwards when
the stage before them is the check - the status that is lost is the check's. And a line beginning
`if ! adb ... | grep X | sed ...` put the shell keyword in front of the first stage, so the check looked like a
command called "if" and the rule reported zero on its own shape. A rule that cannot see its own case is the
loudest possible argument for the six cases in --self-test: three that must be found, three that must pass.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = os.path.join(ROOT, 'tools', 'ci', 'pipe-status-baseline.json')
# Stages that consume a status and hand back their own. grep is deliberately absent: `echo "$V" | grep -q X`
# is the ordinary idiom and grep's status IS the answer, so counting it buries the real findings. awk and sed
# are absent for the same reason - they are filters whose own exit code is the interesting one.
MASKING = ('tee', 'head', 'tail', 'wc', 'cat', 'sort', 'uniq')
# sed and awk are filters whose own status is usually the interesting one, so they are only a finding when the
# stage BEFORE them is the check - a matcher, a test, a gate script. That is the shape the EON lane found on
# 2026-12-14: its device drive piped a matcher into sed, sed exited 0, and the refusal the matcher printed
# could never fire. The run said COULD-NOT-RUN and then failed somewhere else, so a broken guard read as the
# app's fault.
FILTERS = ('sed', 'awk')
CHECKERS = ('grep', 'egrep', 'fgrep', 'test', '[', 'cmp', 'diff', 'sha256sum', 'adb', 'python3', 'node')
PASS, FAIL, COULD_NOT_RUN = 0, 1, 3


def run_blocks(path):
    """Yield (start_line, block_text) for each `run: |` block, keeping the line the block starts on so a
    finding names a line a person can open."""
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    i = 0
    while i < len(lines):
        m = re.match(r'^(\s*)run:\s*\|\s*$', lines[i])
        if not m:
            i += 1
            continue
        indent = len(m.group(1))
        start = i + 1
        j = i + 1
        body = []
        while j < len(lines):
            line = lines[j]
            if line.strip() and (len(line) - len(line.lstrip())) <= indent:
                break
            body.append(line)
            j += 1
        yield start + 1, '\n'.join(body)
        i = j


def script_blocks(path):
    """A shell script is one block, and the line numbers are its own.

    A workflow was the only place this lint looked, and the defect the EON lane found on 2026-12-14 lived in a
    script: its device drive piped a matcher into sed, sed exited 0, and the refusal could never fire. A rule
    that only reads workflows cannot see the files where most of the verdicts are decided.
    """
    with open(path, encoding='utf-8', errors='replace') as f:
        lines = f.read().split('\n')
    return [(1, '\n'.join(lines))]


def findings_in(path):
    rel = os.path.relpath(path, ROOT)
    out = []
    blocks = script_blocks(path) if path.endswith(('.sh', '.bash')) else run_blocks(path)
    for start, block in blocks:
        if re.search(r'set\s+-\w*o\s+pipefail|set\s+-o\s+pipefail|pipefail', block):
            continue
        if not re.search(r'set\s+-e|set\s+-[a-z]*e', block):
            continue
        for n, line in enumerate(block.split('\n')):
            stripped = line.strip()
            if stripped.startswith('#') or '|' not in stripped:
                continue
            # `if ! adb ... | grep X | sed ...` puts the keyword in front of the first stage, so the check
            # looked like a command called "if" and nothing was ever found. The keyword is not the command.
            raw = stripped
            stripped = re.sub(r'^(if|elif|while|until)\s+(!\s+)?', '', stripped)
            # every stage of every pipeline on the line
            for pipe in re.split(r'\|\|', stripped):
                stages = [s.strip() for s in pipe.split('|')]
                if len(stages) < 2:
                    continue
                last = stages[-1].split()[0] if stages[-1].split() else ''
                first_stage = stages[0].split()[0] if stages[0].split() else ''
                runs_a_script = (os.path.basename(first_stage) in ('bash', 'sh', 'zsh', 'source', '.')
                                 and any(w.endswith(('.sh', '.bash')) for w in stages[0].split()))
                first_is_check = (os.path.basename(first_stage) in CHECKERS
                                  or first_stage.endswith('.sh') or runs_a_script)
                if os.path.basename(last) in FILTERS and not first_is_check:
                    continue
                if os.path.basename(last) not in MASKING and os.path.basename(last) not in FILTERS:
                    continue
                # A first stage with no status to lose - echo, printf - cannot be masked, so the pipeline is
                # reading the command it means to read and there is nothing here to fix.
                first = stages[0].split()[0] if stages[0].split() else ''
                if os.path.basename(first) in ('echo', 'printf', 'true', ':'):
                    continue
                # `|| true` is a deliberate swallow and it is visible in the line, so it is not a
                # finding here - the finding is a pipeline whose status decides something. Counting the
                # deliberate ones would turn the baseline into an amnesty, which is the thing a frozen
                # list becomes when it stops meaning "this is a defect we know about".
                if re.search(r'\|\|\s*(true|:)\s*(#.*)?$', stripped):
                    continue
                # `| tee` is a finding even on a bare line: tee never masks on purpose, and a bare line in a
                # set -e step means "stop if this fails" - which is exactly what the almahdy signature row
                # meant and could not do. The other stages need a guard or an `if` to count, because a bare
                # `cmd | head` is usually a value read whose status is discarded anyway.
                is_assignment = bool(re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', stripped))
                # A pipeline after a `;` or `then` on the same line is usually being printed inside a branch -
                # `if [ -n "$APK" ]; then unzip -l "$APK" | grep ... | head -14; else ...` - and its status is
                # not a verdict. Only a line that IS the pipeline, or one carrying a guard, is a finding.
                in_branch = bool(re.search(r'(;|\bthen\b)[^|]*\|', stripped)) and not re.search(r'\|\|', stripped)
                if in_branch:
                    continue
                # A bare `check | sed` in a set -e step means "stop if this fails", and sed's zero makes it
                # unstoppable - the same reasoning as tee, and the exact shape the EON lane found.
                if (os.path.basename(last) in ('tee',) + FILTERS) and not is_assignment:
                    used_as_check = True
                else:
                    used_as_check = (bool(re.search(r'\|\|\s*(exit|\{|echo)', raw))
                                     or raw.startswith(('if ', 'elif ', 'while ', 'until '))
                                     or bool(re.search(r'&&\s*(exit|\{)', raw)))
                if not used_as_check:
                    continue
                out.append({'file': rel, 'line': start + n, 'text': stripped[:200],
                            'why': 'the pipeline reads %s\'s status, not %s\'s' % (os.path.basename(last), stages[0].split()[0] if stages[0].split() else '?')})
                break
    return out


def self_test_rules():
    """Prove the rule catches the shape, proves the sentence a person reads survives, and does not fire on the
    three shapes that are correct.

    A case that exits non-zero for some other reason is not evidence the guard works, so every finding case
    also asserts the sentence, and every positive case must pass on its own.
    """
    import tempfile
    tmp = tempfile.mkdtemp()
    ok = total = 0

    def case(name, body, want_findings, want_text=None):
        nonlocal ok, total
        path = os.path.join(tmp, 'case%d.sh' % total)
        with open(path, 'w', encoding='utf-8') as f:
            f.write('#!/bin/sh\n' + body + '\n')
        got = findings_in(path)
        total += 1
        good = len(got) == want_findings and (want_text is None or any(want_text in g['text'] for g in got))
        if good:
            ok += 1
            print('ok   %s' % name)
        else:
            print('FAIL %s: %d finding(s), wanted %d%s' % (name, len(got), want_findings,
                                                           '' if want_text is None else ' carrying %r' % want_text))
            for g in got:
                print('       %s' % g['text'])

    case('a matcher piped into sed loses the refusal',
         'set -e\nif ! adb shell dumpsys window | grep Something | sed "s/^/  /" >/dev/null; then\n'
         '  echo "COULD-NOT-RUN: nothing matched"\n  exit 3\nfi',
         1, 'sed')
    case('a gate script piped into sed loses its exit 3',
         'set -e\nbash tools/release/apk-install-proof.sh --apk x.apk | sed "s/^/  /"',
         1, 'sed')
    case('a check piped into tee loses its status',
         'set -e\n"$APKSIGNER" verify --print-certs -v "$APK" | tee /tmp/certs.txt',
         1, 'tee')
    case('the verdict is taken first, then the text is piped - the fix',
         'set -e\nOUT=$(bash tools/release/apk-install-proof.sh --apk x.apk) || rc=$?\n'
         'printf "%s\\n" "$OUT" | sed "s/^/  /"\n[ "${rc:-0}" = 0 ] || exit $rc',
         0)
    case('a value echoed into grep -q is the ordinary idiom',
         'set -e\necho "$V" | grep -q X',
         0)
    case('pipefail hands the status back, so there is nothing to lose',
         'set -euo pipefail\nbash tools/release/apk-install-proof.sh --apk x.apk | sed "s/^/  /"',
         0)
    print('self-test: %d/%d' % (ok, total))
    return 0 if ok == total else 1


def tkey(f):
    """What a finding is, for matching purposes: the file it is in and the line, not where the line sits."""
    return '%s\n%s' % (f['file'], ' '.join(f['text'].split()))


def compare(found, frozen):
    """Match on file plus text, in line order within a key. Returns (new, gone, moved)."""
    cur, old = {}, {}
    for f in sorted(found, key=lambda f: (f['file'], f['line'])):
        cur.setdefault(tkey(f), []).append(f)
    for f in sorted(frozen, key=lambda f: (f['file'], f['line'])):
        old.setdefault(tkey(f), []).append(f)
    new, gone, moved = [], [], []
    for k in set(cur) | set(old):
        c, o = cur.get(k, []), old.get(k, [])
        for a, b in zip(c, o):
            if a['line'] != b['line']:
                moved.append((b, a))
        new.extend(c[len(o):])
        gone.extend(o[len(c):])
    return new, gone, moved


def self_test():
    """Plant each fault in the matching and watch it be reported as that fault, not as another."""
    f = lambda line, text, file='.github/workflows/a.yml': {'file': file, 'line': line, 'text': text, 'why': 'x'}
    cases = [
        ('moved line is not a new finding',
         [f(197, 'X=$(foo | tee out.txt)')], [f(149, 'X=$(foo | tee out.txt)')], 0, 0, 1),
        ('a new pipeline is a new finding',
         [f(10, 'A=$(a | tee a.txt)'), f(20, 'B=$(b | tee b.txt)')],
         [f(10, 'A=$(a | tee a.txt)')], 1, 0, 0),
        ('a frozen finding that went is gone',
         [f(10, 'A=$(a | tee a.txt)')], [f(10, 'A=$(a | tee a.txt)'), f(30, 'C=$(c | tee c.txt)')], 0, 1, 0),
        ('two identical lines, one removed, is one gone',
         [f(10, 'X=$(foo | tee o.txt)')], [f(10, 'X=$(foo | tee o.txt)'), f(20, 'X=$(foo | tee o.txt)')], 0, 1, 0),
        ('the same text in another file is new, and the old one is gone',
         [f(10, 'X=$(foo | tee o.txt)', '.github/workflows/b.yml')],
         [f(10, 'X=$(foo | tee o.txt)', '.github/workflows/a.yml')], 1, 1, 0),
    ]
    failures = 0
    for name, found, frozen, want_new, want_gone, want_moved in cases:
        new, gone, moved = compare(found, frozen)
        got = (len(new), len(gone), len(moved))
        ok = got == (want_new, want_gone, want_moved)
        print('  %-58s %s%s' % (name, got, '' if ok else '  FAILED (wanted %s)' % ((want_new, want_gone, want_moved),)))
        failures += 0 if ok else 1
    print('')
    print('self-test: %s' % ('all cases behaved' if not failures else 'FAILED on %d case(s)' % failures))
    return FAIL if failures else PASS


def main(argv):
    # PER LANE, NOT ONE SHARED JOB. A single tree-wide check owned by one lane turns 51 other lanes' debt into
    # that lane's red, which is what makes freezing look like the only way to a green - and a frozen list
    # grows until nobody reads it. With --only a lane runs the rule over the files it owns and fails on its
    # own findings, in the workflow that owns them, in front of the person who can fix them. The tree-wide
    # run stays as a count with the per-lane breakdown, and a number is allowed to be above zero.
    only = [argv[i + 1] for i, a in enumerate(argv[:-1]) if a == '--only']
    if only:
        files = []
        for spec in only:
            path = os.path.join(ROOT, spec)
            if os.path.isdir(path):
                for root, _dirs, names in os.walk(path):
                    for name in sorted(names):
                        if name.endswith(('.sh', '.bash', '.yml', '.yaml')):
                            files.append(os.path.join(root, name))
            elif os.path.isfile(path):
                files.append(path)
            else:
                print('COULD-NOT-RUN: --only %s is not a file or a directory here, so nothing was read' % spec)
                return COULD_NOT_RUN
        found = []
        for path in files:
            found.extend(findings_in(path))
        for f in found:
            print('FAIL %s:%d  %s\n     %s' % (f['file'], f['line'], f['why'], f['text']))
        if found:
            print('RESULT: FAIL - %d pipeline(s) in this lane read a filter\'s status instead of the check\'s. '
                  'Take the verdict into a variable first, then pipe the text.' % len(found))
            return FAIL
        print('RESULT: PASS - %d file(s) read, no pipeline in this lane loses the status it decides on' % len(files))
        return PASS
    if '--self-test' in argv:
        rules = self_test_rules()
        compare_ok = self_test()
        return PASS if rules == PASS and compare_ok == PASS else FAIL
    workflows = os.path.join(ROOT, '.github', 'workflows')
    if not os.path.isdir(workflows):
        print('COULD-NOT-RUN: no .github/workflows here, so no pipeline was read')
        return COULD_NOT_RUN
    found = []
    for name in sorted(os.listdir(workflows)):
        if name.endswith(('.yml', '.yaml')):
            found.extend(findings_in(os.path.join(workflows, name)))
    # The scripts too: the defect the EON lane found on 2026-12-14 was in a device drive, not in a workflow.
    scripts = []
    for root, _dirs, files in os.walk(os.path.join(ROOT, 'tools')):
        for name in sorted(files):
            if name.endswith(('.sh', '.bash')):
                scripts.append(os.path.join(root, name))
    for path in scripts:
        found.extend(findings_in(path))
    if '--write' in argv:
        json.dump({'note': 'Frozen findings for lint-pipe-status.py, matched on file and text with the line as a hint. This list may only shrink.',
                   'findings': sorted(found, key=lambda f: (f['file'], f['line']))},
                  open(BASE, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        print('wrote %d frozen finding(s) to %s' % (len(found), os.path.relpath(BASE, ROOT)))
        return PASS

    if not os.path.isfile(BASE):
        print('COULD-NOT-RUN: the baseline %s is missing, so nothing was compared' % os.path.relpath(BASE, ROOT))
        return COULD_NOT_RUN
    frozen = json.load(open(BASE, encoding='utf-8'))['findings']
    new, gone, moved = compare(found, frozen)
    for b, a in moved:
        print('MOVED %s:%d -> %d  the same finding, with lines inserted above it; the baseline may keep its line or --write re-points it' % (a['file'], b['line'], a['line']))
    for f in new:
        print('NEW   %s:%d  %s\n      %s' % (f['file'], f['line'], f['why'], f['text']))
    for f in gone:
        print('GONE  %s:%d  a frozen finding is no longer there - remove it from the baseline so the list keeps shrinking' % (f['file'], f['line']))
    # A COUNT, NOT A GATE. The number is the thing that should reach zero, and it is printed per lane so the
    # reader can see whose it is. Each lane's own workflow is where it fails.
    by_lane = {}
    for f in found:
        lane = f['file'].split('/')[0] if f['file'].startswith('tools/') else 'workflows'
        by_lane[lane] = by_lane.get(lane, 0) + 1
    print('COUNT: %d pipeline(s) in this tree read a filter\'s status instead of the check\'s: %s'
          % (len(found), ', '.join('%s %d' % (k, v) for k, v in sorted(by_lane.items(), key=lambda kv: -kv[1]))))
    if new or gone:
        print('NOTE: %d new and %d stale against the frozen list - the frozen list is the old record and it may '
              'only shrink; the per-lane runs are what fail a build.' % (len(new), len(gone)))
        return FAIL
    print('RESULT: PASS - %d frozen finding(s), none new, none stale, %d moved. A pipeline whose status is used as a verdict names the command it is reading, or the step sets pipefail.' % (len(frozen), len(moved)))
    return PASS


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
