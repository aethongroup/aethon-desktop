#!/usr/bin/env python3
"""The gate exit codes, for python gates. Import them, do not copy them.

    from verdict import PASS, FAIL, COULD_NOT_RUN      # or: sys.path.insert(0, 'tools/gate')

    return FAIL                 # a measured failure
    return COULD_NOT_RUN        # nothing was measured

Read from the same codes.json tools/gate/verdict.sh reads, so a change to one number moves both. A
missing or unreadable file raises at import time, which stops the gate with a traceback naming the file:
a gate that cannot find the convention must not run with a made-up one.
"""
import json
import os

_CODES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'codes.json')

try:
    with open(_CODES, encoding='utf-8') as fh:
        _d = json.load(fh)
except Exception as exc:  # a missing convention is fatal, and it says which file
    raise SystemExit(
        'FAIL: the gate exit codes are not readable at %s (%s), so this gate does not know what to '
        'exit with. The convention lives in tools/gate/codes.json and is read, never defaulted.'
        % (_CODES, exc))


def _code(key):
    v = _d.get(key)
    if not isinstance(v, int) or isinstance(v, bool):
        raise SystemExit(
            'FAIL: codes.json has no whole number for %r (got %r), so this gate does not know what to '
            'exit with.' % (key, v))
    return v


PASS = _code('pass')
FAIL = _code('fail')
COULD_NOT_RUN = _code('could_not_run')

if len({PASS, FAIL, COULD_NOT_RUN}) != 3:
    raise SystemExit(
        'FAIL: codes.json gives two verdicts the same code (pass %d, fail %d, could-not-run %d), so a '
        'reader cannot tell them apart.' % (PASS, FAIL, COULD_NOT_RUN))
