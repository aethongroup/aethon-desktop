#!/usr/bin/env python3
"""Contract 20: on a refusal that saw an ANR or an input-dispatch timeout, the trace is in the evidence and
says where the app went.

The capture was already there; what was not is a decision. anr_trace() printed a note either way, so a run that
saw a stall and pulled no trace read the same as a run that saw one and explained it - and the startup
comparison's two stalled launches came back "no frames" because the trace was never taken at all.

This decides three things, on files, so it can be fixtured:
  - does any file under the ANR directory name the package (an /data/anr dump or a dropbox entry);
  - does that file carry a main-thread block that can be printed;
  - and if not, the refusal is UNEXPLAINED, which is a fact to print rather than a silence.

Usage: anr-trace-verdict.py <anr-dir> <package> [out-main-thread.txt]
Exit: 0 explained (the main-thread block is printed or written), 1 unexplained (no trace names the app, or the
trace has no main-thread block), 3 the directory could not be read.
"""
import os
import sys

WANT = '"main"'
LINES = 25


def files_under(d):
    for root, _dirs, names in os.walk(d):
        for n in sorted(names):
            yield os.path.join(root, n)


def main(argv):
    if len(argv) < 3:
        print('usage: anr-trace-verdict.py <anr-dir> <package> [out-main-thread.txt]')
        return 2
    d, pkg = argv[1], argv[2]
    out = argv[3] if len(argv) > 3 else None
    if not os.path.isdir(d):
        print('the ANR directory is not there (%s), so no trace was captured' % d)
        return 3
    naming = []
    for path in files_under(d):
        if os.path.basename(path).lower().startswith('readme'):
            continue
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                text = fh.read()
        except OSError:
            continue
        if pkg in text:
            naming.append((path, text))
    if not naming:
        print('ANR trace attempted and no file under %s names %s, so this refusal says the app stalled and '
              'does not say where - UNEXPLAINED, not explained' % (d, pkg))
        return 1
    for path, text in naming:
        lines = text.splitlines()
        for i, line in enumerate(lines):
            # The trace writes the thread name and its state on one line: "main" prio=5 tid=1 Native.
            # Matching the bare name only found nothing on a real trace, which is how the first run of this
            # fixture failed - the shape is taken from the 5.162.29 dump, not from a guess.
            if line.startswith(WANT):
                block = lines[i:i + LINES]
                body = '\n'.join(block) + '\n'
                if out:
                    with open(out, 'w', encoding='utf-8') as fh:
                        fh.write(body)
                print('the trace names %s and its main thread reads:\n%s' % (os.path.basename(path), body))
                return 0
    print('a trace names %s (%s) but carries no main-thread block, so it does not say where the app went - '
          'UNEXPLAINED' % (pkg, os.path.basename(naming[0][0])))
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
