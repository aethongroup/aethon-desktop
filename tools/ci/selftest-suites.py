#!/usr/bin/env python3
"""Run the self-tests the tree exposes, and say in numbers what it ran and what it did not.

Measured 2026-12-13: 172 scripts under tools/ expose --self-test and 77 of them are never called with it from any
workflow. The fixture-coverage lint counts cases; nothing runs them. Two different facts, and only one of them was
true. Wiring 77 scripts into workflows one at a time is work nobody will do, so this finds them and runs them.

Three buckets, and every discovered script is in exactly one:

  runs      this runner executes it and reads its exit code
  skip      declared, with the reason - emulator, adb, a device, the network, credentials. A skip with no reason is
            the thing this record exists to prevent
  unread    in neither of the above. Carried as a named list and printed, never silent: the number is the
            makes the other sixty invisible, and an invisible majority is how 77 became 77

A fifth number, from the fixture-coverage record rather than from discovery:

  nocase    a gate file with refusals and no self-test case at all. That is not "unread": the file is fully
            classified, it is a gate with no proof. One number doing both jobs is how a count stops being read,
            so this one is separate, carries each file with its owner, and fails the run when a file appears
            that the record does not name.

Four controls, all of them the shape this tree settled on tonight:

  - green at the declared counts
  - red on a script in none of the three buckets
  - red when the record overstates - a declared path that no longer exists
  - red when discovery finds an unread script the record does not name, or names one that has been read,

And the rule that makes all of it worth reading: the summary prints what it examined on every run, green or red. A gate
that ran zero suites and exits green is the lie; a gate that ran 20 of 172 and does not say so is the same lie with a
bigger number.

Usage: python3 tools/ci/selftest-suites.py [--write] [--self-test] [--timeout SECONDS]
Exit: 0 the sets match and every suite in `runs` passed, 1 a finding, 3 a suite that could not run for an undeclared
      reason or a record that could not be read.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RECORD = os.path.join(ROOT, 'tools', 'ci', 'selftest-suites.json')
SUFFIXES = ('.sh', '.py', '.mjs', '.js')
MARKER = '--self-test'
DEFAULT_TIMEOUT = 120

# A SUITE'S BOUND BELONGS TO THE SUITE. One global 120s made the two slowest suites permanently unmeasurable,
# and a suite that is always could-not-run is a suite that has quietly stopped existing. Measured on
# 2026-12-25, job 160037596679: "COULD-NOT-RUN tools/release/deploy-prism.sh: did not finish inside 120s" -
# the suite is 23 cases and two of them run the deploy script itself end to end, one of which waits out a
# child that holds the pipe. A per-suite number means raising one does not raise the rest, and the reason a
# suite needs more is written beside it rather than in a commit nobody reads at 2am.
SUITE_TIMEOUTS = {
    # 23 cases; the flow test runs the whole script with nothing supplied, and the bounded-call case waits out
    # a child that holds the pipe. Measured 2026-12-25 with the network reachable: about 160s.
    'tools/release/deploy-prism.sh': 300,
}


def timeout_for(path):
    """The bound this suite runs under: its own if it has one, otherwise the default."""
    return SUITE_TIMEOUTS.get(path, DEFAULT_TIMEOUT)


def discover(root):
    """Every script under tools/ that answers --self-test, AND every *.test.mjs beside it.

    The second half was missing until 2026-12-19, and the cost was a red main nobody saw: 3a26291be
    landed tools/release/sentrix-health-route.test.mjs, which has no --self-test marker because it is
    a suite you run, not a script you ask. Discovery only looked for the marker, so the file was in
    none of the three buckets - and a file in none of the three buckets is the thing this record
    exists to make impossible. A test file nobody registers is a test nobody runs.
    """
    found = []
    for base, dirs, files in os.walk(os.path.join(root, 'tools')):
        dirs[:] = [d for d in dirs if d not in ('node_modules', '.git', '__pycache__', 'dist', 'build')]
        for f in sorted(files):
            if not f.endswith(SUFFIXES):
                continue
            p = os.path.join(base, f)
            rel = os.path.relpath(p, root).replace(os.sep, '/')
            if f.endswith('.test.mjs'):
                found.append(rel)
                continue
            try:
                with open(p, encoding='utf-8', errors='ignore') as fh:
                    if MARKER in fh.read():
                        found.append(rel)
            except OSError:
                continue
    return sorted(found)


def command(path):
    # A *.test.mjs is a suite you run, not a script you ask: no marker, and its exit code is the verdict.
    if path.endswith('.test.mjs'):
        return ['node', path]
    if path.endswith('.py'):
        return [sys.executable, path, MARKER]
    if path.endswith(('.mjs', '.js')):
        return ['node', path, MARKER]
    return ['bash', path, MARKER]


COVERAGE = os.path.join(ROOT, 'tools', 'ci', 'fixture-coverage.json')


def nocase(root=None):
    """Gates with refusals and no self-test case, from the fixture-coverage record. None if it cannot be read."""
    root = root or ROOT
    try:
        with open(os.path.join(root, 'tools', 'ci', 'fixture-coverage.json'), encoding='utf-8') as fh:
            doc = json.load(fh)
    except (OSError, ValueError):
        return None
    files = doc.get('files')
    if not isinstance(files, dict):
        return None
    # The record's own classification, not a predicate recomputed here. `state: none` is the record saying a gate
    # has no case; refusals>0 and cases==0 is a different question that answers 66 where the record says 48,
    # because the record also carries the files whose cases run inline in a workflow or through a runner. I
    # reported 95 by measuring the tree myself with neither of those credit maps, which is the same defect as the
    # assertion pattern: the thing measuring was wrong. The record is the authority for its own number.
    out = []
    for path, v in files.items():
        if not isinstance(v, dict):
            continue
        if v.get('state') == 'none':
            out.append(path if path.startswith('tools/') else 'tools/' + path)
    return sorted(out)


def load_record(path=RECORD):
    try:
        with open(path, encoding='utf-8') as fh:
            doc = json.load(fh)
    except (OSError, ValueError):
        return None
    if not isinstance(doc.get('runs'), list) or not isinstance(doc.get('skip'), dict):
        return None
    return doc


def classify(found, record):
    runs = [p for p in record['runs'] if p in found]
    skip = {p: why for p, why in record['skip'].items() if p in found}
    # A script the runner cannot drive on its own - it wants an env var, a device, a credential - is skipped
    # with its reason in the same bucket, so it stops reading as an unread test nobody has looked at.
    skip.update({p: why for p, why in (record.get('unread_skip') or {}).items() if p in found})
    unread = [p for p in found if p not in record['runs'] and p not in skip]
    vanished = [p for p in list(record['runs']) + list(record['skip']) + list(record.get('unread_skip') or {})
                if p not in found]
    return runs, skip, unread, vanished


def run_suite(path, timeout):
    """(code, first line that says something). 0 pass, 1 fail, 3 could-not-run for any other exit."""
    try:
        p = subprocess.run(command(path), cwd=ROOT, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return 3, 'did not finish inside %ds' % timeout
    except FileNotFoundError as e:
        return 3, 'the interpreter is not here (%s)' % e
    out = (p.stdout + '\n' + p.stderr).strip().splitlines()
    said = ''
    for line in out:
        if re.search(r'FAIL|COULD-NOT-RUN|CANNOT MEASURE|PASS|passed|ok\b', line, re.I):
            said = line.strip()[:200]
            break
    # A FAILURE'S REASON MUST NOT BE A PASS LINE. Measured 2026-12-22, Hygiene full run 50969674615: two
    # suites print a PASS line for every case they get right and then report the ones they did not -
    # tools/ci/concurrency-fixture.mjs ("SELFTEST FAIL (11 of 15 cases): 4 of the concurrency properties do
    # not hold") and tools/release/lift-prism.test.mjs ("lift-prism: 4 of 12 cases failed"). The loop above
    # took the first verdict-shaped line, which for both was a PASS, so the report read
    # "FAIL tools/ci/concurrency-fixture.mjs: PASS: the key this fixture reads is evaluated..." - a reason
    # that argues against its own verdict, which is worse than no reason at all.
    said_fail = ''
    for line in out:
        if re.search(r'FAIL|COULD-NOT-RUN|CANNOT MEASURE', line, re.I):
            said_fail = line.strip()[:200]
            break
    if p.returncode == 0:
        return 0, said
    if p.returncode == 1:
        # A TRACEBACK'S FIRST LINE SAYS NOTHING. This reported the first line that looked like a verdict,
        # so a suite that died on an import reported "Traceback (most recent call last):" and stopped
        # there - measured 2026-12-20, Hygiene full run 50595860202: "FAIL tools/release/frame-content.py:
        # Traceback (most recent call last):" with the exception's own line, the one that names the missing
        # module, never printed. The last line is carried too, and only when it differs.
        first = said_fail or (out[0].strip()[:200] if out else 'exited 1 with nothing printed')
        # A FAILURE'S OWN EVIDENCE IS NOT ONE LINE. Measured 2026-12-20, Hygiene full run 50601425932:
        # tools/release/ensure-release.sh printed "SELF-TEST FAIL concurrent: 2 leg(s) said they created it
        # and 2 create(s) actually happened" and then the two legs' output, which is the only thing that
        # says whether the lock raced or the script mis-reported - and none of it reached the log, because
        # this function carried one line. The last few non-empty lines are carried with the first, bounded,
        # so a multi-line failure arrives as its own evidence.
        tail = [l.strip()[:160] for l in out if l.strip()][-6:]
        detail = ' | '.join(tail)
        if not detail or detail == first:
            return 1, first
        return 1, '%s || %s' % (first, detail)
    return 3, said or 'exited %d' % p.returncode


def verdict(found, record, timeout, runner=run_suite):
    """(code, lines). One place the rule lives, so the self-test drives the same path the run does."""
    runs, skip, unread, vanished = classify(found, record)
    lines = []
    problems = []
    declared = record.get('nocase') or {}
    named = set(declared.get('named') or [])
    owners = declared.get('owners') or {}
    actual_nocase = nocase()
    if actual_nocase is None:
        problems.append('tools/ci/fixture-coverage.json could not be read, so which gates have refusals and no '
                        'case is unknown and that number is not being measured')
    else:
        for path in actual_nocase:
            if path not in named:
                problems.append('%s has refusals and no self-test case and is not in the record - a gate with no '
                                'proof is a finding, and the count may only fall' % path)
        for path in sorted(named - set(actual_nocase)):
            problems.append('%s is in the record as a gate with no case and now has one - drop it in the same '
                            'commit that adds the case, or the number stops falling for a reason' % path)
    if vanished:
        problems.append('the record names %d script(s) that are no longer in the tree, so it overstates what exists: %s'
                        % (len(vanished), ', '.join(vanished[:4])))
    # The number is the list. A count kept beside a list is two numbers for one fact, and it drifts: on
    # 2026-12-16 the record declared 0 unread beside 110 names while discovery found 112. So the check is
    # discovery against the names, in both directions, and there is nothing else to keep in step.
    declared_unread = record.get('unread_named')
    if not isinstance(declared_unread, list):
        problems.append('the record carries no unread_named list, so which scripts are unread is not declared and '
                        'discovery cannot be checked against anything')
    else:
        names = set(declared_unread)
        unnamed = [p for p in unread if p not in names]
        if unnamed:
            # EVERY NAME, NOT THE FIRST FOUR. The list was cut at four with no ellipsis, so a log said
            # "32 script(s) are unread and not named in the record" and named four of them: a number
            # nobody can act on, which is what the record exists to prevent. One per line, so a reader
            # can copy them.
            problems.append('%d script(s) are unread and not named in the record:\n    %s'
                            % (len(unnamed), '\n    '.join(unnamed)))
        read_now = [p for p in declared_unread if p in found and p not in unread]
        if read_now:
            problems.append('%d script(s) the record names as unread are now in another bucket, so the name has to '
                            'leave the list in the same commit that read them: %s'
                            % (len(read_now), ', '.join(read_now[:4])))
    failed, couldnot = [], []
    for path in runs:
        code, said = runner(path, timeout_for(path))
        if code == 1:
            failed.append((path, said))
        elif code == 3:
            couldnot.append((path, said))
    lines.append('selftest-suites: found %d, runs %d, skip %d with a reason, unread %d, nocase %d'
                 % (len(found), len(runs), len(skip), len(unread),
                    0 if actual_nocase is None else len(actual_nocase)))
    lines.append('  ran %d of %d: %d passed, %d failed, %d could not run'
                 % (len(runs), len(found), len(runs) - len(failed) - len(couldnot), len(failed), len(couldnot)))
    # DECLARED BUT NOT CALLED: PRINTED, NEVER A PROBLEM. The record declares a script in runs; the tree is
    # supposed to call it. Where nothing visible calls it, that is a finding a person reads, not a red: the
    # finder cannot see a path built at run time, a call through a variable or a call from another
    # repository, so the number is the floor of the drift and the record's own note says so in words.
    dnc = record.get('declared_not_called')
    if isinstance(dnc, list):
        lines.append('  declared but not called: %d of the %d declared scripts have no call site this tree can see'
                     % (len(dnc), len(runs)))
        if dnc:
            lines.append('    %s' % ', '.join(dnc))
        if record.get('declared_not_called_note'):
            lines.append('    %s' % record['declared_not_called_note'])
    for path, said in failed:
        lines.append('  FAIL %s: %s' % (path, said))
    for path, said in couldnot:
        lines.append('  COULD-NOT-RUN %s: %s' % (path, said))
    for path, why in sorted(skip.items())[:0]:
        pass
    if unread:
        lines.append('  unread %d: %s%s' % (len(unread), ', '.join(unread[:5]),
                                           ' ...' if len(unread) > 5 else ''))
    for path in (actual_nocase or []):
        if path not in named:
            lines.append('  nocase %s (owner: %s)' % (path, owners.get(path, 'not named')))
    for p in problems:
        lines.append('  FAIL %s' % p)
    if failed or problems:
        return 1, lines
    # A COULD-NOT-RUN IS ACCEPTABLE ONLY WHEN THE RECORD ALREADY SAYS WHY. This job's own name is the
    # contract - "every self-test in the tree runs, or the record says why it cannot" - and until
    # 2026-12-20 it exited 3 on any could-not-run, which made it red every run for
    # tools/ci/site-deploy-promote-test.sh: a script that refuses because a product is not checked out
    # in this tree, with the reason printed and correct. A job that is always red is a job nobody reads,
    # and the could-not-run was never the thing that needed fixing.
    #
    # The distinction is the record, not the exit code: a suite that could not run and IS in the skip
    # bucket has a stated reason, so the run is green and says so in its output. One that could not run
    # and is NOT in the record is exactly the silent inability this sweep exists to catch - missing
    # Pillow, a missing interpreter - and it still exits 3.
    unrecorded = [(p, said) for p, said in couldnot if p not in skip]
    if unrecorded:
        return 3, lines
    if couldnot:
        lines.append('  every could-not-run above is in the record with its reason, so nothing here is unmeasured silently')
    return 0, lines


def write_record(found):
    """Record what exists now. Reads nothing, runs nothing: it says what the buckets are, and a human edits them."""
    doc = {
        'why': ('The three buckets for every script in the tree that answers --self-test. A script in none of them is a '
                'finding, which is what keeps the unread majority visible instead of silent. Moving a script into runs '
                'or skip must lower the unread count in the same commit.'),
        'measured_at': '2026-12-13',
        'runs': [],
        'skip': {},
        'unread_named': sorted(found),
    }
    with open(RECORD, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(doc, indent=2) + '\n')
    print('record written: %d script(s) found, all of them unread until somebody reads one' % len(found))
    return 0


def self_test():
    """The four controls and the summary line, driven through verdict() - the function the run calls."""
    bad = 0
    # The baseline declares today's gates-with-no-case, so the controls below are about the bucket's rules and
    # not about the tree's current debt.
    ok = {'runs': ['a.sh'], 'skip': {'b.sh': 'needs an emulator'}, 'unread_named': ['c.sh'],
          'nocase': {'named': nocase() or []}}

    def check(label, found, record, want, must, runner=None):
        nonlocal bad
        code, lines = verdict(found, record, 5, runner or (lambda p, t: (0, 'PASS')))
        text = '\n'.join(lines)
        if code != want or must not in text:
            bad += 1
            print('  WRONG %s: wanted %d and %r, got %d\n%s' % (label, want, must, code, text))

    check('the declared sets', ['a.sh', 'b.sh', 'c.sh'], ok, 0, 'found 3, runs 1, skip 1 with a reason, unread 1')
    check('a script in no bucket', ['a.sh', 'b.sh', 'c.sh', 'd.sh'], ok, 1, 'unread and not named in the record')
    check('a declared script that no longer exists', ['a.sh', 'c.sh'], ok, 1, 'no longer in the tree')
    check('a named unread script that has been read must leave the list',
          ['a.sh', 'b.sh', 'c.sh'], dict(ok, runs=['a.sh', 'c.sh']), 1, 'has to leave the list')
    check('a suite that fails', ['a.sh', 'b.sh', 'c.sh'], ok, 1, 'FAIL a.sh',
          runner=lambda p, t: (1, 'FAIL: the case that must fail did not'))
    check('a suite that could not run', ['a.sh', 'b.sh', 'c.sh'], ok, 3, 'COULD-NOT-RUN a.sh',
          runner=lambda p, t: (3, 'needs a device'))
    # A FAILURE'S REASON IS NEVER A PASS LINE. Driven through run_suite - the function the run actually calls -
    # because the bug was in how it chose the line, not in how verdict() printed it: a suite that prints PASS
    # lines for the cases it gets right and then reports the rest was reported as "FAIL <path>: PASS: ...".
    _t = tempfile.mkdtemp()
    try:
        _suite = os.path.join(_t, 'pass-then-fail.sh')
        with open(_suite, 'w', encoding='utf-8') as fh:
            fh.write('#!/usr/bin/env bash\necho "PASS: the case that works"\necho "SELFTEST FAIL: 4 of 15 cases do not hold"\nexit 1\n')
        _code, _said = run_suite(_suite, 30)
        if _code != 1 or 'SELFTEST FAIL' not in _said or _said.startswith('PASS'):
            bad += 1
            print('  WRONG a suite that passes some cases and fails: wanted 1 and the FAIL line, got %d %r' % (_code, _said))
        _ok = os.path.join(_t, 'pass.sh')
        with open(_ok, 'w', encoding='utf-8') as fh:
            fh.write('#!/usr/bin/env bash\necho "PASS: every case holds"\nexit 0\n')
        _code2, _said2 = run_suite(_ok, 30)
        if _code2 != 0 or 'PASS' not in _said2:
            bad += 1
            print('  WRONG a suite that passes: wanted 0 and its PASS line, got %d %r' % (_code2, _said2))
    finally:
        shutil.rmtree(_t, ignore_errors=True)
    check('zero suites is printed, never silent',
          ['b.sh', 'c.sh'], {'runs': [], 'skip': {'b.sh': 'needs an emulator'}, 'unread_named': ['c.sh'],
                             'nocase': {'named': nocase() or []}}, 0, 'ran 0 of 2')
    # The nocase number, driven through the same function the run uses.
    import shutil as _sh
    tmp = tempfile.mkdtemp()
    try:
        os.makedirs(os.path.join(tmp, 'tools', 'ci'))
        def cov(pairs):
            with open(os.path.join(tmp, 'tools', 'ci', 'fixture-coverage.json'), 'w', encoding='utf-8') as fh:
                json.dump({'files': {k: {'refusals': r, 'cases': c, 'state': 'none' if c == 0 else 'cases'}
                                     for k, (r, c) in pairs.items()}}, fh)
        global ROOT
        real_root = ROOT
        ROOT = tmp
        try:
            cov({'a.sh': (2, 0)})
            code, text = verdict(['x.sh'], {'runs': ['x.sh'], 'skip': {}, 'unread_named': [],
                                            'nocase': {'named': ['tools/a.sh'], 'owners': {'tools/a.sh': 'lane A'}}},
                                 5, lambda p, t: (0, ''))
            if code != 0 or 'nocase 1' not in '\n'.join(text):
                bad += 1; print('  WRONG a declared gate with no case: wanted green and nocase 1, got %d' % code)
            cov({'a.sh': (2, 0), 'b.sh': (1, 0)})
            code, text = verdict(['x.sh'], {'runs': ['x.sh'], 'skip': {}, 'unread_named': [],
                                            'nocase': {'named': ['tools/a.sh'], 'owners': {}}}, 5,
                                 lambda p, t: (0, ''))
            if code != 1 or 'is not in the record' not in '\n'.join(text):
                bad += 1; print('  WRONG a gate with no case that the record does not name: wanted red naming it')
            cov({'a.sh': (2, 3)})
            code, text = verdict(['x.sh'], {'runs': ['x.sh'], 'skip': {}, 'unread_named': [],
                                            'nocase': {'named': ['tools/a.sh'], 'owners': {}}}, 5,
                                 lambda p, t: (0, ''))
            if code != 1 or 'now has one' not in '\n'.join(text):
                bad += 1; print('  WRONG a declared gate that gained a case: wanted red asking for the record to move')
            # A could-not-run that the record already explains is not a red, and one it does not is. The two
            # directions are the whole point of the rule: an inability with a stated reason is the record
            # doing its job, an inability without one is the silence this sweep exists to break.
            code, text = verdict(['x.sh'], {'runs': ['x.sh'], 'skip': {'x.sh': 'the product is not checked out'},
                                            'unread_named': [], 'nocase': {'named': [], 'owners': {}}}, 5,
                                 lambda p, t: (3, 'COULD-NOT-RUN: no deploy script here'))
            if code != 0 or 'is in the record with its reason' not in '\n'.join(text):
                bad += 1; print('  WRONG a could-not-run the record explains: wanted green saying it is recorded')
            code, text = verdict(['x.sh'], {'runs': ['x.sh'], 'skip': {}, 'unread_named': [],
                                            'nocase': {'named': [], 'owners': {}}}, 5,
                                 lambda p, t: (3, 'COULD-NOT-RUN: no deploy script here'))
            if code != 3:
                bad += 1; print('  WRONG a could-not-run the record does not explain: wanted exit 3')
            os.remove(os.path.join(tmp, 'tools', 'ci', 'fixture-coverage.json'))
            code, text = verdict(['x.sh'], {'runs': ['x.sh'], 'skip': {}, 'unread_named': [],
                                            'nocase': {'named': []}}, 5, lambda p, t: (0, ''))
            if code != 1 or 'could not be read' not in '\n'.join(text):
                bad += 1; print('  WRONG a missing coverage record: wanted red saying the number was not measured')
        finally:
            ROOT = real_root
    finally:
        _sh.rmtree(tmp, ignore_errors=True)
    if bad:
        print('SELF-TEST FAIL')
        return 1
    print('SELF-TEST PASS: the declared sets are green and the counts are printed on the green line; a script in no '
          'bucket, a declared script that has gone, and an unread count that fell without the record moving are all '
          'findings; a failing suite is exit 1 naming it, a suite that could not run is exit 3 naming it unless the record already explains it, in which case the run is green and says so; a run '
          'that executed nothing says so in numbers rather than reading as a pass; and the gates with no case are '
          'their own number - declared with an owner, red when one arrives unnamed, red when one gains a case and '
          'the record does not move, and red when the coverage record itself cannot be read')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    timeout = DEFAULT_TIMEOUT
    if '--timeout' in argv:
        timeout = int(argv[argv.index('--timeout') + 1])
    found = discover(ROOT)
    if '--write' in argv:
        return write_record(found)
    record = load_record()
    if record is None:
        print('COULD-NOT-RUN: %s could not be read, so which of the %d self-tests are declared is unknown and nothing '
              'was run' % (RECORD, len(found)))
        return 3
    code, lines = verdict(found, record, timeout)
    print('\n'.join(lines))
    return code


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
