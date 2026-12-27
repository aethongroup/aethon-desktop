#!/usr/bin/env python3
"""Every name a gate greps must exist in the thing it greps.

THE FAULT THIS EXISTS FOR, measured on 2026-12-27:

    tools/ci/hygiene-full-known-reds.json declared seven reds, each carrying a "gate" field naming the row it
    belonged to. The wrapper is invoked as `gate-vs-base.py <key>/<lint file>`; the record carried the short
    key. Not one of the seven matched a row. The declarations excused nothing for a whole run, the deadline
    rule added that morning never ran on a real row, and every finding that should have been declared was
    absorbed by the base comparison instead - a green run sitting on top of 43 recorded reds.

    The same week, twice more: a marker list naming markers nothing emits, and a product vocabulary naming
    products the router does not carry. Three instruments, one fault. A name in a record is a claim that
    something answers to it, and nothing was asking.

WHAT THIS CHECKS. Two records, both keyed by a row label:

  * every "gate" value in tools/ci/hygiene-full-known-reds.json;
  * every key under "entries", "carried" and "deadlines" in tools/ci/pre-existing-gates.json.

Each must appear as the label a file actually passes to tools/ci/gate-vs-base.py. The labels are read from the
tree - every workflow and every script that invokes the wrapper - so the record is checked against the thing it
describes and not against a list kept beside it. A list kept beside it is the fault.

WHAT IT DOES NOT CHECK, so nobody reads a green as more than it is:

  * a label built at run time, from a variable or an expression. Those are skipped, not guessed at: a workflow
    that computes its label is out of this check's reach until it stops.
  * whether the row a label belongs to still has a job. That is a different question - the record's entry keys
    are job names, and asking whether a job still exists is the next check, not this one.
  * whether the label is spelled well. It asks only whether something answers to it.
  * an invocation outside .github/ and tools/. Those are not read, so a label passed from a product tree reads
    as answering to nothing: red, which gets looked at, rather than green, which does not.

Endings, from tools/gate/codes.json: 0 every name exists, 1 a name that exists nowhere, 3 could not read the
workflows or found no label at all - which is not a pass, because a check that read nothing has measured
nothing.

Usage:
  python3 tools/ci/lint-gate-labels.py              # sweep the tree
  python3 tools/ci/lint-gate-labels.py --self-test  # prove it still catches a name that answers to nothing
"""
import json
import os
import re
import shutil
import sys
import tempfile

# The wrapper's own file talks about labels in prose and must not be read as an invocation of itself.
WRAPPER = os.path.join('tools', 'ci', 'gate-vs-base.py')
RECORD = os.path.join('tools', 'ci', 'hygiene-full-known-reds.json')
BASELINE = os.path.join('tools', 'ci', 'pre-existing-gates.json')
SECTIONS = ('entries', 'carried', 'deadlines')
CODE_TYPES = ('.yml', '.yaml', '.sh', '.mjs', '.py', '.js')
# A label is followed by the command the wrapper runs. Prose that happens to name the wrapper is not followed
# by one, which is what keeps this from reading its own docstring as a row.
INVOCATION = re.compile(r'gate-vs-base\.py\s+([^\s\'"\\$<]+)\s+["\']?(?:python3?|node|bash|sh|env|timeout|\./)\b')


# Where an invocation can be. A gate row is a workflow, and the scripts that call the wrapper are under tools/;
# reading every file in a nine-thousand-file tree took 100 seconds to answer a question about 29 names. A
# product tree that ever calls the wrapper directly would be invisible here - and that direction is safe: the
# label would read as answering to nothing, which is red and gets looked at, rather than green and not.
ROOTS = ('.github', 'tools')
MAX_BYTES = 1 << 20


def labels_in(root):
    """{label: [files that pass it]} for every label this tree passes to the wrapper."""
    found = {}
    read = 0
    for top in ROOTS:
        start = os.path.join(root, top)
        if not os.path.isdir(start):
            continue
        for base, dirs, files in os.walk(start):
            dirs[:] = [d for d in dirs if d != '.git' and d != 'node_modules']
            for name in files:
                if not name.endswith(CODE_TYPES):
                    continue
                path = os.path.join(base, name)
                rel = os.path.relpath(path, root)
                if rel.replace(os.sep, '/') == WRAPPER.replace(os.sep, '/'):
                    continue
                try:
                    if os.path.getsize(path) > MAX_BYTES:
                        continue
                    with open(path, 'rb') as fh:
                        raw = fh.read()
                except OSError:
                    continue
                if b'gate-vs-base.py' not in raw:
                    continue
                read += 1
                text = raw.decode('utf-8', 'replace')
                for m in INVOCATION.finditer(text):
                    found.setdefault(m.group(1), []).append(rel.replace(os.sep, '/'))
    return found, read


def line_of(path, name, after=None):
    """The line a name sits on, so the finding can be opened rather than searched for. `after` starts the search
    at a section, because one name appears under "entries", "carried" and "deadlines" and three findings all
    pointing at the first one would be three findings a reader cannot tell apart. 0 when it is not found, which
    the finding-shape check accepts and a reader reads as "the file, not a line"."""
    try:
        lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    except OSError:
        return 0
    start = 0
    if after:
        for i, line in enumerate(lines):
            if '"%s"' % after in line:
                start = i
                break
    for i in range(start, len(lines)):
        if '"%s"' % name in lines[i]:
            return i + 1
    return 0


def check(root):
    """(exit code, lines to print). Every line is a finding or a count, never a summary of a summary."""
    labels, read = labels_in(root)
    out = []
    if not labels:
        out.append('COULD-NOT-RUN: no file under %s passes a label to tools/ci/gate-vs-base.py (%d file(s) '
                   'read), so there is nothing to check a name against. A check that read nothing has measured '
                   'nothing.' % (root, read))
        return 3, out
    bad = []
    try:
        record = json.load(open(os.path.join(root, RECORD)))
    except (OSError, ValueError) as e:
        out.append('COULD-NOT-RUN: %s could not be read (%s), so the names it declares were not checked.'
                   % (RECORD, e))
        return 3, out
    reds = record.get('reds') if isinstance(record, dict) else None
    if not isinstance(reds, dict):
        out.append('COULD-NOT-RUN: %s has no "reds" map, so the names it declares were not checked.' % RECORD)
        return 3, out
    for name, entry in sorted(reds.items()):
        gate = entry.get('gate') if isinstance(entry, dict) else None
        if gate and gate not in labels:
            bad.append(('the "gate" of the record entry "%s"' % name, gate, RECORD, None))
    try:
        baseline = json.load(open(os.path.join(root, BASELINE)))
    except (OSError, ValueError) as e:
        out.append('COULD-NOT-RUN: %s could not be read (%s), so its keys were not checked.' % (BASELINE, e))
        return 3, out
    for section in SECTIONS:
        keys = baseline.get(section) if isinstance(baseline, dict) else None
        if not isinstance(keys, dict):
            continue
        for key in sorted(keys):
            if key not in labels:
                bad.append(('the key under "%s"' % section, key, BASELINE, section))
    for what, name, where, section in bad:
        out.append('%s:%d  %s is "%s", and no file in this tree passes that label to tools/ci/gate-vs-base.py'
                   % (where, line_of(os.path.join(root, where), name, section), what, name))
    if bad:
        out.append('FAIL: %d name(s) in the two records answer to nothing. Every name a gate greps must exist '
                   'in the thing it greps: a name that exists nowhere is a control that reads as present and '
                   'does nothing.' % len(bad))
    # COVERAGE, printed whether or not anything failed. A check that says "no name answers to nothing" without
    # saying how many names it read is the silence this tree has spent a night removing: it cannot be told from a
    # check that read three names and found them fine. The second number is the other half - every label the tree
    # passes that no entry mentions - because a record that covers a third of the rows is a record somebody
    # should look at, and a green will never say so.
    gated = sum(1 for e in reds.values() if isinstance(e, dict) and e.get('gate'))
    named = {e.get('gate') for e in reds.values() if isinstance(e, dict) and e.get('gate')}
    unmentioned = sorted(set(labels) - named)
    out.append('gate-labels: %d label(s) passed to the wrapper in %d file(s) read; %d name(s) that answer to '
               'nothing; %d record entr(y/ies) name a row, %d carry no gate; %d baseline key(s) checked; '
               '%d label(s) the tree passes that no entry mentions'
               % (len(labels), read, len(bad), gated, sum(1 for e in reds.values() if isinstance(e, dict) and not e.get('gate')),
                  sum(len(baseline.get(s) or {}) for s in SECTIONS), len(unmentioned)))
    if unmentioned:
        out.append('  no entry mentions: %s' % ', '.join(unmentioned))
    return (1 if bad else 0), out


def self_test():
    tmp = tempfile.mkdtemp(prefix='gate-labels-selftest-')
    problems = []
    try:
        def write(rel, text):
            path = os.path.join(tmp, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, 'w').write(text)

        write('.github/workflows/probe.yml',
              'jobs:\n  probe:\n    steps:\n'
              '      - run: python3 tools/ci/gate-vs-base.py probe/lint-probe.py python3 tools/ci/lint-probe.py\n')
        write(RECORD, json.dumps({'reds': {}}))
        write(BASELINE, json.dumps({'entries': {}, 'carried': {}, 'deadlines': {}}))

        def case(name, record, baseline, want):
            write(RECORD, json.dumps({'reds': record}))
            write(BASELINE, json.dumps(baseline))
            code, lines = check(tmp)
            if code != want:
                problems.append('%s: expected exit %d, got %d\n%s' % (name, want, code, '\n'.join(lines)))
            return lines

        # The planted name is one the workflow passes.
        case('a name that answers to a row', {'probe': {'gate': 'probe/lint-probe.py'}},
             {'entries': {}, 'carried': {}, 'deadlines': {}}, 0)
        # The fault this file exists for: the short key, which is what seven entries carried.
        lines = case('a record gate naming the short key instead of the label', {'probe': {'gate': 'probe'}},
                     {'entries': {}, 'carried': {}, 'deadlines': {}}, 1)
        if 'Every name a gate greps must exist in the thing it greps' not in '\n'.join(lines):
            problems.append('a name that answers to nothing must say the rule it broke; it printed:\n%s'
                            % '\n'.join(lines))
        # A baseline key is a name too, and a deadline on a row nobody runs is a date on nothing.
        case('a baseline key naming a row nobody runs',
             {}, {'entries': {'ghost/lint-ghost.py': 1},
                  'carried': {'ghost/lint-ghost.py': 'why'},
                  'deadlines': {'ghost/lint-ghost.py': '2026-12-30'}}, 1)
        # A tree with no invocation at all is could-not-run, never a pass.
        empty = tempfile.mkdtemp(prefix='gate-labels-empty-')
        try:
            os.makedirs(os.path.join(empty, '.github', 'workflows'))
            write_rel = os.path.join(empty, RECORD)
            os.makedirs(os.path.dirname(write_rel))
            open(write_rel, 'w').write(json.dumps({'reds': {}}))
            code, _ = check(empty)
            if code != 3:
                problems.append('a tree with no invocation: expected COULD-NOT-RUN exit 3, got %d' % code)
        finally:
            shutil.rmtree(empty, ignore_errors=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if problems:
        print('SELF-TEST FAIL:')
        for p in problems:
            print('  ' + p)
        return 1
    print('SELF-TEST PASS: a name the tree passes is green; a name that answers to nothing is red and says '
          'every name a gate greps must exist in the thing it greps; a baseline key for a row nobody runs is '
          'red; and a tree with no invocation is COULD-NOT-RUN rather than a clean sweep.')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    code, lines = check(root)
    for line in lines:
        print(line)
    return code


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
