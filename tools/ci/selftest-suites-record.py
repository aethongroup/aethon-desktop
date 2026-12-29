#!/usr/bin/env python3
"""The writer for tools/ci/selftest-suites.json: membership is derived, every human word is kept.

WHY THIS EXISTS. The record is generated and CI only reads it: hygiene-full.yml runs
`selftest-suites.py --self-test` and gate-vs-base over the file, and nothing in the repository wrote it.
`selftest-suites.py --write` is not that writer - its own docstring says "Record what exists now. Reads
nothing, runs nothing: it says what the buckets are, and a human edits them", and measured on
2026-12-29 it turned runs 367 -> 0, skip 7 -> 0, unread_named 0 -> 647 and dropped how_measured,
nocase, unread_skip, unread_note and unread_purpose. A job running that would have committed a record
that declares every script unread, with the reasons gone and the red moved somewhere else.

So this writer does the one thing that is derivable and touches nothing else:

  DERIVED      membership. A script discovery finds that is in no bucket goes into unread_named - NAMED,
               so the check prints it and nobody reads its absence as silence. A script that has gone
               leaves whichever bucket it was in.
  PRESERVED    skip and unread_skip with their reasons (a writer cannot invent a reason), nocase (it is
               derived from the fixture-coverage record, not from this one), and every prose field
               (why, how_measured, unread_note, unread_purpose).
  PRESERVED    runs, trimmed to what exists. It is the record's claim about what the job runs; a writer
               that ran nothing must not move a script into it, and must not silently drop one that is
               still in the tree.

It writes only when the bytes change, so a job can run it on every push without producing empty commits.

Usage:
  python3 tools/ci/selftest-suites-record.py --check      # exit 1 if the record would change, naming what
  python3 tools/ci/selftest-suites-record.py --write      # rewrite it, only if the bytes change
  python3 tools/ci/selftest-suites-record.py --self-test  # a script added, a script removed, and no change
Exit: 0 clean (or written), 1 the record would change (--check), 3 could not read.
"""
import argparse
import importlib.util
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RECORD = os.path.join(ROOT, 'tools', 'ci', 'selftest-suites.json')


def load_calls():
    """The call-site finder, loaded by path for the same reason discover() is: one implementation."""
    path = os.path.join(HERE, 'selftest-suites-calls.py')
    spec = importlib.util.spec_from_file_location('selftest_suites_calls', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    if not hasattr(mod, 'bucket'):
        raise SystemExit('COULD-NOT-RUN: %s has no bucket(), so the call sites cannot be found' % path)
    return mod.bucket


def load_discover():
    """One discovery, not two: the reader's own discover(), loaded from its file.

    The file is named with a hyphen, so it is loaded by path rather than imported. If it ever stops
    exposing discover(), this says so instead of quietly discovering nothing.
    """
    path = os.path.join(HERE, 'selftest-suites.py')
    spec = importlib.util.spec_from_file_location('selftest_suites', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    if not hasattr(mod, 'discover'):
        raise SystemExit('COULD-NOT-RUN: %s has no discover(), so membership cannot be derived' % path)
    return mod.discover


def root_of(record_path):
    return os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(record_path))))


def derive(record, found, calls=None, root=ROOT):
    """(new record, what moved). The record's declared words survive; only membership moves."""
    found = list(found)
    in_tree = set(found)
    runs = [p for p in record.get('runs') or [] if p in in_tree]
    skip = {p: w for p, w in (record.get('skip') or {}).items() if p in in_tree}
    unread_skip = {p: w for p, w in (record.get('unread_skip') or {}).items() if p in in_tree}
    named = [p for p in record.get('unread_named') or [] if p in in_tree]
    claimed = set(runs) | set(skip) | set(unread_skip) | set(named)
    new = sorted(p for p in found if p not in claimed)
    out = dict(record)
    out['runs'] = runs
    out['skip'] = skip
    if 'unread_skip' in record:
        out['unread_skip'] = unread_skip
    out['unread_named'] = sorted(set(named) | set(new))
    # DECLARED BUT NOT CALLED: a number a reader can act on, printed on every run, and nothing that
    # reds. The finder states its own blind spots - a path built at run time, a call through a variable,
    # a call in another repository - so this is the FLOOR of the drift and the note says so in words.
    if calls is not None:
        _yes, not_called = calls(runs, root)
        out['declared_not_called'] = sorted(p for p, _ in not_called)
        out['declared_not_called_note'] = (
            '%d of the %d scripts this record declares in runs have no call site this tree can see. '
            'That is a FLOOR and not a fact: a path built at run time, a call through a variable and a '
            'call from another repository are invisible to the finder. Nothing is removed from runs on '
            'the strength of it, and nothing reds on it.' % (len(not_called), len(runs)))
    moved = {
        'added': new,
        'dropped': sorted((set(record.get('runs') or []) | set((record.get('skip') or {}))
                           | set((record.get('unread_skip') or {}))
                           | set(record.get('unread_named') or [])) - in_tree),
    }
    return out, moved


def render(doc):
    return json.dumps(doc, indent=2) + '\n'


def say(moved, path):
    bits = []
    if moved['added']:
        bits.append('%d newly discovered script(s) went into unread_named: %s'
                    % (len(moved['added']), ', '.join(moved['added'])))
    if moved['dropped']:
        bits.append('%d script(s) named here are no longer in the tree and left their bucket: %s'
                    % (len(moved['dropped']), ', '.join(moved['dropped'])))
    if not bits:
        bits.append('nothing moved')
    print('%s: %s' % (path, '; '.join(bits)))


def run(root, record_path, write, calls=None):
    discover = load_discover()
    try:
        with open(record_path, encoding='utf-8') as fh:
            record = json.load(fh)
    except Exception as exc:
        print('COULD-NOT-RUN: %s could not be read (%s), so nothing was derived' % (record_path, exc), file=sys.stderr)
        return 3
    found = discover(root)
    if not found:
        print('COULD-NOT-RUN: discovery found no script under %s/tools, so a record written now would name '
              'nothing' % root, file=sys.stderr)
        return 3
    out, moved = derive(record, found, calls=calls if calls is not None else load_calls(),
                        root=root_of(record_path))
    before, after = render(record), render(out)
    if before == after:
        print('the record already describes this tree: %d script(s) discovered, nothing moved' % len(found))
        return 0
    say(moved, os.path.relpath(record_path, root))
    if write:
        with open(record_path, 'w', encoding='utf-8') as fh:
            fh.write(after)
        print('written: %s' % record_path)
        return 0
    print('--check: the record would change; run --write to write it')
    return 1


def self_test():
    """Both directions on a tree built for the purpose: one added, one removed, one unchanged."""
    scratch = tempfile.mkdtemp()
    bad = 0
    # A STUB FINDER, NOT THE REAL ONE. The call-site finder has its own self-test and walks a real tree;
    # what THIS test is about is that whatever the finder says lands in the record as a named bucket with
    # its caveat. Handing it a stub keeps the case about the wiring, and keeps this test from taking a
    # minute to say "the bucket is wired".
    def stub_calls(runs, root):
        return ([(p, 'stub') for p in runs if p != 'tools/keep.sh'],
                [(p, 'stub') for p in runs if p == 'tools/keep.sh'])
    try:
        tools = os.path.join(scratch, 'tools')
        os.makedirs(tools, exist_ok=True)
        record = os.path.join(tools, 'record.json')
        keep = os.path.join(tools, 'keep.sh')
        gone = os.path.join(tools, 'gone.sh')
        for p in (keep, gone):
            with open(p, 'w', encoding='utf-8') as fh:
                fh.write('#!/usr/bin/env bash\necho "--self-test"\n')
        base = {'why': 'a prose field a writer must not touch', 'runs': ['tools/keep.sh', 'tools/gone.sh'],
                'skip': {}, 'unread_skip': {}, 'unread_named': [], 'nocase': {'count': 3, 'named': ['x']},
                'how_measured': 'measured once, by hand, in words'}
        with open(record, 'w', encoding='utf-8') as fh:
            fh.write(render(base))

        # A SCRIPT IS REMOVED: it leaves its bucket, the prose survives, nothing is added.
        os.remove(gone)
        rc = run(scratch, record, True, calls=stub_calls)
        after = json.load(open(record, encoding='utf-8'))
        if rc != 0 or after['runs'] != ['tools/keep.sh']:
            bad += 1
            print('  WRONG a removed script: rc=%r runs=%r' % (rc, after.get('runs')))
        for key in ('why', 'how_measured', 'nocase'):
            if after.get(key) != base[key]:
                bad += 1
                print('  WRONG a removed script dropped %r: %r' % (key, after.get(key)))

        # A SCRIPT IS ADDED: it lands in unread_named, named rather than silent, and runs does not move.
        added = os.path.join(tools, 'added.sh')
        with open(added, 'w', encoding='utf-8') as fh:
            fh.write('#!/usr/bin/env bash\necho "--self-test"\n')
        rc = run(scratch, record, True, calls=stub_calls)
        after = json.load(open(record, encoding='utf-8'))
        if rc != 0 or after['unread_named'] != ['tools/added.sh']:
            bad += 1
            print('  WRONG an added script: rc=%r unread_named=%r' % (rc, after.get('unread_named')))
        if after['runs'] != ['tools/keep.sh']:
            bad += 1
            print('  WRONG an added script moved runs: %r' % (after.get('runs'),))

        # THE BUCKET IS NAMED AND ITS CAVEAT TRAVELS WITH IT, and it moves nothing out of runs.
        if after.get('declared_not_called') != ['tools/keep.sh']:
            bad += 1
            print('  WRONG the not-called bucket: %r' % (after.get('declared_not_called'),))
        note = after.get('declared_not_called_note') or ''
        if 'FLOOR' not in note or '1 of the 1' not in note:
            bad += 1
            print('  WRONG the bucket note: %r' % (note,))

        # NOTHING MOVES: --check says so and --write touches nothing.
        stamp = os.stat(record).st_mtime_ns
        rc = run(scratch, record, False, calls=stub_calls)
        if rc != 0 or os.stat(record).st_mtime_ns != stamp:
            bad += 1
            print('  WRONG an unchanged tree: rc=%r or the file was touched' % (rc,))

        # AND --check REDS WHEN IT WOULD CHANGE, so a job cannot pass by never writing.
        with open(os.path.join(tools, 'second.sh'), 'w', encoding='utf-8') as fh:
            fh.write('#!/usr/bin/env bash\necho "--self-test"\n')
        rc = run(scratch, record, False, calls=stub_calls)
        if rc != 1:
            bad += 1
            print('  WRONG --check on a changed tree returned %r, not 1' % (rc,))
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    if bad:
        print('FAIL: %d case(s) above' % bad, file=sys.stderr)
        return 1
    print('PASS: a removed script leaves its bucket and the prose survives, a newly discovered script lands '
          'in unread_named without moving runs, the not-called bucket is named with its floor caveat and moves '
          'nothing, an unchanged tree is not written, and --check reds when the record would change')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default=ROOT)
    ap.add_argument('--record', default=RECORD)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if args.check == args.write:
        ap.error('pass exactly one of --check or --write')
    return run(args.root, args.record, args.write)


if __name__ == '__main__':
    sys.exit(main())
