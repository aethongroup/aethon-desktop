#!/usr/bin/env python3
"""May a row judge what it is about to look at? Two rules, one home, one vocabulary.

Both rules come from runs where the gate reported a verdict on something it had not measured, and both
read like a product defect in the run list:

  1. THE LINE (run 48911928535). The portrait row asked for a 390x844 override and judged a window that
     laid out 798x390 - landscape, and 798 is 844 minus the 46 px notch inset the same file documents, so
     the display had not finished turning. It reported FAIL, and the lane had to work out from the numbers
     that the shell was not implicated.

  2. THE SUBJECT (run 48926743958). The app process was killed mid-run - exit-info reason=12 DEPENDENCY
     DIED, a provider in com.google.android.gms.persistent, no crash, no ANR, empty crash buffer - and the
     gate went on to fail twelve landscape rows about a layout nobody had measured. A dead process has no
     layout, so every one of those FAILs was about the harness's own corpse.

So both rules live here, because they are one question asked at two places: is the thing this row is about
to measure actually there, and in the shape the row needs? Three endings, the same three the gate uses:

  0  judge it
  3  NOT MEASURED - the environment's doing, or nothing to say why; the run stops and claims nothing
  1  the app's own fault - a crash, a native crash, an ANR, an initialization failure, or the app exiting
     itself. That is a fact about the product, and filing it as NOT MEASURED would hide a real defect
     behind a yellow, which is the same failure as the false FAIL in the other direction.

Usage:
  row-verdict.py line  --size 390x844 --layout "layout=w=390 h=844" --rotation portrait
  row-verdict.py alive --row "landscape desktop layout" --run-start 2026-12-12T01:18:00Z < exit-info.txt
  row-verdict.py --self-test
"""
import argparse
import datetime as dt
import re
import sys

# Android's ApplicationExitInfo reasons. The split is the whole point of the `alive` rule: a reason that
# names the system's own hand is not a verdict about the app, and a reason that names the app's own death is.
APP_DIED = {
    1: 'EXIT_SELF',            # the app called exit itself
    4: 'CRASH',                # an uncaught exception in the app
    5: 'CRASH_NATIVE',         # a native crash in the app
    6: 'ANR',                  # the app stopped answering
    7: 'INITIALIZATION_FAILURE',
}
SYSTEM_TOOK_IT = {
    2: 'SIGNALED',             # a signal killed it; lmkd sends SIGKILL, so this is not attributable
    3: 'LOW_MEMORY',
    8: 'PERMISSION_CHANGE',
    9: 'EXCESSIVE_RESOURCE_USAGE',
    10: 'USER_REQUESTED',
    11: 'USER_STOPPED',
    12: 'DEPENDENCY_DIED',
    13: 'OTHER',
    14: 'FREEZER',
    15: 'PACKAGE_STATE_CHANGE',
    16: 'PACKAGE_UPDATED',
}


def field(line, name):
    """The value of name= in a layout line, or None.

    The line the app prints has no space after `layout=`: it reads `layout=w=798 sw=798 h=390 sh=390
    ua=desktop`. A bare w= also matches inside sw=390, so the match is on whole tokens - the first version
    of this used a whitespace boundary and reported a real 798x390 line as "no readable width and height",
    which was wrong in the one message that exists to say what was seen."""
    s = line or ''
    if s.startswith('layout='):
        s = s[len('layout='):]
    for tok in s.split():
        if tok.startswith(name + '='):
            v = tok[len(name) + 1:]
            return int(v) if v.isdigit() else None
    return None


def line_verdict(size, line, rotation):
    """(exit_code, message) for rule 1. The only place the rule lives, so the self-test drives the same path
    the run does."""
    if not line:
        return 3, (f"NOT MEASURED: no layout line arrived at {size}, so the rotation reads "
                   f"{rotation or 'unknown'} and nothing at this size was judged")
    w, h = field(line, 'w'), field(line, 'h')
    if w is None or h is None:
        return 3, (f"NOT MEASURED: the layout line at {size} carries no readable width and height ({line}), "
                   f"and the rotation reads {rotation or 'unknown'}, so nothing at this size was judged")
    if h <= w:
        # 798x390 at a 390x844 request is the case that produced a false FAIL.
        return 3, (f"NOT MEASURED: the only layout line at {size} is {w}x{h}, which is not portrait, and the "
                   f"rotation reads {rotation or 'unknown'}. A landscape reading is not a verdict about a "
                   f"portrait row, so nothing at this size was judged - if the display is still turning, run "
                   f"this row again rather than reading this as a pass or a failure")
    return 0, f"PASS: the page laid out {w}x{h} CSS px at {size}, which is portrait"


RECORD_SPLIT = re.compile(r'^\s*(?:ApplicationExitInfo|ExitInfo|Exit)\s*#', re.M)
REASON = re.compile(r'reason=(\d+)\s*\(?([A-Za-z_ ]*)\)?')
TIMESTAMP = re.compile(r'timestamp=(\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d+)?)')
DESCRIPTION = re.compile(r'^\s*description=(.*)$', re.M)


def parse_exit_info(text):
    """The newest ApplicationExitInfo record as a dict, or None.

    The phone prints records newest first, one block per death, so the first block with a reason in it is
    the death that just happened. Anything else would let an old death explain a live app."""
    if not text:
        return None
    blocks = RECORD_SPLIT.split(text)
    for b in blocks[1:]:
        m = REASON.search(b)
        if not m:
            continue
        ts = TIMESTAMP.search(b)
        desc = DESCRIPTION.search(b)
        return {
            'reason': int(m.group(1)),
            'name': (m.group(2) or '').strip() or None,
            'timestamp': ts.group(1).replace('T', ' ') if ts else None,
            'description': (desc.group(1).strip() if desc else ''),
        }
    # Some builds print one line per death with no block header; take the first reason in the text.
    m = REASON.search(text)
    if m:
        ts = TIMESTAMP.search(text)
        desc = DESCRIPTION.search(text)
        return {
            'reason': int(m.group(1)),
            'name': (m.group(2) or '').strip() or None,
            'timestamp': ts.group(1).replace('T', ' ') if ts else None,
            'description': (desc.group(1).strip() if desc else ''),
        }
    return None


def parse_time(s):
    if not s:
        return None
    s = s.strip().replace('T', ' ').replace('Z', '')
    for fmt in ('%Y-%m-%d %H:%M:%S.%f', '%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M'):
        try:
            return dt.datetime.strptime(s, fmt)
        except ValueError:
            continue
    return None


def alive_verdict(row, exit_info, run_start):
    """(exit_code, message) for rule 2. `exit_info` is the phone's own words about why the process is gone.

    Called only when the process is not running: a live process needs no explanation. A death the system
    caused - the dependency dying in run 48926743958 is the case that named this rule - is NOT MEASURED with
    the reason spelled out, never a FAIL, because nothing about the app was observed. A death the app caused
    is a FAIL, because that is exactly what the gate exists to catch."""
    where = f"while the row '{row}' was about to measure" if row else "before a row measured"
    rec = parse_exit_info(exit_info)
    if rec is None:
        return 3, (f"NOT MEASURED: com.aethon.orion is not running {where}, and the phone's exit-info holds "
                   f"no record of why, so nothing about the app was observed. The run stops here rather than "
                   f"failing rows about a layout that no process drew")
    # One name per reason, the one in the table above, so two spellings of the same death cannot drift
    # apart in a report: the phone writes "LOW MEMORY" and the code says LOW_MEMORY, and the phone's own
    # words go in brackets only when they say something the table does not.
    reason = rec['reason']
    canonical = APP_DIED.get(reason) or SYSTEM_TOOK_IT.get(reason)
    said = (rec['name'] or '').replace(' ', '_').upper()
    if canonical and said and said != canonical:
        name = f"{canonical}, the phone says {rec['name']!r}"
    else:
        name = canonical or (rec['name'] or 'UNKNOWN')
    started, died = parse_time(run_start), parse_time(rec['timestamp'])
    stale = ''
    if started and died and died < started:
        stale = (f" That record is from {rec['timestamp']}, before this run started at {run_start}, so it "
                 f"does not explain this death either")
    why = f" ({rec['description']})" if rec['description'] else ''
    if reason in APP_DIED:
        return 1, (f"FAIL: com.aethon.orion died of its own fault {where}: exit-info reason={reason} "
                   f"({APP_DIED[reason]}){why}. That is a fact about the app, not about the harness, "
                   f"so this run is red on it - the rows below measured nothing and say so")
    if stale:
        return 3, (f"NOT MEASURED: com.aethon.orion is not running {where}. The phone's newest exit record "
                   f"names reason={reason} ({name}){why}, but{stale[4:]}. Nothing about the app was observed, "
                   f"so the run stops without a verdict")
    return 3, (f"NOT MEASURED: com.aethon.orion is not running {where} - the system killed it, exit-info "
               f"reason={reason} ({name}){why}. A process that is gone drew no layout, so the rows below "
               f"measured nothing: this run claims nothing about the app and stops instead of failing rows "
               f"about a screen nobody drew")


def self_test():
    """Every case drives the function the run calls."""
    bad = 0

    line_cases = [
        # (label, size, line, rotation, want_code)
        ("a landscape reading offered to a portrait row", '390x844',
         'layout=w=798 sw=798 h=390 sh=390 ua=desktop', 'landscape', 3),
        ("a portrait reading", '390x844', 'layout=w=390 sw=390 h=844 sh=844 ua=mobile', 'portrait', 0),
        ("no line at all", '390x844', '', 'landscape', 3),
        ("a line with no height", '390x844', 'layout= w=390', 'portrait', 3),
        ("a square line is not portrait either", '360x800', 'layout= w=400 h=400', 'portrait', 3),
    ]
    for label, size, line, rot, want in line_cases:
        code, msg = line_verdict(size, line, rot)
        if code != want:
            print(f"FAIL: line/{label} returned {code}, expected {want} ({msg})")
            bad = 1
        elif code == 3 and ('NOT MEASURED' not in msg or (rot and rot not in msg)):
            print(f"FAIL: line/{label} exited 3 without saying NOT MEASURED and the rotation it read ({msg})")
            bad = 1
        elif code == 1:
            print(f"FAIL: line/{label} returned 1 - a landscape reading must never be a verdict about the app")
            bad = 1
        else:
            print(f"PASS line/{label} -> {code}")

    # The shape `dumpsys activity exit-info com.aethon.orion` actually prints, newest record first.
    dep_died = """Exit info for com.aethon.orion (user 0):
  ApplicationExitInfo #0:
    timestamp=2026-12-12 01:19:02.123
    pid=4211
    reason=12 (DEPENDENCY DIED)
    subreason=0 (UNKNOWN)
    status=0
    importance=100
    description=Killed because a provider it depends on in com.google.android.gms.persistent died
  ApplicationExitInfo #1:
    timestamp=2026-12-11 22:04:11.001
    pid=3902
    reason=10 (USER REQUESTED)
    description=force-stop
"""
    crashed = (dep_died.replace('reason=12 (DEPENDENCY DIED)', 'reason=4 (CRASH)')
                      .replace('Killed because a provider it depends on in com.google.android.gms.persistent died',
                               'java.lang.IllegalStateException in com.aethon.orion.MainActivity'))
    no_space = dep_died.replace('reason=12 (DEPENDENCY DIED)', 'reason=12(DEPENDENCY DIED)')
    empty = "Exit info for com.aethon.orion (user 0):\n  (none)\n"

    alive_cases = [
        # (label, exit_info, run_start, want_code, must_contain)
        ("the dependency died (run 48926743958)", dep_died, '2026-12-12T01:18:00Z', 3, 'DEPENDENCY_DIED'),
        ("the same reason with no space before the bracket", no_space, '2026-12-12T01:18:00Z', 3, 'DEPENDENCY_DIED'),
        ("the app crashed", crashed, '2026-12-12T01:18:00Z', 1, 'CRASH'),
        ("no record of why it is gone", empty, '2026-12-12T01:18:00Z', 3, 'no record'),
        ("a record older than this run", dep_died, '2026-12-12T02:00:00Z', 3, 'before this run started'),
        ("a low-memory kill", dep_died.replace('reason=12 (DEPENDENCY DIED)', 'reason=3 (LOW MEMORY)')
                                       .replace('Killed because a provider it depends on in com.google.android.gms.persistent died',
                                                'lmkd killed the process'),
         '2026-12-12T01:18:00Z', 3, 'LOW_MEMORY'),
        ("the harness force-stopped it", dep_died.replace('reason=12 (DEPENDENCY DIED)', 'reason=10 (USER REQUESTED)')
                                                 .replace('Killed because a provider it depends on in com.google.android.gms.persistent died',
                                                          'am force-stop'),
         '2026-12-12T01:18:00Z', 3, 'USER_REQUESTED'),
    ]
    for label, text, start, want, must in alive_cases:
        code, msg = alive_verdict('landscape desktop layout', text, start)
        if code != want:
            print(f"FAIL: alive/{label} returned {code}, expected {want} ({msg})")
            bad = 1
        elif must not in msg:
            print(f"FAIL: alive/{label} did not name {must!r} in what it said ({msg})")
            bad = 1
        elif code == 1 and not msg.startswith('FAIL:'):
            print(f"FAIL: alive/{label} returned 1 without saying FAIL ({msg})")
            bad = 1
        elif code == 3 and not msg.startswith('NOT MEASURED:'):
            print(f"FAIL: alive/{label} returned 3 without saying NOT MEASURED ({msg})")
            bad = 1
        else:
            print(f"PASS alive/{label} -> {code}")

    if bad:
        return 1
    print("row-verdict self-test: a landscape, missing, unreadable or square line is NOT MEASURED with the "
          "rotation named; a dead subject the system killed is NOT MEASURED with its exit reason, and one that "
          "crashed is a FAIL. No case returns a verdict on something that was not measured")
    return 0


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('rule', nargs='?', choices=('line', 'alive'))
    ap.add_argument('--size')
    ap.add_argument('--layout', default='')
    ap.add_argument('--rotation', default='')
    ap.add_argument('--row', default='')
    ap.add_argument('--run-start', default='')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if a.rule == 'line':
        if not a.size:
            print("COULD-NOT-RUN: --size is required, so no row was judged")
            return 3
        code, msg = line_verdict(a.size, a.layout, a.rotation)
        print(msg)
        return code
    if a.rule == 'alive':
        code, msg = alive_verdict(a.row, sys.stdin.read(), a.run_start)
        print(msg)
        return code
    print("COULD-NOT-RUN: name a rule, `line` or `alive`")
    return 3


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
