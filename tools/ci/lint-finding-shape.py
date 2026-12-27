#!/usr/bin/env python3
"""Fail when a gate that runs through gate-vs-base prints a finding its attributor cannot read.

The rule, in one line: a red gate has to print a finding that names a file and a line, so the same defect
on the base can be told apart from one this push introduced.

Why it is a check and not a note. On 2026-12-11 nine of the twenty-two gates that run through gate-vs-base
printed a finding it could not parse. For those gates a defect the base already had could never be called
pre-existing, so they were red on every push until it was fixed - and nothing said so. The information was
never missing; a word sat in front of the path, or the line number was in prose. That was enough.

What this does, per gate, and what it does not:

  * It reads the gate-vs-base invocations out of .github/workflows/workflow-hygiene.yml, so a gate added
    there is covered without anyone remembering to add it here.
  * It runs each gate on this tree and reads what the gate actually printed. A gate that exits 1 with no
    readable finding fails here, naming the gate and the first lines it printed. That is the live half: a
    fixture can go stale, a gate's own output cannot.
  * A gate that is green prints no finding, so there is nothing to compare - it is reported as green and
    counted, not as proved. A gate that exits 3 could not measure and is counted separately, never as
    either.
  * GATES below is the shrinking list of gates whose findings are known unreadable, each with the reason.
    A gate in it that starts reading is a finding in its own right, so the list can only shrink. A gate
    with no entry at all is a finding too: nobody has checked it. It is empty as of 2026-12-11, because
    all twenty-five were ported to tools/ci/findings.py; an entry may only come back with a reason.
  * tools/ci/finding-fixtures.json holds, per gate, every finding a real run printed. Where the gate is red
    on this tree the live findings are compared with the recorded ones, file by file, and a file still
    reported in DIFFERENT WORDS than recorded is a finding that names both lines. The comparison is on the
    file and the objection, never on the line number or the order: a finding that moved lines is the same
    finding, and a gate that lists five findings in a different order each run is not drift. The first
    version of this compared only the first line a gate printed, which failed on its first run in CI
    because lint-empty-verdict lists its findings in a different order there than here - an order-dependent
    record proves nothing about the gate.
  * A recorded finding that is no longer printed is a note, not a red: the defect was fixed, or the gate
    stopped seeing it, and either way the record is re-made on purpose with --record-fixtures. A live
    finding that was never recorded is the gate doing its job on a tree that changed, and gate-vs-base is
    what decides whether that push introduced it.
  * Where the gate is green there is no live finding to compare, and the fixture stands alone - it proves
    the wording was recorded, not that the gate still prints it today, and the run says so per gate rather
    than leaving it implied.

Blind spots, written down so silence from this check means something:

  * A gate that exits 0 while printing a finding is invisible here, because nothing reads a pass. That is
    the swallow at the other end: the finding was noticed, written, and not acted on.
  * A gate whose finding parses but whose objection changes wording between runs is not caught. This checks
    that a finding can be read, not that it is the same finding twice.
  * A gate that changes its finding format can only be judged against the base's own copy of itself, so a
    format change shows as "introduced by this push" for exactly one run. That is gate-vs-base's design,
    not a defect here, and it is why a ported gate is red on the run that ports it and correct after.

Usage:
  python3 tools/ci/lint-finding-shape.py                   # check every gate in the workflow
  python3 tools/ci/lint-finding-shape.py --self-test       # prove the check still fails on a planted case
  python3 tools/ci/lint-finding-shape.py --record-fixtures # re-record the fixtures after a reviewed change
"""
import datetime
import json
import glob
import os
import re
import shlex
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import findings  # noqa: E402

# THE OTHER PARSER. findings.parse is what this check certifies readability WITH; gate-vs-base's own FINDING
# pattern is what actually decides whether a finding can be attributed. On 26 December 2026 the two lists
# disagreed: findings.py and findings.mjs printed json, md, txt, html, css, svg, xml and toml findings while
# gate-vs-base stopped at yaml, so a gate that named its finding exactly right was refused as if it had named
# nothing - certified readable here, unreadable there. A check that reads with one parser while the thing that
# matters reads with another is not a check, so this one now runs both and refuses to pass while they differ.
def _load_attributor(path=None):
    import importlib.util
    here = os.path.dirname(os.path.abspath(__file__))
    path = path or os.path.join(here, 'gate-vs-base.py')
    spec = importlib.util.spec_from_file_location('gate_vs_base_attributor', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ATTRIBUTOR = _load_attributor()


def extensions(pattern):
    """The file extensions a SHAPE/FINDING pattern accepts, as a set, read out of the pattern itself."""
    m = re.search(r'\.\(\?:([a-z0-9|]+)\)', pattern)
    return set(m.group(1).split('|')) if m else set()


# One finding per extension either printer can emit, in the shape both print: path:line  objection.
SAMPLES = ['tools/ci/x.%s:12  the record and the tree disagree' % e
           for e in sorted(extensions(findings.SHAPE.pattern) | extensions(ATTRIBUTOR.FINDING.pattern))]


def parser_disagreements(attributor=None, samples=None):
    """Every way the printer's parser and the attributor's parser disagree on the same text."""
    att = ATTRIBUTOR if attributor is None else attributor
    out = []
    mine, theirs = extensions(findings.SHAPE.pattern), extensions(att.FINDING.pattern)
    if mine != theirs:
        out.append('findings.py accepts %s and gate-vs-base accepts %s - a finding in %s is certified readable '
                   'here and dropped there'
                   % (', '.join(sorted(mine)) or 'nothing', ', '.join(sorted(theirs)) or 'nothing',
                      ', '.join(sorted(mine - theirs)) or 'nothing'))
    for text in (SAMPLES if samples is None else samples):
        printed = findings.parse(text)
        read = att.findings(text)
        if len(printed) != len(read):
            out.append('"%s" is %d finding(s) to findings.parse and %d to gate-vs-base'
                       % (text[:80], len(printed), len(read)))
            continue
        for (path, _line, objection), (apath, aobjection) in zip(printed, read):
            if path != apath or ' '.join(objection.split()) != aobjection:
                out.append('"%s" reads as %s / %s to findings.parse and %s / %s to gate-vs-base'
                           % (text[:60], path, objection[:40], apath, aobjection[:40]))
    return out

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# The hygiene family, not one file. A gate added to workflow-hygiene-push.yml is still a gate this check
# is about, and a lint that names one file stops covering a sibling the day the sibling appears.
WORKFLOWS = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', 'workflow-hygiene*.yml')))
FIXTURES = os.path.join(ROOT, 'tools', 'ci', 'finding-fixtures.json')
INVOCATION = re.compile(r'gate-vs-base\.py\s+(\S+)\s+(.+)$')

# Gates whose findings gate-vs-base cannot read yet, with the reason. This list may only shrink: an entry
# whose gate now reads is a finding, because a stale entry hides that the gate got fixed.
GATES = {}


def load_fixtures(path=None):
    """The recorded finding line per gate, or an empty map when none has been recorded yet."""
    try:
        with open(path or FIXTURES, encoding='utf-8') as fh:
            return json.load(fh)
    except FileNotFoundError:
        return {}


def invocations():
    """Every (label, command) the hygiene family runs through gate-vs-base, in file order."""
    out = []
    for wf in WORKFLOWS:
        try:
            text = open(wf, encoding='utf-8').read()
        except OSError:
            continue
        for raw in text.splitlines():
            m = INVOCATION.search(raw.strip())
            if m:
                out.append((m.group(1), m.group(2).strip()))
    return out


def family_read():
    """The files that were read, so a run says what it covered rather than implying it covered all."""
    return [os.path.relpath(wf, ROOT) for wf in WORKFLOWS if os.path.exists(wf)]


def run_gate(cmd, timeout=180):
    """Run one gate on this tree: (return code, output)."""
    try:
        r = subprocess.run(shlex.split(cmd), cwd=ROOT, capture_output=True, text=True, timeout=timeout)
        return r.returncode, (r.stdout or '') + (r.stderr or '')
    except subprocess.TimeoutExpired:
        return 3, 'timed out after %ds, so nothing was measured' % timeout
    except OSError as e:
        return 3, 'could not be started (%s), so nothing was measured' % e


def judge(pairs, runner=run_gate, gates=None, quiet=False, fixtures=None):
    """One line per gate, then the verdict. The three tables are injectable so the self-test can plant cases."""
    known_gates = GATES if gates is None else gates
    known_fixtures = load_fixtures() if fixtures is None else fixtures
    bad, notes = [], []
    green = could_not = read = compared = 0
    # THE TWO PARSERS FIRST, BECAUSE EVERY LINE BELOW IS JUDGED THROUGH ONE OF THEM.
    disagreements = parser_disagreements()
    for d in disagreements:
        bad.append('the two parsers disagree: ' + d)
    labels = [label for label, _ in pairs]
    for label in known_fixtures:
        if label not in labels:
            bad.append('%s: a finding is recorded for it in tools/ci/finding-fixtures.json, but the workflow no '
                       'longer runs that gate through gate-vs-base - take the record out' % label)
    for label, cmd in pairs:
        known = known_gates.get(label)
        rc, out = runner(cmd)
        if rc == 3:
            could_not += 1
            notes.append('%s: could not run, so it is not counted either way' % label)
            continue
        if rc == 0:
            green += 1
            notes.append('%s: green, no live finding to read%s%s'
                         % (label, ' (known unreadable: %s)' % known if known else '',
                            '; its recorded fixture was not exercised, so it proves the wording was recorded '
                            'and not that the gate prints it today' if label in known_fixtures else ''))
            continue
        parsed = findings.parse(out)
        if not parsed:
            head = ' | '.join(l.strip() for l in out.splitlines() if l.strip())[:240]
            if known:
                notes.append('%s: still unreadable as recorded (%s)' % (label, known))
            else:
                bad.append('%s: exited %d with no finding findings.parse can read, so a defect it found can '
                           'never be called pre-existing. It printed: %s' % (label, rc, head or '(nothing)'))
            continue
        read += 1
        path, line, objection = parsed[0]
        notes.append('%s: %d readable finding(s), first is %s:%d  %s'
                     % (label, len(parsed), path, line, objection[:70]))
        if known:
            bad.append('%s: listed as unreadable (%s), but its findings read now - take the entry out of '
                       'GATES, because the list may only shrink' % (label, known))
        recorded = known_fixtures.get(label)
        if recorded:
            # File by file, and by the objection: a gate that prints the same five findings in a different
            # order every run is not drift, and a record that depends on order fails on nothing.
            live = {}
            for lp, ll, lo in parsed:
                live.setdefault(lp, []).append((ll, lo))
            for rec in recorded.get('findings', []):
                rp = rec.get('path')
                ro = ' '.join(str(rec.get('objection', '')).split())
                if rp not in live:
                    notes.append('%s: the recorded finding for %s is not printed on this tree any more, so '
                                 'either it was fixed or the gate stopped seeing it - re-record it with '
                                 '--record-fixtures if that is right, and leave it if it is a fix' % (label, rp))
                    continue
                if ro not in [o for _, o in live[rp]]:
                    now = live[rp][0]
                    bad.append('%s: %s is still reported, in different words than the one recorded in '
                               'tools/ci/finding-fixtures.json, so the gate\'s wording drifted and the record '
                               'is stale.\n    recorded: %s:%s  %s\n    now:      %s:%d  %s\n'
                               '    If the new wording is right, re-record it with --record-fixtures and '
                               'review the diff: a fixture that is quietly updated proves nothing.'
                               % (label, rp, rp, rec.get('line'), ro, rp, now[0], now[1]))
                    continue
                compared += 1
                moved = [l for l, o in live[rp] if o == ro and l != rec.get('line')]
                if moved:
                    notes.append('%s: the same finding as recorded for %s, at line %d instead of %d - the file '
                                 'and the objection are what make two findings the same, so a moved line is a '
                                 'note' % (label, rp, moved[0], rec.get('line')))
    if not quiet:
        for n in notes:
            print('  ' + n)
    print('finding-shape: %d gate(s) through gate-vs-base, %d red with readable findings, %d green, '
          '%d could not run, %d known unreadable, %d recorded fixture(s) compared against the live line'
          % (len(pairs), read, green, could_not, len(known_gates), compared))
    # THE COVERAGE, SAID OUT LOUD. An instrument that reports "all gates print in the shape" while some do not is the
    # same defect one level up, so the count that print and the count that do not are printed on every run, and the ones
    # that do not are named - the four whose findings have no position are written down in
    # tools/ci/hygiene-full-known-reds.json under "unshaped", with what each finding actually is.
    unreadable = sorted({b.split(':')[0] for b in bad})
    print('finding-shape coverage: %d gate(s) print a finding this reads, %d do not%s'
          % (max(0, len(pairs) - len(unreadable)), len(unreadable),
             (' - ' + ', '.join(unreadable)) if unreadable else ''))
    if bad:
        if not quiet:
            print('FAIL: %d gate(s) whose findings gate-vs-base cannot read, or whose entry is stale:'
                  % len(bad))
            for b in bad:
                print('  ' + b)
            print('Use tools/ci/findings.py (or findings.mjs) to print the finding, add the gate to GATES with '
                  'the reason it cannot be ported yet, or re-record its fixture with --record-fixtures.')
        return 1
    print('PASS: every gate that runs through gate-vs-base either printed a finding findings.parse reads, or '
          'was green with nothing to read. %d in GATES are the known unreadable ones and that list may only '
          'shrink; %d recorded fixture(s) agreed with the live line where one existed.'
          % (len(known_gates), compared))
    return 0


def self_test():
    """Ten planted cases in one throwaway set, and never the fixtures on disk: the self-test proves the
    rules, so it must not depend on what a run recorded."""
    bad = 0
    pairs = [('planted/a.py', 'a'), ('planted/b.py', 'b'), ('planted/c.py', 'c'), ('planted/d.py', 'd')]
    outs = {
        'a': (1, '  FAIL: .github/workflows/x.yml: a step that can exit 0 without a verdict\n'),
        'b': (1, 'tools/ci/x.sh:12  a bound is fixed\n'),
        'c': (1, 'tools/ci/y.sh: 9  no line number\n'),
        'd': (3, 'COULD-NOT-RUN: no baseline\n'),
    }

    def runner(cmd):
        return outs[cmd]

    if judge([pairs[0]], runner=runner, gates={}, quiet=True, fixtures={}) != 1:
        print('SELF-TEST FAIL: a red gate with no readable finding did not fail the check')
        bad += 1
    if judge([pairs[2]], runner=runner, gates={'planted/c.py': 'no line number'}, quiet=True, fixtures={}) != 0:
        print('SELF-TEST FAIL: a red gate recorded as unreadable did not pass')
        bad += 1
    if judge([pairs[1]], runner=runner, gates={'planted/b.py': 'no line number'}, quiet=True, fixtures={}) != 1:
        print('SELF-TEST FAIL: an entry that now reads did not fail as stale')
        bad += 1
    if judge([pairs[1], pairs[3]], runner=runner, gates={}, quiet=True, fixtures={}) != 0:
        print('SELF-TEST FAIL: a readable gate and a could-not-run gate did not pass')
        bad += 1
    def fx(items):
        return {'findings': [{'path': p, 'line': l, 'objection': o} for p, l, o in items]}

    same = {'planted/b.py': fx([('tools/ci/x.sh', 12, 'a bound is fixed')])}
    if judge([pairs[1]], runner=runner, gates={}, quiet=True, fixtures=same) != 0:
        print('SELF-TEST FAIL: a live finding that agrees with its recorded fixture did not pass')
        bad += 1
    moved = {'planted/b.py': fx([('tools/ci/x.sh', 99, 'a bound is fixed')])}
    if judge([pairs[1]], runner=runner, gates={}, quiet=True, fixtures=moved) != 0:
        print('SELF-TEST FAIL: a fixture whose only difference is the line number was treated as drift')
        bad += 1
    drifted = {'planted/b.py': fx([('tools/ci/x.sh', 12, 'a bound is forty')])}
    if judge([pairs[1]], runner=runner, gates={}, quiet=True, fixtures=drifted) != 1:
        print('SELF-TEST FAIL: a gate whose wording drifted from its recorded fixture did not fail')
        bad += 1
    gone = {'planted/b.py': fx([('tools/ci/vanished.sh', 12, 'a bound is fixed')])}
    if judge([pairs[1]], runner=runner, gates={}, quiet=True, fixtures=gone) != 0:
        print('SELF-TEST FAIL: a recorded finding that is no longer printed was treated as drift, when it is '
              'a fix or a record to re-make')
        bad += 1
    orphan = {'planted/gone.py': fx([('tools/ci/x.sh', 12, 'a bound is fixed')])}
    if judge([pairs[1]], runner=runner, gates={}, quiet=True, fixtures=orphan) != 1:
        print('SELF-TEST FAIL: a fixture for a gate the workflow no longer runs did not fail')
        bad += 1
    # THE TWO PARSERS, PLANTED. A wrapper whose pattern stops one extension short of the printers is exactly
    # the state of 26 December 2026, and it has to fail here rather than be certified readable by the parser
    # that is not the one attributing anything.
    class _Short:
        import re as _re
        FINDING = _re.compile(r'^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml))'
                              r':(\d+)(?::|[ \t]{1,4})(.+)$')

        @staticmethod
        def findings(text):
            out = []
            for line in text.splitlines():
                m = _Short.FINDING.match(line)
                if m:
                    out.append((m.group(1), ' '.join(m.group(3).split())))
            return out
    if not parser_disagreements(attributor=_Short):
        print('SELF-TEST FAIL: a wrapper one extension short of the printers was reported as agreeing')
        bad += 1
    if parser_disagreements():
        print('SELF-TEST FAIL: the tree\'s own two parsers disagree, so this check cannot pass on it')
        bad += 1
    if bad:
        print('SELF-TEST FAIL: %d case(s) wrong' % bad)
        return 1
    print('SELF-TEST PASS: 10 cases - a red gate with no readable finding fails, one recorded as unreadable '
          'passes, an entry that now reads fails as stale, a green or could-not-run gate is not counted as '
          'either, a fixture that agrees passes and one whose line moved still passes, a finding that is no '
          'longer printed passes as a fix, a drifted or orphaned fixture fails, a wrapper one extension short '
          'of the printers is caught by the parser comparison, and this tree\'s own two parsers agree')
    return 0


def record(pairs):
    """Write the finding each red gate prints today as its fixture. Reviewed in the diff, never automatic."""
    sha = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True, text=True)
    at = sha.stdout.strip() or 'an unknown commit'
    old = load_fixtures()
    new, changed = {}, []
    for label, cmd in pairs:
        rc, text = run_gate(cmd)
        parsed = findings.parse(text)
        if rc != 1 or not parsed:
            # Only a red gate has a finding this fixture is about. A green gate that prints finding-shaped
            # lines (gate-rows prints its frozen debt on every run) is not a red, so recording it would
            # claim a finding that never fails anything.
            continue
        new[label] = {
            'findings': [{'path': p, 'line': l, 'objection': o} for p, l, o in parsed],
            'recorded': 'recorded %s from the tree at %s' % (datetime.date.today(), at),
        }
        if label in old and [(f.get('path'), f.get('objection')) for f in old[label].get('findings', [])] != \
                [(p, o) for p, _, o in parsed]:
            changed.append(label)
    dropped = [k for k in old if k not in new]
    with open(FIXTURES, 'w', encoding='utf-8') as fh:
        json.dump(new, fh, indent=2, sort_keys=True)
        fh.write('\n')
    print('recorded %d fixture(s) in tools/ci/finding-fixtures.json: %d changed wording (%s), %d no longer '
          'print a finding and were dropped (%s)' % (len(new), len(changed), ', '.join(changed) or 'none',
                                                     len(dropped), ', '.join(dropped) or 'none'))
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    if '--record-fixtures' in sys.argv:
        sys.exit(record(invocations()))
    print('linted %d hygiene workflow file(s): %s' % (len(family_read()), ', '.join(family_read()) or 'none'))
    sys.exit(judge(invocations()))
