#!/usr/bin/env python3
"""Contract 19: a crash is the app's crash, and the log says whose it is.

Why this exists. Run 48014507127 was failed for "FATAL EXCEPTION: UiAutomation" - the accessibility dumper's
own process dying from repeated dumps - while the app logged nothing at all. The check that produced it read
every FATAL EXCEPTION as the app's, so a measurement tool crashing was charged to the product.

The rule: a FATAL EXCEPTION names its process on the following line, and only a crash whose Process: line is
the app's package is the app's crash. An "ANR in <package>" line is the app's too, by its own name.

Three answers, kept apart:
  0  the app crashed or ANR'd (the caller fails the run and names the process)
  1  nothing in the log is the app's - including a FATAL EXCEPTION in some other process, which is printed
     as the instrument's, because "we did not see it" and "it was the dumper" are different facts
  3  the log could not be read, which is the instrument again and must not read as "the app was clean"
"""
import re
import sys

FATAL = 'FATAL EXCEPTION'
PROCESS = re.compile(r'Process:\s*([^,\s]+)')


def processes_after_fatal(lines):
    """Every process named on the line after a FATAL EXCEPTION, in the order the log carries them."""
    out = []
    for i, line in enumerate(lines):
        if FATAL not in line:
            continue
        for follow in lines[i + 1:i + 3]:
            m = PROCESS.search(follow)
            if m:
                out.append(m.group(1))
                break
    return out


def verdict(path, app):
    try:
        with open(path, encoding='utf-8', errors='replace') as fh:
            lines = fh.read().splitlines()
    except OSError as exc:
        print('COULD-NOT-RUN: the log %s could not be read (%s), so this is not "the app did not crash"' % (path, exc))
        return 3
    mine = []
    for proc in processes_after_fatal(lines):
        if proc == app or proc.startswith(app + '.'):
            mine.append(proc)
        else:
            print('note: the log carries a FATAL EXCEPTION in %s - that is not %s, so it is the instrument\'s '
                  'process and not the app\'s crash' % (proc, app))
    for line in lines:
        if 'ANR in %s' % app in line or 'ANR in %s.' % app in line:
            print('note: the log carries an ANR in the app: %s' % line.strip())
            return 0
    if mine:
        print('the app crashed: FATAL EXCEPTION in %s' % ', '.join(sorted(set(mine))))
        return 0
    print('no FATAL EXCEPTION and no ANR in %s across %d log line(s)' % (app, len(lines)))
    return 1


if __name__ == '__main__':
    if len(sys.argv) != 3:
        print('COULD-NOT-RUN: usage: crash-verdict.py <logcat.txt> <app package>')
        sys.exit(3)
    sys.exit(verdict(sys.argv[1], sys.argv[2]))
