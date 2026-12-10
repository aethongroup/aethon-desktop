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

  python3 tools/ci/lint-pipe-status.py            # check against the baseline
  python3 tools/ci/lint-pipe-status.py --write    # rewrite the baseline from what is there now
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


def findings_in(path):
    rel = os.path.relpath(path, ROOT)
    out = []
    for start, block in run_blocks(path):
        if re.search(r'set\s+-\w*o\s+pipefail|set\s+-o\s+pipefail|pipefail', block):
            continue
        if not re.search(r'set\s+-e|set\s+-[a-z]*e', block):
            continue
        for n, line in enumerate(block.split('\n')):
            stripped = line.strip()
            if stripped.startswith('#') or '|' not in stripped:
                continue
            # every stage of every pipeline on the line
            for pipe in re.split(r'\|\|', stripped):
                stages = [s.strip() for s in pipe.split('|')]
                if len(stages) < 2:
                    continue
                last = stages[-1].split()[0] if stages[-1].split() else ''
                if os.path.basename(last) not in MASKING:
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
                if os.path.basename(last) == 'tee' and not is_assignment:
                    used_as_check = True
                else:
                    used_as_check = bool(re.search(r'\|\|\s*(exit|\{|echo)', stripped)) or stripped.startswith('if ') or bool(re.search(r'&&\s*(exit|\{)', stripped))
                if not used_as_check:
                    continue
                out.append({'file': rel, 'line': start + n, 'text': stripped[:200],
                            'why': 'the pipeline reads %s\'s status, not %s\'s' % (os.path.basename(last), stages[0].split()[0] if stages[0].split() else '?')})
                break
    return out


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
    if '--self-test' in argv:
        return self_test()
    workflows = os.path.join(ROOT, '.github', 'workflows')
    if not os.path.isdir(workflows):
        print('COULD-NOT-RUN: no .github/workflows here, so no pipeline was read')
        return COULD_NOT_RUN
    found = []
    for name in sorted(os.listdir(workflows)):
        if name.endswith(('.yml', '.yaml')):
            found.extend(findings_in(os.path.join(workflows, name)))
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
    if new or gone:
        print('RESULT: FAIL - %d new, %d stale, %d frozen, %d moved' % (len(new), len(gone), len(frozen), len(moved)))
        return FAIL
    print('RESULT: PASS - %d frozen finding(s), none new, none stale, %d moved. A pipeline whose status is used as a verdict names the command it is reading, or the step sets pipefail.' % (len(frozen), len(moved)))
    return PASS


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
