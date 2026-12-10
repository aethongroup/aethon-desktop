#!/usr/bin/env python3
"""Which lane READMEs still restate a gate rule of their own, and which do not point at the list.

The rules that are true of every gate live in gate-common/gate-rules.md. Each lane keeps what is specific
to its own device and product, and points at the shared list for the rest.

On 2026-12-10 five lanes kept five copies of the rules, and two of them kept a numbered rule set beside a
pointer at the shared file - seventeen rules in tools/release/gate/README.md and fourteen in
almahdy-android-src/gate/README.md, numbered "Rule eight" to "Rule fourteen" in a file that was not the
list. The copy that drifts is the one that is still there, so this is a ratchet and not a report:

- every lane README must point at the shared list;
- a lane README may not carry a numbered rule section (`## 3. ...`, `## Rule eight: ...`), because that
  number means nothing outside the file and will collide with the shared list's own;
- a lane README may not carry a heading that matches a shared rule's title, which is the same copy with
  the number left off;
- tools/ci/gate-rules-baseline.json holds the sections still to be merged, per file. A new one fails, and
  so does a baselined one that disappears unless the rule it named is in the shared list - a merge that
  drops a rule is the same defect as a copy that keeps it.

The baseline may only shrink, and that is not tidiness: a frozen entry left behind after its finding is
fixed is an amnesty, because a revert would match it again and pass silently. The same is true of every
baseline in tools/ci - the one that taught it was pipe-status, where five entries outlived their findings
and a revert of any of the five would have gone green.

It reads headings, not prose: a rule is a claim, and a claim gets a heading. A lane README that restates a
rule in a paragraph is a lane README that has hidden it, and no check here will find that.

    python3 tools/ci/lint-gate-rules.py
    python3 tools/ci/lint-gate-rules.py --self-test
"""
import json
import os
import re
import shutil
import sys
import tempfile

SHARED = 'gate-common/gate-rules.md'
LANE_READMES = [
    'almahdy-android-src/gate/README.md',
    'tools/release/gate/README.md',
    'orion-android-src/gate/README.md',
    'nur-android-gate/README.md',
    'stash-android-gate/README.md',
]
BASELINE = 'tools/ci/gate-rules-baseline.json'

NUMBERED = re.compile(r'^#{2,3}\s*(?:\d+\.|Rule\s+[a-z0-9]+[:.]).*$', re.M)
HEADING = re.compile(r'^#{2,3}\s+(.+?)\s*$', re.M)
SECTION = re.compile(r'(?m)^#{2,3}\s+.*$')
CITES = re.compile(r'[Ss]hared rules?\s+\d+|gate-common/gate-rules\.md')
STOP = set('''a an the of to in on and or is are be it its that this for with as at by from not no does do
one every each own only than then so if when where which who whom what how'''.split())


def words(text):
    return [w for w in re.findall(r'[a-z0-9]+', text.lower()) if w not in STOP]


def same_rule(a, b):
    """True when two headings name the same rule: most of the shorter one's words are in the longer."""
    wa, wb = words(a), words(b)
    if not wa or not wb:
        return False
    short, long_ = (wa, wb) if len(wa) <= len(wb) else (wb, wa)
    if len(short) < 2:
        return False
    hit = len(set(short) & set(long_))
    return hit / len(set(short)) >= 0.8


def bare(heading):
    """A heading without its hashes, so a baseline entry and a file's heading compare the same way."""
    return re.sub(r'^#{2,3}\s*', '', heading).strip()


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def section_bodies(text):
    """heading -> the text of that section, so a heading that names a rule can be told from a pointer."""
    marks = list(SECTION.finditer(text))
    bodies = {}
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        bodies[m.group(0).strip()] = text[m.end():end]
    return bodies


def check(root):
    """Returns (violations, report lines). A violation is (path, kind, detail)."""
    shared_path = os.path.join(root, SHARED)
    if not os.path.exists(shared_path):
        return [('', 'no-shared-list', '%s does not exist, so there is no list to point at' % SHARED)], []
    shared = read(shared_path)
    rules = re.findall(r'^## (\d+)\. (.+?)\s*$', shared, re.M)
    report = ['shared list: %s carries %d rule(s)' % (SHARED, len(rules))]

    base = {}
    base_path = os.path.join(root, BASELINE)
    if os.path.exists(base_path):
        base = json.loads(read(base_path))
    allowed = {f: {bare(e['heading']) for e in entries} for f, entries in base.get('files', {}).items()}
    retired = base.get('retired', [])

    out = []
    for rel in LANE_READMES:
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            report.append('  %-44s no README' % rel)
            continue
        text = read(path)
        points = SHARED in text
        headings = HEADING.findall(text)
        bodies = section_bodies(text)
        numbered = [m.group(0).strip() for m in NUMBERED.finditer(text)]
        matches, citing = [], []
        for h in headings:
            for num, title in rules:
                if same_rule(h, title):
                    body = bodies.get('## ' + h, '') or bodies.get('### ' + h, '')
                    if CITES.search(body):
                        citing.append((h, num))
                    else:
                        matches.append((h, num))
                    break
        state = []
        if not points:
            out.append((rel, 'no-pointer', 'does not point at %s' % SHARED))
            state.append('no pointer')
        for h in numbered:
            if bare(h) in allowed.get(rel, set()):
                continue
            out.append((rel, 'numbered-rule', h))
            state.append('numbered rule: %s' % h)
        for h, num in matches:
            if bare(h) in allowed.get(rel, set()):
                continue
            out.append((rel, 'restated-rule', '%s (shared rule %s)' % (h, num)))
            state.append('restates rule %s: %s' % (num, h))
        seen = {bare(h) for h in headings}
        for h in allowed.get(rel, set()):
            if h in seen:
                continue
            entry = next((e for e in base.get('files', {}).get(rel, []) if e['heading'] == h), None)
            num = (entry or {}).get('rule', '')
            if not any(n == str(num) for n, _ in rules):
                out.append((rel, 'baseline-vanished',
                            '%r left the file and rule %s is not in %s' % (h, num, SHARED)))
        if citing and not state:
            state.append('points at %s' % ', '.join('rule %s' % n for _, n in citing))
        report.append('  %-44s %s' % (rel, '; '.join(state) if state else 'points at the shared list'))
    for entry in retired:
        if not any(n == str(entry.get('rule', '')) for n, _ in rules):
            out.append((entry.get('file', ''), 'retired-rule-missing',
                        'retired entry %r names rule %s, which is not in %s'
                        % (entry.get('heading', ''), entry.get('rule', ''), SHARED)))
    return out, report


def self_test():
    """Plant each fault and watch the check go red, then watch a clean tree pass."""
    root = tempfile.mkdtemp(prefix='gate-rules-')
    try:
        os.makedirs(os.path.join(root, 'gate-common'))
        os.makedirs(os.path.join(root, 'tools', 'ci'))
        os.makedirs(os.path.join(root, 'tools', 'release', 'gate'))
        os.makedirs(os.path.join(root, 'almahdy-android-src', 'gate'))
        for d in ('orion-android-src/gate', 'nur-android-gate', 'stash-android-gate'):
            os.makedirs(os.path.join(root, d))
        with open(os.path.join(root, SHARED), 'w', encoding='utf-8') as f:
            f.write('# The gate rules\n\n## 1. Plant the fault and watch the row go red\n\nbody\n\n'
                    '## 2. A missing input never becomes a plausible value\n\nbody\n')
        pointer = '**The rules live in [gate-common/gate-rules.md](../../gate-common/gate-rules.md).**\n\n'
        cases = {
            'clean': pointer + '## The mark size is per product\n\nlane only\n',
            'numbered': pointer + '## 3. A row asserts its own inputs\n\nlane\n',
            'named-rule': pointer + '## Rule eight: a push, not a ref update\n\nlane\n',
            'restated': pointer + '## A missing input never becomes a plausible value\n\nlane\n',
            'no-pointer': '## The mark size is per product\n\nlane only\n',
            'pointer': pointer + '## A missing input never becomes a plausible value\n\n'
                                 'Shared rule 2. This lane prints the names instead.\n',
        }
        files = {'tools/release/gate/README.md': 'clean',
                 'almahdy-android-src/gate/README.md': 'clean'}
        others = ['orion-android-src/gate/README.md', 'nur-android-gate/README.md',
                  'stash-android-gate/README.md']
        for rel in others:
            with open(os.path.join(root, rel), 'w', encoding='utf-8') as f:
                f.write(pointer + '## Lane notes\n\nlane\n')
        with open(os.path.join(root, BASELINE), 'w', encoding='utf-8') as f:
            json.dump({'files': {}, 'retired': []}, f)

        failures = []

        def run(name, body, expect):
            with open(os.path.join(root, 'tools/release/gate/README.md'), 'w', encoding='utf-8') as f:
                f.write(body)
            violations, _ = check(root)
            mine = [v for v in violations if v[0] == 'tools/release/gate/README.md']
            kinds = {v[1] for v in mine}
            ok = (kinds == set(expect)) if expect else (not mine)
            print('  %-12s %-28s %s' % (name, ','.join(sorted(kinds)) or 'none',
                                        'ok' if ok else 'FAILED (wanted %s)' % (','.join(expect) or 'none')))
            if not ok:
                failures.append(name)

        run('clean', cases['clean'], [])
        run('numbered', cases['numbered'], ['numbered-rule'])
        run('named-rule', cases['named-rule'], ['numbered-rule'])
        run('restated', cases['restated'], ['restated-rule'])
        run('pointer', cases['pointer'], [])
        run('no-pointer', cases['no-pointer'], ['no-pointer'])

        # a baselined section may stay, and may only vanish if its rule reached the shared list
        with open(os.path.join(root, BASELINE), 'w', encoding='utf-8') as f:
            json.dump({'files': {'tools/release/gate/README.md': [
                {'heading': '## 9. Match the row value not the label', 'rule': '9'}]},
                'retired': []}, f)
        with open(os.path.join(root, 'tools/release/gate/README.md'), 'w', encoding='utf-8') as f:
            f.write(pointer + '## 9. Match the row value not the label\n\nlane\n')
        violations, _ = check(root)
        mine = [v for v in violations if v[0] == 'tools/release/gate/README.md']
        ok = not mine
        print('  %-12s %-28s %s' % ('baselined', 'none' if ok else mine[0][1], 'ok' if ok else 'FAILED'))
        if not ok:
            failures.append('baselined')
        with open(os.path.join(root, 'tools/release/gate/README.md'), 'w', encoding='utf-8') as f:
            f.write(pointer + '## Lane notes\n\nlane\n')
        violations, _ = check(root)
        mine = [v for v in violations if v[0] == 'tools/release/gate/README.md']
        ok = [v[1] for v in mine] == ['baseline-vanished']
        print('  %-12s %-28s %s' % ('vanished', ','.join(v[1] for v in mine) or 'none',
                                    'ok' if ok else 'FAILED'))
        if not ok:
            failures.append('vanished')

        print('')
        print('self-test: %s' % ('all cases behaved' if not failures else 'FAILED on ' + ', '.join(failures)))
        return 1 if failures else 0
    finally:
        shutil.rmtree(root, ignore_errors=True)


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    violations, report = check(root)
    for line in report:
        print(line)
    print('')
    for path, kind, detail in violations:
        print('FAIL: %s: %s: %s' % (path, kind, detail))
    if violations:
        print('')
        print('%d violation(s). The rules belong in %s; a section still to be merged goes in %s.'
              % (len(violations), SHARED, BASELINE))
        return 1
    print('every lane README points at the shared list and carries no rule of its own')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
