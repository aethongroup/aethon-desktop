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
  enforcement    refusing or report-only: whether the icon step can fail the job. A row that says refusing
                 while the step cannot fail is the shape this fleet has been removing all night - a gate that
                 prints FAIL and exits 0 - so the table has to say it and this file has to check it.
A file this cannot read - a missing workflow, an unreadable table - is exit 3 (COULD-NOT-RUN), naming the
instrument. A row that claims coverage it does not have is exit 1.

USAGE
  python3 tools/release/icon-gate-coverage.py [--table PATH] [--workflows DIR] [--self-test]

EXIT: 0 every covered row is real, 1 a covered row is not covered, 3 the table or a workflow could not be
read at all.
"""
import argparse
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'ci'))
from shell_regions import COMMAND, classify  # noqa: E402 - the shared answer to "which regions is this line"

COLUMNS = ('slug', 'publishes', 'gated', 'how', 'artifact', 'state', 'enforcement', 'measured')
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


def refuses(text):
    """Does the icon step in this workflow have a branch that fails the job?

    Reads the case block that follows the icon tool call and looks for an exit that is not exit 0. A step
    whose report is piped into tee, or whose case only echoes, cannot fail the job whatever it measured.

    THE TEXT IT READS IS SHELL, NOT RAW LINES. It used to search every line in a forty-line window for
    `exit <something>`, so a comment saying what a refusing gate would do, or a heredoc body quoting one, read
    as the gate refusing. Measured 2026-12-30: that is the same shape as the three lints in tools/ci, and it is
    now the same answer - the shared tokenizer says which parts of a line are shell, and only those are read.
    A line it cannot decide is skipped rather than turned into a finding, because a finding manufactured out of
    text nobody can classify is the defect this file is about.
    """
    lines = text.split('\n')
    start = None
    for i, line in enumerate(lines):
        if ICON_STEP in line:
            start = i
    if start is None:
        return None
    # ONLY THE STEP BODY IS CLASSIFIED. The file is YAML and this reader wants the shell inside it: a workflow's
    # prose carries apostrophes ("Don't publish"), and reading the whole file as shell carries one out of a
    # description and turns the step below it into quoted text. Measured 2026-12-30: doing that made lucid's row
    # - a real case block with a real `exit 1` - read as a report that cannot fail. The step starts at the call.
    classified = classify('\n'.join(lines[start:]))
    for line in classified:
        if line.number > 40:
            break
        if line.unknown:
            continue
        shell = ''.join(line.text[r.start:r.end] for r in line.regions if r.kind == COMMAND)
        m = re.search(r'exit\s+(\S+)', shell)
        if m and m.group(1) not in ('0', '0;'):
            return True
    return False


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
        if gated is None or pubs is None:
            # A ROW THAT CLAIMS COVERAGE OVER NOTHING MUST FAIL, NOT CRASH. Measured 2026-12-29 while planting a
            # gap: a covered row naming "unnamed" reached `ICON_STEP not in gated` with gated None and died with
            # a TypeError, so the job would have gone red on a traceback instead of on a sentence naming the row.
            out.append('FAIL  %-12s claims covered, but there is no workflow file to point at (gated "%s", '
                       'publishes "%s"), so this row is claiming a gate that cannot be read'
                       % (row['slug'], row['gated'], row['publishes']))
            wrong += 1
            continue
        if ICON_STEP not in gated:
            out.append('FAIL  %-12s %s is the gated workflow and carries no %s step, so the bytes this row '
                       'calls covered were never measured' % (row['slug'], row['gated'], ICON_STEP))
            wrong += 1
            continue
        claim = row.get('enforcement', '')
        real = refuses(gated)
        if claim not in ('refusing', 'report-only'):
            out.append('FAIL  %-12s enforcement "%s" is neither refusing nor report-only' % (row['slug'], claim))
            wrong += 1
            continue
        if claim == 'refusing' and real is False:
            out.append('FAIL  %-12s says the icon step refuses, and %s has no branch that fails the job - a '
                       'report that cannot fail is not a gate' % (row['slug'], row['gated']))
            wrong += 1
            continue
        if claim == 'report-only' and real is True:
            out.append('FAIL  %-12s says the icon step only reports, and %s does fail the job - the table is '
                       'stale in the safe direction and still wrong' % (row['slug'], row['gated']))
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
        wf('build-gated.yml', 'steps:\n  - run: python3 tools/release/%s --self-test\n    case "$RC" in\n      1) exit 1 ;;\n    esac\n' % ICON_STEP)
        wf('build-reporting.yml', 'steps:\n  - run: python3 tools/release/%s --self-test | tee -a x\n' % ICON_STEP)
        wf('build-ungated.yml', 'steps:\n  - run: echo nothing measured here\n')
        head = '\t'.join(COLUMNS) + '\n'

        def table(rows):
            p = os.path.join(d, 'table.tsv')
            with open(p, 'w') as fh:
                fh.write(head + ''.join('\t'.join(r) + '\n' for r in rows))
            return read_table(p)

        # A REPORT-ONLY STEP WITH A COMMENT THAT QUOTES A REFUSING ONE. The old reader searched raw lines in a
        # forty-line window, so the comment below made a tee step read as a gate that refuses.
        wf('build-commented.yml', 'steps:\n  - run: python3 tools/release/%s --self-test | tee -a x\n'
           '    # a refusing gate would carry: 1) exit 1 ;;\n'
           '    echo done\n' % ICON_STEP)
        with open(os.path.join(d, 'build-commented.yml')) as fh:
            verdict = refuses(fh.read())
        if verdict is not False:
            print('FAIL self-test: a comment quoting a refusing gate made a report-only step read as refusing '
                  '(got %r)' % verdict)
            bad += 1
        else:
            print('ok   a comment quoting a refusing gate does not make a report-only step refuse')

        ok_rows = [('a', 'build-gated.yml', 'build-gated.yml', 'same-run', 'x.apk', 'covered', 'refusing', 'fixture')]
        rows, err = table(ok_rows)
        code, out = check(rows, d) if rows is not None else (3, [err])
        if code != 0:
            print('FAIL self-test: a same-run covered row was refused -> %s' % out)
            bad += 1
        else:
            print('ok   a row published and gated in one workflow passes')

        # THE ENFORCEMENT COLUMN, BOTH WAYS. A row claiming a gate that cannot fail is the shape this fleet
        # has been removing; a row claiming report-only on a step that does fail is stale and still wrong.
        lying = [('c', 'build-gated.yml', 'build-reporting.yml', 'same-run', 'z.apk', 'covered', 'refusing', 'fixture')]
        rows, _ = table(lying)
        code, out = check(rows, d) if rows is not None else (3, [])
        if code != 1 or not any('report that cannot fail is not a gate' in l for l in out):
            print('FAIL self-test: a row claiming refusing over a step that only reports was not refused -> %s' % out)
            bad += 1
        else:
            print('ok   a row claiming a refusing gate over a report-only step is refused')
        stale = [('d', 'build-gated.yml', 'build-gated.yml', 'same-run', 'w.apk', 'covered', 'report-only', 'fixture')]
        rows, _ = table(stale)
        code, out = check(rows, d) if rows is not None else (3, [])
        if code != 1 or not any('stale in the safe direction' in l for l in out):
            print('FAIL self-test: a row saying report-only over a step that refuses was not refused -> %s' % out)
            bad += 1
        else:
            print('ok   a row saying report-only over a step that does refuse is refused')

        by_run = [('b', 'publish-from-build.yml', 'build-gated.yml', 'by-run-id', 'y.apk', 'covered', 'refusing', 'fixture')]
        rows, _ = table(by_run)
        code, _ = check(rows, d)
        if code != 0:
            print('FAIL self-test: a by-run-id row whose publisher names run_id was refused')
            bad += 1
        else:
            print('ok   a row published from the gated run by run id passes')

        no_run = [('e', 'build-gated.yml', 'build-gated.yml', 'by-run-id', 'y.apk', 'covered', 'refusing', 'fixture')]
        rows, _ = table(no_run)
        code, _ = check(rows, d)
        if code == 1:
            print('ok   a by-run-id row whose publisher never names a run id fails')
        else:
            print('FAIL self-test: a by-run-id row with no run_id input came back %d' % code)
            bad += 1

        ungated = [('f', 'build-ungated.yml', 'build-ungated.yml', 'same-run', 'z.apk', 'covered', 'refusing', 'fixture')]
        rows, _ = table(ungated)
        code, _ = check(rows, d)
        if code == 1:
            print('ok   a covered row whose gated workflow carries no icon step fails')
        else:
            print('FAIL self-test: a covered row over an ungated workflow came back %d' % code)
            bad += 1

        gap = [('g', 'build-ungated.yml', 'build-ungated.yml', 'same-run', 'z.apk', 'gap:never run', 'unknown', 'fixture')]
        rows, _ = table(gap)
        code, out = check(rows, d)
        if code == 0 and any('gap' in l for l in out):
            print('ok   a gap row is counted and does not fail the run')
        else:
            print('FAIL self-test: a gap row came back %d' % code)
            bad += 1

        missing = [('h', 'build-gated.yml', 'gone.yml', 'same-run', 'z.apk', 'covered', 'refusing', 'fixture')]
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
