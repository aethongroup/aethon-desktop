#!/usr/bin/env python3
"""A gate that gains a rule must gain a fixture for it in the same change.

Why this exists. The fleet's rule is that every refusal in a gate file carries a fixture that must fail it, and
nothing enforced it: the count of files with refusals and no self-test at all was measured at 84 on 11 December,
by hand, twice, with two different grep patterns and two different answers. A rule enforced by remembering is
not enforced.

What it measures, and what it does not. For each gate file it counts two things: the refusals the file can raise
(lines that print FAIL, COULD-NOT-RUN or CANNOT) and the assertions its own self-test makes (lines that record a
case passing or failing). Neither count is the truth about coverage - a refusal in a shared helper is counted
where the helper is, and one assertion can exercise several rules - so the numbers are recorded as a ratio that
may only improve, not as a claim that every rule is proved. What it does catch, exactly, is the case the rule is
about: a change that adds a refusal without adding a case.

    python3 tools/ci/lint-fixture-coverage.py            # compare against the record
    python3 tools/ci/lint-fixture-coverage.py --write    # record today's numbers (a debt, not an amnesty)
    python3 tools/ci/lint-fixture-coverage.py --report    # print the worst files and say what the count means
    python3 tools/ci/lint-fixture-coverage.py --self-test
"""
import datetime
import glob
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RECORD = os.path.join(HERE, 'fixture-coverage.json')
REFUSAL = re.compile(r'(?:echo|print|printf|console\.log|console\.error)[^\n]{0,80}'
                     r'(?:FAIL|COULD-NOT-RUN|COULD NOT MEASURE|CANNOT MEASURE|COULD NOT LOOK)')
# A self-test records its cases as they run. Anything that says a case passed or failed is an assertion, in any
# spelling the tree uses - the first version of this file's own measurement missed --selftest entirely.
# `selftest` bare, not only `selftest ok`: three suites print "selftest passed" and the record read them as
# having no cases at all. This is not a widened measurement to buy a green - those suites run their cases and
# print them - it is the record learning the word the tree already uses.
ASSERT = re.compile(r'(?:PASS self-test|selftest|PASS\b.*self|SELF-TEST FAIL|SELFTEST FAIL|self-test:|'
                    r'self_test|assert |problems\.append|failures\.push)', re.I)
# A suite that exists but prints nothing the record recognises is not a suite with no cases: it is one whose
# count could not be read. That is the same blindness-as-absence defect the gates spent a night clearing,
# sitting inside the thing that counts the fixtures.
SUITE = re.compile(r'--self-?test\b', re.I)
# A file that is not a suite and should not be asked for a case. Recorded with its reason, printed on every
# run: a runner executes other rules and has no cases of its own, and inventing a self-test for it would be a
# count filled with theatre.
NON_SUITE = {
    'tools/ci/gates-local.sh': 'a runner, not a suite: it executes every rule in the tree and prints their '
                               'verdicts. It has no cases of its own, so a count here would measure nothing',
}

# A case does not have to live in the file it proves. The desktop assembler's fixture is the smoke workflow that
# builds a package from a product name carrying a quote and Arabic, a credit with a backslash and a C:\temp path,
# then reads it back - that workflow is the case, and a measurement that reads only the .mjs reports the case as
# absent. So a workflow that names a gate script and asserts something about the result is one case for that
# script. One workflow is one case however many lines it asserts: the case is the workflow, not its line count,
# which is also what stops a chatty workflow from paying for a file's whole debt.
WORKFLOW_SCRIPT = re.compile(r'(tools/[A-Za-z0-9_./-]+\.(?:sh|py|mjs))')


def workflow_credit(pairs):
    """[(workflow path, its text)] -> {script path: [workflow path, ...]}."""
    out = {}
    for wf, text in pairs:
        # A comment that happens to contain the word "assert" is not a case: line 99 of the desktop assemble smoke
        # workflow says the fixture's own values "would assert against" themselves, and that comment alone was
        # paying for the assembler's whole debt. Only text a shell will execute counts.
        code = '\n'.join(l for l in text.splitlines() if not l.lstrip().startswith('#'))
        if not ASSERT.search(code):
            continue
        for script in sorted(set(WORKFLOW_SCRIPT.findall(text))):
            out.setdefault(script, []).append(wf)
    return out


def workflows_on_disk():
    paths = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')))
    return [(os.path.relpath(p, ROOT), open(p, encoding='utf-8', errors='replace').read()) for p in paths]


def gate_files():
    out = []
    for pat in ('tools/**/*.sh', 'tools/**/*.py', 'tools/**/*.mjs', 'gate-common/*'):
        out += glob.glob(os.path.join(ROOT, pat), recursive=True)
    return sorted({p for p in out if os.path.isfile(p) and p.endswith(('.sh', '.py', '.mjs'))})


def measure(path, credit=None):
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return None
    rel = os.path.relpath(path, ROOT)
    if rel.startswith('tools/ci/lint-fixture-coverage'):
        return None
    refusals = len(REFUSAL.findall(text))
    cases = len(ASSERT.findall(text)) + len((credit or {}).get(rel, []))
    if refusals < 3:
        return None
    if cases:
        state, kind = 'cases', 'suite'
    elif rel in NON_SUITE:
        state, kind = 'not-a-suite', 'runner'
    elif SUITE.search(text):
        state, kind = 'unreadable', 'suite-no-count'   # it has a self-test and prints nothing to count
    elif any(rel in t or os.path.basename(rel) in t for t in workflow_texts()):
        state, kind = 'none', 'inline-checked'         # a workflow runs it, so its refusals run there
    else:
        state, kind = 'none', 'nobody-runs-it'         # nothing runs it: this is the debt that matters
    return rel, {'refusals': refusals, 'cases': cases, 'state': state, 'kind': kind}


def workflow_texts():
    import glob as _glob
    out = []
    for f in _glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')):
        try:
            out.append(open(f, encoding='utf8', errors='replace').read())
        except OSError:
            pass
    return out


def head_commit():
    """The commit the record was first written at, so its date is a fact and not a guess."""
    try:
        return subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True,
                              text=True).stdout.strip() or 'unknown'
    except OSError:
        return 'unknown'


def snapshot():
    credit = workflow_credit(workflows_on_disk())
    out = {}
    for p in gate_files():
        m = measure(p, credit)
        if m:
            out[m[0]] = m[1]
    return out


def credit_note(rel, credit):
    """Name the workflows that paid for a case, so the credit is never silent."""
    wfs = credit.get(rel) or []
    if not wfs:
        return ''
    return ' (%d case(s) from %s)' % (len(wfs), ', '.join(os.path.basename(w) for w in wfs))


def plan_changes(now, was):
    """What a record refresh would change, entry by entry, and why.

    --write rewrites all 270 entries, which is a bulk rewrite: every lane's improvement lands in one
    commit that nobody can review, and the history cannot say which change caused which number. This
    is the same operation restricted to the entries that actually moved, so a refresh is a diff
    somebody can read. Each entry carries its own reason, because "refusals 11 -> 13" does not say
    whether a rule was added, a case was added, or the file arrived.
    """
    out = []
    for rel in sorted(now):
        cur, old = now[rel], was.get(rel)
        if old is None:
            out.append((rel, None, cur, 'new to the record'))
            continue
        if cur.get('refusals') == old.get('refusals') and cur.get('cases') == old.get('cases') \
           and cur.get('state') == old.get('state'):
            continue
        bits = []
        if cur.get('refusals') != old.get('refusals'):
            bits.append('refusals %s -> %s' % (old.get('refusals'), cur.get('refusals')))
        if cur.get('cases') != old.get('cases'):
            bits.append('cases %s -> %s' % (old.get('cases'), cur.get('cases')))
        if cur.get('state') != old.get('state'):
            bits.append('state %s -> %s' % (old.get('state'), cur.get('state')))
        if cur.get('refusals', 0) > old.get('refusals', 0):
            why = 'a rule was added'
        elif cur.get('cases', 0) > old.get('cases', 0):
            why = 'a case was added'
        elif cur.get('refusals', 0) < old.get('refusals', 0):
            why = 'a refusal was removed'
        else:
            why = 'the measurement changed shape'
        out.append((rel, old, cur, why + ' (' + ', '.join(bits) + ')'))
    for rel in sorted(set(was) - set(now)):
        out.append((rel, was[rel], None, 'gone from the tree'))
    return out


def main(argv):
    if '--self-test' in argv:
        return self_test()
    now = snapshot()
    credit = workflow_credit(workflows_on_disk())
    if '--write-changed' in argv:
        try:
            prior = json.load(open(RECORD))
        except (OSError, ValueError):
            print('COULD-NOT-RUN: there is no readable record at %s, so there is nothing to refresh. Use --write '
                  'once to create it.' % os.path.relpath(RECORD, ROOT))
            return 3
        was = prior.get('files', {})
        changes = plan_changes(now, was)
        if not changes:
            print('nothing to refresh: every recorded entry already matches the tree')
            return 0
        # Say what it is about to do, entry by entry, before it does it. A refresh whose plan cannot be
        # read is the bulk rewrite with extra steps.
        print('this refresh would change %d of %d recorded entr%s:' %
              (len(changes), len(was), 'y' if len(changes) == 1 else 'ies'))
        for rel, old, cur, why in changes:
            if cur is None:
                print('  remove  %s - %s' % (rel, why))
            elif old is None:
                print('  add     %s - refusals %d, cases %d (%s)'
                      % (rel, cur.get('refusals', 0), cur.get('cases', 0), why))
            else:
                print('  update  %s - %s' % (rel, why))
        if '--dry-run' in argv:
            print('dry run: nothing was written')
            return 0
        # The same rule the bulk write enforces, applied to the entries this refresh would add.
        added_without_case = [rel for rel, old, cur, _ in changes
                              if old is None and cur and cur.get('cases', 0) == 0]
        if added_without_case:
            for rel in added_without_case:
                print('FAIL: %s is new, has refusals and no self-test case, so this refresh will not record it. '
                      'A refusal nobody has seen fire is a refusal that may not work.' % rel)
            print('FAIL: %d new file(s) would enter the record without a case; nothing was written'
                  % len(added_without_case))
            return 1
        fresh = dict(was)
        for rel, old, cur, _ in changes:
            if cur is None:
                fresh.pop(rel, None)
            else:
                fresh[rel] = cur
        json.dump({'note': prior.get('note', ''),
                   'recorded_at': prior.get('recorded_at') or datetime.date.today().isoformat(),
                   'recorded_commit': prior.get('recorded_commit') or head_commit(),
                   'files': fresh}, open(RECORD, 'w'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('refreshed %d entr%s in %s; %d left alone because they did not move'
              % (len(changes), 'y' if len(changes) == 1 else 'ies',
                 os.path.relpath(RECORD, ROOT), len(was) - len([c for c in changes if c[1] is not None])))
        return 0
    if '--write' in argv:
        try:
            prior = json.load(open(RECORD))
        except (OSError, ValueError):
            prior = {'files': {}}
        # The record keeps its date and its commit, and its only movement is downward. A file that was not in it
        # may join only if it brings a case: otherwise --write is a slot to buy and a new gate arrives recorded
        # rather than proved. A file with no refusals is not measured here at all, so it lands freely.
        added_without_case = sorted(rel for rel, cur in now.items()
                                    if rel not in prior.get('files', {}) and cur['cases'] == 0)
        if added_without_case:
            for rel in added_without_case:
                print('FAIL: %s is new, has %d refusal(s) and no self-test case, so --write will not record it. '
                      'A refusal nobody has seen fire is a refusal that may not work. Land the case with the rule, '
                      'or land the file without the refusals and add both together later - a file with no refusals '
                      'has nothing to prove and lands freely.' % (rel, now[rel]['refusals']))
            print('FAIL: %d new file(s) would enter the record without a case; nothing was written'
                  % len(added_without_case))
            return 1
        json.dump({'note': 'refusals and self-test assertions per gate file, from tools/ci/lint-fixture-coverage.py; '
                           'a ratio that may only improve. Both numbers are counts of text, not proof of coverage: '
                           'a refusal in a shared helper is counted at the helper, and one assertion can exercise '
                           'several rules. What this record catches is a change that adds a refusal without adding '
                           'a case.',
                   'recorded_at': prior.get('recorded_at') or datetime.date.today().isoformat(),
                   'recorded_commit': prior.get('recorded_commit') or head_commit(),
                   'files': now}, open(RECORD, 'w'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('WARNING: --write rewrote every entry, not only the ones that moved. Use --write-changed for '
              'a refresh somebody can review.')
        print('recorded %d file(s) to %s (recorded_at %s, from %s)'
              % (len(now), os.path.relpath(RECORD, ROOT),
                 prior.get('recorded_at') or 'today', prior.get('recorded_commit') or head_commit()))
        return 0
    try:
        was = json.load(open(RECORD))['files']
    except (OSError, ValueError):
        print('COULD-NOT-RUN: there is no readable record at %s, so there is nothing to compare against - run '
              '--write once to record the debt, and never again to make a failure go away'
              % os.path.relpath(RECORD, ROOT))
        return 3
    bad, improved = [], []
    for rel, cur in sorted(now.items()):
        old = was.get(rel)
        if old is None:
            if cur['refusals'] > 0 and cur['cases'] == 0:
                bad.append('%s: %d refusal(s) and no self-test at all, and this file is not in the record. '
                           'A new file must bring a case for its refusals; a file with no refusals has nothing '
                           'to prove and lands freely, so a lane that cannot write the case yet lands the file '
                           'without the refusals and adds both together later' % (rel, cur['refusals']))
            continue
        # The rule: a new refusal needs a new case. One new case may cover one new rule, so the comparison is
        # against the growth, not against parity.
        if cur['refusals'] > old['refusals'] and cur['cases'] <= old['cases']:
            bad.append('%s: %d refusal(s), was %d, and %d self-test case(s), was %d - a rule was added without a '
                       'fixture that must fail it%s'
                       % (rel, cur['refusals'], old['refusals'], cur['cases'], old['cases'],
                          credit_note(rel, credit)))
        elif cur['refusals'] < old['refusals'] or cur['cases'] > old['cases']:
            improved.append('%s: refusals %d -> %d, cases %d -> %d%s'
                            % (rel, old['refusals'], cur['refusals'], old['cases'], cur['cases'],
                               credit_note(rel, credit)))
    for rel in sorted(set(was) - set(now)):
        print('note: %s is gone from the tree; delete its record entry' % rel)
    for i in improved:
        print('improved: ' + i)
    for b in bad:
        print('FAIL: ' + b)
    if bad:
        print('FAIL: %d file(s) gained a rule without a fixture. Add the case that fails on the new refusal - a '
              'refusal nobody has seen fire is a refusal that may not work.' % len(bad))
        return 1
    no_fixture = sum(1 for c in now.values() if c['cases'] == 0 and c.get('state', 'none') == 'none')
    unreadable = sorted(rel for rel, c in now.items() if c['cases'] == 0 and c.get('state') == 'unreadable')
    credited = sorted(rel for rel in now if credit.get(rel))
    kinds = {}
    for c in now.values():
        kinds[c.get('kind', 'suite' if c['cases'] else 'unmeasured')] = \
            kinds.get(c.get('kind', 'suite' if c['cases'] else 'unmeasured'), 0) + 1
    print('fixture-coverage: %d file(s) measured, 0 new refusal without a case; %d file(s) carry a case in a '
          'workflow that exercises them' % (len(now), len(credited)))
    print('  what each file is: %d suite(s) with cases, %d inline-checked (a workflow runs it, so its refusals '
          'run there), %d nobody runs at all, %d suite(s) that print no count, %d recorded as not a suite'
          % (kinds.get('suite', 0), kinds.get('inline-checked', 0), kinds.get('nobody-runs-it', 0),
             len(unreadable), kinds.get('runner', 0)))
    print('  every recorded file is measured by the no-refusal-without-a-case rule, build scripts included. A build '
          'that runs and never takes the refusal path has not exercised the refusal, so "the build runs it" is not '
          'a fixture and a refusal added to a build script still owes a case. What is not measured is a file '
          'recorded as not a suite above, which has no refusals of its own. A decorative self-test is still a '
          'count filled with theatre; a table-driven one that walks the guard with named rows is a fixture')
    for rel, why in sorted(NON_SUITE.items()):
        print('  recorded as not a suite: %s - %s' % (rel, why))
    if unreadable:
        print('  a suite that prints nothing this record can count is not a suite with no cases - its lane has '
              'to run it and print the count it actually has, in the shape the record reads:')
        for rel in unreadable:
            print('    could-not-read  %s' % rel)
    return 0


def self_test():
    """The comparison itself, on a made-up record: growth without a case fails, growth with one passes."""
    global snapshot
    real = snapshot
    problems = []
    # The measurement itself, before the comparison: a file that records its cases with failures.push is
    # asserting, and the pattern missed it once - derive-downloads.mjs gained a refusal and a case in the
    # same commit and this gate counted the case as absent.
    if not ASSERT.search('failures.push("a rule with no fixture");'):
        problems.append('the assertion pattern does not count a failures.push case')
    # The attribution, both directions: a workflow that names the script and asserts something is a case for it,
    # and the same workflow with its assertion removed is not. The second half is the one that matters - a
    # measurement that only ever credits is a measurement that cannot be watched failing.
    script = 'tools/example/gate.mjs'
    with_case = workflow_credit([('.github/workflows/example.yml',
                                 'run: node %s\n        assert the package reads back\n' % script)])
    without = workflow_credit([('.github/workflows/example.yml', 'run: node %s\n' % script)])
    if with_case.get(script) != ['.github/workflows/example.yml']:
        problems.append('a workflow that exercises a script and asserts something is not counted as its case')
    if without:
        problems.append('a workflow that only names a script, asserting nothing, is counted as a case')
    try:
        cases = [
            ('a new refusal with no new case fails', {'a.sh': {'refusals': 5, 'cases': 2}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 1),
            ('a new refusal with a new case passes', {'a.sh': {'refusals': 5, 'cases': 3}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            ('a case added without a refusal passes', {'a.sh': {'refusals': 4, 'cases': 3}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            # A file that was not in the record may not buy a slot in it: the comparison above is about growth in
            # a file already recorded, this one about a file arriving with refusals and no case.
            ('a new file with refusals and no case fails', {'b.sh': {'refusals': 3, 'cases': 0}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 1),
            ('a new file that brings a case passes', {'b.sh': {'refusals': 3, 'cases': 2}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
        ]
        for name, now, was, want in cases:
            snapshot = lambda n=now: n
            tmp = RECORD + '.selftest'
            json.dump({'files': was}, open(tmp, 'w'))
            saved = RECORD
            globals()['RECORD'] = tmp
            import io
            import contextlib
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = main([])
            globals()['RECORD'] = saved
            os.unlink(tmp)
            if rc != want:
                problems.append('%s: exit %d, wanted %d' % (name, rc, want))
            elif want == 1 and 'refusal' not in buf.getvalue():
                # Both failure shapes must name the refusals they are about: the growth one and the new-file one.
                problems.append('%s: failed but did not say why' % name)
        # The refresh mode: exactly the entries that moved, and nothing else. A mode that rewrote the
        # whole record would mix every lane's improvement into one unreviewable commit, which is why
        # --write is not used for a refresh any more.
        # d.sh is the entry that tells a targeted refresh from a bulk rewrite: its counts did not move,
        # so a refresh must leave it exactly as it stands - including the field this measurement does not
        # read. A bulk write replaces every entry with today's shape and would silently drop it.
        was = {'a.sh': {'refusals': 4, 'cases': 2, 'state': 'cases'},
               'b.sh': {'refusals': 5, 'cases': 3, 'state': 'cases'},
               'c.sh': {'refusals': 2, 'cases': 1, 'state': 'cases'},
               'd.sh': {'refusals': 3, 'cases': 1, 'state': 'cases', 'kept': 'a field a bulk write drops'}}
        now = {'a.sh': {'refusals': 4, 'cases': 2, 'state': 'cases'},          # unchanged
               'b.sh': {'refusals': 6, 'cases': 4, 'state': 'cases'},          # moved: a rule and a case
               'c.sh': {'refusals': 2, 'cases': 1, 'state': 'cases'},          # unchanged
               'd.sh': {'refusals': 3, 'cases': 1, 'state': 'cases'}}          # unchanged, and must stay as it was
        snapshot = lambda n=now: n
        tmp = RECORD + '.refresh'
        json.dump({'note': 'x', 'recorded_at': '2026-12-11', 'recorded_commit': 'abc1234', 'files': was},
                  open(tmp, 'w'))
        saved = globals()['RECORD']
        globals()['RECORD'] = tmp
        import contextlib
        import io as _io
        buf = _io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(['--write-changed'])
        after = json.load(open(tmp))['files']
        plan = plan_changes(now, was)
        globals()['RECORD'] = saved
        os.unlink(tmp)
        if rc != 0:
            problems.append('a refresh with one moved entry exited %d, wanted 0' % rc)
        if len(plan) != 1 or plan[0][0] != 'b.sh':
            problems.append('the refresh plan named %r, wanted exactly b.sh' % [c[0] for c in plan])
        if after.get('a.sh') != was['a.sh'] or after.get('c.sh') != was['c.sh']:
            problems.append('the refresh changed an entry that had not moved')
        if after.get('d.sh') != was['d.sh']:
            problems.append('the refresh rewrote an entry that had not moved, rather than leaving it as it '
                            'stands - that is the bulk rewrite wearing the refresh\'s name')
        if after.get('b.sh') != now['b.sh']:
            problems.append('the refresh did not write the entry that had moved')
        if 'b.sh' not in buf.getvalue() or 'a.sh' in buf.getvalue():
            problems.append('the refresh did not print which entry it would change and why')
        if 'dry run' in buf.getvalue():
            problems.append('the refresh reported a dry run while it was writing')
    finally:
        snapshot = real
    if problems:
        print('SELF-TEST FAILED')
        for p in problems:
            print('  ' + p)
        return 1
    print('self-test: a refusal added without a case fails the check, the same refusal with a case passes, a '
          'case added on its own passes, a file new to the record fails without a case and passes with one, a '
          'case living in a workflow that exercises the script is counted and stops counting when it goes, '
          'and a refresh moves exactly the entries that moved, printing which and why, and leaving the rest '
          'alone')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
