#!/usr/bin/env python3
"""The gate exit codes, for python gates. Import them, do not copy them.

    from verdict import PASS, FAIL, COULD_NOT_RUN      # or: sys.path.insert(0, 'tools/gate')

    return FAIL                 # a measured failure
    return COULD_NOT_RUN        # nothing was measured

A gate with more than one check decides its run from its rows:

    from verdict import Rows, ROW_PASS, NOT_APPLICABLE
    r = Rows()
    r.row(ROW_PASS, "back row: the app came back")
    r.row(NOT_APPLICABLE, "cover: below API 31 only")
    r.finish()                  # 1 if any row failed, else 0 if any row measured and passed, else 3

The four row states live in codes.json beside the three exit codes, so a gate that keeps its own
COULD-NOT-MEASURE and NOT-APPLICABLE inside a local function does not lose them when it migrates. The
last clause of finish() is the point: a run whose every row is not-applicable measured nothing, and a 0
for it would be a green tick over no measurement at all.

Read from the same codes.json tools/gate/verdict.sh reads, so a change to one number moves both. A
missing or unreadable file raises at import time, which stops the gate with a traceback naming the file:
a gate that cannot find the convention must not run with a made-up one.
"""
import json
import os
import sys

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
# The exit code, not the row state below: NOT_APPLICABLE is the row vocabulary, this is the verdict a
# whole gate gives when the artifact declares there is nothing here to measure. Two names because they
# are two things, and the row state's name was already taken when the fourth code arrived.
GATE_NOT_APPLICABLE = _code('not_applicable')

def _state(key):
    st = (_d.get('row_states') or {}).get(key)
    if not isinstance(st, str) or not st or st.startswith('_'):
        raise SystemExit(
            'FAIL: codes.json has no row state for %r (got %r), so this gate cannot describe a row. '
            'The vocabulary lives in codes.json beside the exit codes, and is read, never defaulted.'
            % (key, st))
    return st


ROW_PASS = _state('pass')
ROW_FAIL = _state('fail')
ROW_COULD_NOT_RUN = _state('could_not_run')
NOT_APPLICABLE = _state('not_applicable')

if len({PASS, FAIL, COULD_NOT_RUN, GATE_NOT_APPLICABLE}) != 4:
    raise SystemExit(
        'FAIL: codes.json gives two verdicts the same number (pass %r, fail %r, could-not-run %r, '
        'not-applicable %r), so a reader cannot tell them apart - 3 and 4 especially, because we could '
        'not look and there is nothing to look at are the two a person conflates when they share a number.'
        % (PASS, FAIL, COULD_NOT_RUN, GATE_NOT_APPLICABLE))

if len({ROW_PASS, ROW_FAIL, ROW_COULD_NOT_RUN, NOT_APPLICABLE}) != 4:
    raise SystemExit(
        'FAIL: codes.json gives two row states the same name (%r, %r, %r, %r), so a reader cannot tell '
        'them apart.' % (ROW_PASS, ROW_FAIL, ROW_COULD_NOT_RUN, NOT_APPLICABLE))


class Rows:
    """The rows of one gate run, and the exit code they add up to."""

    STATES = (ROW_PASS, ROW_FAIL, ROW_COULD_NOT_RUN, NOT_APPLICABLE)

    def __init__(self, out=None):
        self.rows = []
        self._out = out or sys.stdout

    def row(self, state, message):
        if state not in self.STATES:
            raise SystemExit(
                'FAIL: Rows.row was given %r, which is not one of the four row states in codes.json '
                '(%s). A row nobody can classify is not a row.'
                % (state, ', '.join(self.STATES)))
        self.rows.append((state, message))
        print('ROW %s: %s' % (state, message), file=self._out)

    def outcome(self):
        if any(s == ROW_FAIL for s, _ in self.rows):
            return FAIL
        if any(s == ROW_PASS for s, _ in self.rows):
            return PASS
        return COULD_NOT_RUN

    def finish(self):
        failed = sum(1 for s, _ in self.rows if s == ROW_FAIL)
        measured = sum(1 for s, _ in self.rows if s == ROW_PASS)
        na = sum(1 for s, _ in self.rows if s == NOT_APPLICABLE)
        cnr = sum(1 for s, _ in self.rows if s == ROW_COULD_NOT_RUN)
        print('--- rows: %d, passed %d, failed %d, not-applicable %d, could-not-run %d'
              % (len(self.rows), measured, failed, na, cnr), file=self._out)
        code = self.outcome()
        if code == FAIL:
            print('FAIL: %d row(s) measured and failed' % failed, file=self._out)
        elif code == PASS:
            print('PASS: %d row(s) measured and passed, %d not applicable, %d could not run'
                  % (measured, na, cnr), file=self._out)
        else:
            print('COULD-NOT-RUN: no row in this run measured anything (%d not applicable, %d could not '
                  'run), so a pass would be a claim about nothing' % (na, cnr), file=self._out)
        raise SystemExit(code)


if len({PASS, FAIL, COULD_NOT_RUN}) != 3:
    raise SystemExit(
        'FAIL: codes.json gives two verdicts the same code (pass %d, fail %d, could-not-run %d), so a '
        'reader cannot tell them apart.' % (PASS, FAIL, COULD_NOT_RUN))
