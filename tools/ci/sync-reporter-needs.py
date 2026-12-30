#!/usr/bin/env python3
"""The reporters' needs lists are the job list, so derive them instead of maintaining a second copy.

Measured 2026-12-30: icon-scan-push was added to hygiene-checks.yml and both reporters kept their old lists, so
the push run went red with "report-red does not wait for 1 job(s): icon-scan-push". The fix is not to add one
name - that is the chore repeating - it is that the list is a second copy of the thing it describes, the same
defect as a hand-kept ledger beside the tree it charges. This derives it: a reporter needs every other job.

  tools/ci/sync-reporter-needs.py --check    # exit 1 and print the difference, changing nothing
  tools/ci/sync-reporter-needs.py --write    # rewrite the two lists in place

The reporters are named in REPORTERS. A reporter never needs itself or the other one: waiting on the job that
files the receipt would be a cycle, and a cancelled-run reporter that waits on the red reporter cannot file.
"""
import re
import sys

PATH = '.github/workflows/hygiene-checks.yml'
REPORTERS = ('report-red', 'report-cancelled')
JOB = re.compile(r'^  ([a-z0-9][a-z0-9-]*):\s*$')


def jobs_and_lists(lines):
    # ONLY WHAT IS UNDER jobs:. The first version of this read every 2-space key in the file and took the
    # `push:` and `schedule:` triggers under `on:` for jobs, so it wrote a needs list that named two events.
    # Measured on its own first run; a deriver that does not know what a job is derives the wrong list.
    try:
        start = next(i for i, l in enumerate(lines) if l.rstrip() == 'jobs:')
    except StopIteration:
        return [], {}
    jobs = [m.group(1) for m in (JOB.match(l) for l in lines[start + 1:]) if m]
    lists = {}
    for i, l in enumerate(lines[start + 1:], start=start + 1):
        m = re.match(r'^  ([a-z0-9-]+):\s*$', l)
        if not m or m.group(1) not in REPORTERS:
            continue
        for j in range(i + 1, min(i + 40, len(lines))):
            mm = re.match(r'^    needs:\s*(.*)$', lines[j])
            if mm:
                start = j
                inline = mm.group(1).strip()
                if inline.startswith('['):
                    items = [x.strip().strip('\'"') for x in inline.strip('[]').split(',') if x.strip()]
                    lists[m.group(1)] = (start, start, items, 'inline')
                else:
                    k = j + 1
                    items = []
                    while k < len(lines) and re.match(r'^      - \S', lines[k]):
                        items.append(lines[k].split('- ', 1)[1].strip().strip('\'"'))
                        k += 1
                    lists[m.group(1)] = (start, k - 1, items, 'block')
                break
    return jobs, lists


def main(argv):
    global PATH
    if '--self-test' in argv:
        return self_test()
    if '--path' in argv:
        PATH = argv[argv.index('--path') + 1]
    lines = open(PATH, encoding='utf-8').read().split('\n')
    jobs, lists = jobs_and_lists(lines)
    expected = [j for j in jobs if j not in REPORTERS]
    problems = []
    for name in REPORTERS:
        if name not in lists:
            problems.append('%s has no needs list, so nothing would be waited for' % name)
            continue
        _s, _e, items, _shape = lists[name]
        if items != expected:
            missing = [j for j in expected if j not in items]
            extra = [j for j in items if j not in expected]
            problems.append('%s needs %d job(s) and the file has %d: missing %s, extra %s'
                            % (name, len(items), len(expected), missing or 'none', extra or 'none'))
    if '--check' in argv or not argv:
        if problems:
            for p in problems:
                print(p)
            print('FAIL: a reporter list is not the job list - run tools/ci/sync-reporter-needs.py --write')
            return 1
        print('PASS: both reporter lists are exactly the %d job(s) that exist' % len(expected))
        return 0
    if '--write' in argv:
        if not problems:
            print('nothing to write: both reporter lists already match the %d job(s) that exist' % len(expected))
            return 0
        # THE LOOP VARIABLE IS name, NOT n. Measured 2026-12-30: this read lists[n] while the loop bound name, so
        # the writer died with NameError the moment there was something to write - the one moment it mattered.
        for name in sorted(REPORTERS, key=lambda k: -lists[k][0]):
            s, e, _items, _shape = lists[name]
            # THE INLINE FORM, WHICH IS WHAT THE READER ALREADY PARSES. tools/ci/check-reporter-needs.mjs
            # reads `needs: [...]` and answered "report-red has no needs: [...] line" to the block form this
            # wrote first - a deriver that writes a shape its own checker cannot read is a second copy of the
            # problem it was written to end. Measured 2026-12-30 on the push run.
            lines[s:e + 1] = ['    needs: [%s]' % ', '.join(expected)]
        open(PATH, 'w', encoding='utf-8').write('\n'.join(lines))
        print('wrote %d job(s) into both reporter lists' % len(expected))
        return 0
    print('usage: tools/ci/sync-reporter-needs.py [--check|--write]')
    return 2


def self_test():
    """A stale list is refused, a derived one passes, and the triggers under `on:` are not jobs."""
    import tempfile
    import os
    work = tempfile.mkdtemp()
    good = os.path.join(work, 'good.yml')
    open(good, 'w', encoding='utf-8').write(
        'on:\n'
        '  push:\n'
        '  schedule:\n'
        'jobs:\n'
        '  alpha:\n'
        '    runs-on: ubuntu-latest\n'
        '  beta:\n'
        '    runs-on: ubuntu-latest\n'
        '  report-red:\n'
        '    needs:\n'
        '      - alpha\n'
        '      - beta\n'
        '    runs-on: ubuntu-latest\n'
        '  report-cancelled:\n'
        '    needs:\n'
        '      - alpha\n'
        '      - beta\n'
        '    runs-on: ubuntu-latest\n')
    stale = os.path.join(work, 'stale.yml')
    open(stale, 'w', encoding='utf-8').write(
        open(good, encoding='utf-8').read().replace(
            '  report-red:\n    needs:\n      - alpha\n      - beta\n',
            '  report-red:\n    needs:\n      - alpha\n'))
    global PATH
    saved = PATH
    fails = 0
    PATH = good
    if main(['--check']) != 0:
        print('self-test FAILED: a derived list was refused')
        fails += 1
    PATH = stale
    if main(['--check']) != 1:
        print('self-test FAILED: a stale list was accepted')
        fails += 1
    PATH = saved
    if fails:
        return 1
    print('SELF-TEST PASS: a derived list passes, a stale list is refused, and the triggers under on: are not '
          'read as jobs')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
