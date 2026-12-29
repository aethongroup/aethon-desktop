#!/usr/bin/env python3
"""icon-gate-coverage.py - is the APK a person downloads the one the icon gate opened?

Why this exists. The launcher-icon gate lives in a build workflow, and for four products the release is
published by a DIFFERENT workflow that downloads the build's artifact: nur, lucid, eon and sentrix do not
publish from the job that gates them. An audit that asked only "does this product have a gate?" would pass
a product whose published bytes no gate ever opened - the same shape as the 2026-12-14 route defect, where
every gate asked a route somebody believed the app used. So the two questions are written down separately
in tools/release/icon-gate-coverage.tsv, and this file reads the answer instead of inferring it from a
workflow's name.

What it asserts, per row:
  covered        the publishing workflow exists, the gated workflow exists, and the gated workflow really
                 carries the icon step. A row that says covered while its gated workflow has no icon step
                 is a lie the table would otherwise keep telling.
  gap:<why>      counted and printed, never a pass and never a failure: an unwired product is a fact
                 about coverage.
A file this cannot read - a missing workflow, an unreadable table - is exit 3 (COULD-NOT-RUN), naming the
instrument. A row that claims coverage it does not have is exit 1.

USAGE
  python3 tools/release/icon-gate-coverage.py [--table PATH] [--workflows DIR] [--self-test]

EXIT: 0 every covered row is real, 1 a covered row is not covered, 3 the table or a workflow could not be
read at all.
"""
import argparse
import os
import sys
import tempfile

COLUMNS = ('slug', 'publishes', 'gated', 'how', 'artifact', 'state', 'measured')
ICON_STEP = 'apk-launcher-icon'


def read_table(path):
    """[(dict, line number)] from the TSV, or (None, why). Comment and blank lines are skipped."""
    try:
        with open(path) as fh:
            raw = fh.read().splitlines()
    except OSError as e:
        return None, 'the table %s could not be read: %s' % (path, e)
    rows, header = [], False
    for n, line in enumerate(raw, 1):
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        cells = line.split('\t')
        if not header:
            if tuple(c.strip() for c in cells) != COLUMNS:
                return None, ('line %d of %s is not the header %s' % (n, path, ' / '.join(COLUMNS)))
            header = True
            continue
        if len(cells) != len(COLUMNS):
            return None, ('line %d of %s has %d columns and the table declares %d'
                          % (n, path, len(cells), len(COLUMNS)))
        rows.append((dict(zip(COLUMNS, (c.strip() for c in cells))), n))
    if not header:
        return None, 'the table %s has no header row' % path
    return rows, ''


def workflow_text(directory, name):
    if name in ('', 'unnamed'):
        return None, ''
    path = os.path.join(directory, name)
    try:
        with open(path) as fh:
            return fh.read(), ''
    except OSError as e:
        return None, 'the workflow %s could not be read: %s' % (path, e)


def check(rows, directory):
    """(code, lines) - code 1 when a covered row is not covered, 0 otherwise, 3 when a workflow is unreadable."""
    out, wrong, unreadable, covered, gaps = [], 0, 0, 0, 0
    for row, n in rows:
        state = row['state']
        if state.startswith('gap:'):
            gaps += 1
            out.append('gap   %-12s %s' % (row['slug'], state[4:]))
            continue
        if state != 'covered':
            out.append('FAIL  line %d: state "%s" is neither covered nor gap:<why>' % (n, state))
            wrong += 1
            continue
        covered += 1
        pubs, err_p = workflow_text(directory, row['publishes'])
        gated, err_g = workflow_text(directory, row['gated'])
        if err_p or err_g:
            out.append('COULD-NOT-RUN  %-12s %s' % (row['slug'], err_p or err_g))
            unreadable += 1
            continue
        if ICON_STEP not in gated:
            out.append('FAIL  %-12s %s is the gated workflow and carries no %s step, so the bytes this row '
                       'calls covered were never measured' % (row['slug'], row['gated'], ICON_STEP))
            wrong += 1
            continue
        if row['how'] == 'by-run-id':
            # The two-workflow shape: the publisher must name the run whose artifact it ships, or the gate
            # and the release are two facts about different bytes.
            if 'run_id' not in pubs:
                out.append('FAIL  %-12s %s publishes %s by run id and never names a run_id input, so nothing '
                           'ties the release to the gated run' % (row['slug'], row['publishes'], row['gated']))
                wrong += 1
                continue
            out.append('ok    %-12s published by %s, gated in %s, shipped by run id -> %s'
                       % (row['slug'], row['publishes'], row['gated'], row['artifact']))
            continue
        if row['how'] not in ('same-run', 'served-by-other'):
            out.append('FAIL  %-12s how "%s" is not one of same-run, by-run-id, served-by-other'
                       % (row['slug'], row['how']))
            wrong += 1
            continue
        out.append('ok    %-12s published and gated in %s (%s)' % (row['slug'], row['gated'], row['how']))
    out.append('%d covered row(s), %d gap(s), %d wrong, %d unreadable' % (covered, gaps, wrong, unreadable))
    if wrong:
        return 1, out
    if unreadable:
        return 3, out
    return 0, out


def self_test():
    bad = 0
    with tempfile.TemporaryDirectory(prefix='coverage-') as d:
        def wf(name, body):
            with open(os.path.join(d, name), 'w') as fh:
                fh.write(body)
        wf('publish-from-build.yml', 'on:\n  workflow_dispatch:\n    inputs:\n      run_id:\n')
        wf('build-gated.yml', 'steps:\n  - run: python3 tools/release/%s --self-test\n' % ICON_STEP)
        wf('build-ungated.yml', 'steps:\n  - run: echo nothing measured here\n')
        head = '\t'.join(COLUMNS) + '\n'

        def table(rows):
            p = os.path.join(d, 'table.tsv')
            with open(p, 'w') as fh:
                fh.write(head + ''.join('\t'.join(r) + '\n' for r in rows))
            return read_table(p)

        ok_rows = [('a', 'build-gated.yml', 'build-gated.yml', 'same-run', 'x.apk', 'covered', 'fixture')]
        rows, err = table(ok_rows)
        code, out = check(rows, d) if rows is not None else (3, [err])
        if code != 0:
            print('FAIL self-test: a same-run covered row was refused -> %s' % out)
            bad += 1
        else:
            print('ok   a row published and gated in one workflow passes')

        by_run = [('b', 'publish-from-build.yml', 'build-gated.yml', 'by-run-id', 'y.apk', 'covered', 'fixture')]
        rows, _ = table(by_run)
        code, _ = check(rows, d)
        if code != 0:
            print('FAIL self-test: a by-run-id row whose publisher names run_id was refused')
            bad += 1
        else:
            print('ok   a row published from the gated run by run id passes')

        no_run = [('c', 'build-gated.yml', 'build-gated.yml', 'by-run-id', 'y.apk', 'covered', 'fixture')]
        rows, _ = table(no_run)
        code, _ = check(rows, d)
        if code == 1:
            print('ok   a by-run-id row whose publisher never names a run id fails')
        else:
            print('FAIL self-test: a by-run-id row with no run_id input came back %d' % code)
            bad += 1

        ungated = [('d', 'build-ungated.yml', 'build-ungated.yml', 'same-run', 'z.apk', 'covered', 'fixture')]
        rows, _ = table(ungated)
        code, _ = check(rows, d)
        if code == 1:
            print('ok   a covered row whose gated workflow carries no icon step fails')
        else:
            print('FAIL self-test: a covered row over an ungated workflow came back %d' % code)
            bad += 1

        gap = [('e', 'build-ungated.yml', 'build-ungated.yml', 'same-run', 'z.apk', 'gap:never run', 'fixture')]
        rows, _ = table(gap)
        code, out = check(rows, d)
        if code == 0 and any('gap' in l for l in out):
            print('ok   a gap row is counted and does not fail the run')
        else:
            print('FAIL self-test: a gap row came back %d' % code)
            bad += 1

        missing = [('f', 'build-gated.yml', 'gone.yml', 'same-run', 'z.apk', 'covered', 'fixture')]
        rows, _ = table(missing)
        code, _ = check(rows, d)
        if code == 3:
            print('ok   a workflow that cannot be read is COULD-NOT-RUN, not a pass')
        else:
            print('FAIL self-test: a missing workflow came back %d' % code)
            bad += 1

        rows, err = read_table(os.path.join(d, 'nope.tsv'))
        if rows is None and err:
            print('ok   a table that cannot be read is refused by name')
        else:
            print('FAIL self-test: a missing table was accepted')
            bad += 1

    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    print('self-test: all cases behaved - coverage, the by-run-id shape, an ungated claim, a gap, and an '
          'unreadable file each land where they should')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--table', default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                    'icon-gate-coverage.tsv'))
    ap.add_argument('--workflows', default=os.path.join('.github', 'workflows'))
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    rows, err = read_table(a.table)
    if rows is None:
        print('COULD-NOT-RUN: %s' % err)
        return 3
    code, lines = check(rows, a.workflows)
    for line in lines:
        print(line)
    return code


if __name__ == '__main__':
    sys.exit(main())
