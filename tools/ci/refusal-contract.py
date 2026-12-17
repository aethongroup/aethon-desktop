#!/usr/bin/env python3
"""Read a gate's declared refusals, and never infer them from source text.

The coverage gate used to count refusals and cases by matching helper spellings in a file's source. Four
spellings turned up in one evening (st_case, st_bad, ap_case, st_ok) and two more were waiting
(expectFail, expectPass), because a regex over source text only knows the spellings somebody remembered to
add. A file that invents a seventh helper is invisible until someone widens the pattern, and a file that
renames one quietly loses its cases. That is the coverage narrowing the whole exercise exists to end.

So a converted file declares its refusals by id (tools/ci/refusals.mjs: declare at the site, fired in the
case that fires it) and answers `--refusals` with both lists:

    {"declared": [{"id": "...", "sentence": "..."}], "fired": ["..."]}

This module runs that flag and reads the answer. Three endings, and two of them are not a pass:

  ok           both lists read, and every declared id is fired by a case
  unfired      an id is declared and no case fires it - the rule exists and nothing has watched it refuse
  unreadable   the file did not answer, answered non-JSON, or answered with a shape this cannot read

`unreadable` is deliberately not a fallback to counting spellings. A file that has converted must not be
measured by the old method when its new one breaks: that is how a gate ends up green on a file whose cases
have all been deleted. The gate reports it by name instead.

usage:
  refusal-contract.py <file>            print the JSON verdict for one file
  refusal-contract.py --self-test       prove each ending against files it writes itself
exit: 0 ok, 1 unfired, 3 unreadable
"""
import json
import os
import subprocess
import sys
import tempfile

RUNNER = {'.mjs': ['node'], '.js': ['node'], '.py': ['python3'], '.sh': ['bash']}


def runner_for(path):
    return RUNNER.get(os.path.splitext(path)[1])


def read(path, timeout=120):
    """{'declared': [ids], 'fired': [ids], 'state': 'ok'|'unfired'|'unreadable', 'why': str|None}."""
    cmd = runner_for(path)
    if not cmd:
        return {'declared': [], 'fired': [], 'state': 'unreadable',
                'why': 'no runner is known for %s, so its declarations could not be read' % os.path.splitext(path)[1]}
    try:
        p = subprocess.run(cmd + [path, '--refusals'], capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.SubprocessError) as e:
        return {'declared': [], 'fired': [], 'state': 'unreadable', 'why': 'could not run it: %s' % e}
    if p.returncode != 0:
        return {'declared': [], 'fired': [], 'state': 'unreadable',
                'why': '--refusals exited %d: %s' % (p.returncode, (p.stderr or p.stdout or '').strip()[:300])}
    raw = p.stdout.strip()
    # The flag may print its cases first (a converted file runs the same cases for --self-test and
    # --refusals), so the JSON object is the last line that parses as one rather than the whole stdout.
    # dump() pretty-prints, so the object spans lines and sits at the end of the output. Find the last '{'
    # that parses to the end of stdout rather than assuming a one-line object.
    # dump() pretty-prints and the file may print a closing summary after it, so the object is decoded from
    # its own opening brace with raw_decode, which tolerates whatever follows it.
    doc = None
    dec = json.JSONDecoder()
    for idx in range(len(raw) - 1, -1, -1):
        if raw[idx] != '{':
            continue
        try:
            obj, _end = dec.raw_decode(raw[idx:])
        except ValueError:
            continue
        if isinstance(obj, dict) and 'declared' in obj:
            doc = obj
            break
    if doc is None:
        return {'declared': [], 'fired': [], 'state': 'unreadable',
                'why': '--refusals printed no JSON object (first line: %s)' % (raw.splitlines()[0][:200] if raw else 'nothing')}
    if not isinstance(doc, dict) or not isinstance(doc.get('declared'), list) or not isinstance(doc.get('fired'), list):
        return {'declared': [], 'fired': [], 'state': 'unreadable',
                'why': '--refusals answered without both a declared list and a fired list'}
    declared = []
    for row in doc['declared']:
        if isinstance(row, dict) and row.get('id'):
            declared.append(str(row['id']))
        elif isinstance(row, str):
            declared.append(row)
        else:
            return {'declared': [], 'fired': [], 'state': 'unreadable',
                    'why': 'a declared entry is neither an id nor {id, sentence}'}
    fired = [str(x) for x in doc['fired']]
    unfired = sorted(set(declared) - set(fired))
    if unfired:
        return {'declared': declared, 'fired': fired, 'state': 'unfired', 'why': None, 'unfired': unfired}
    return {'declared': declared, 'fired': fired, 'state': 'ok', 'why': None, 'unfired': []}


def self_test():
    """Every ending, against files this test writes. A reader nobody has seen refuse is not a reader."""
    n = bad = 0
    d = tempfile.mkdtemp(prefix='refusal-contract-')

    def case(name, body, want_state, want_rc, want_text):
        nonlocal n, bad
        n += 1
        p = os.path.join(d, 'g%d.mjs' % n)
        with open(p, 'w', encoding='utf-8') as fh:
            fh.write(body)
        v = read(p)
        rc = {'ok': 0, 'unfired': 1, 'unreadable': 3}[v['state']]
        text = v['why'] or ' '.join(v.get('unfired') or [])
        if v['state'] != want_state or rc != want_rc or want_text not in text:
            bad += 1
            print('SELF-TEST FAIL %s: state %s (wanted %s), text %r' % (name, v['state'], want_state, text[:200]))
        else:
            print('PASS self-test: %s -> %s' % (name, v['state']))

    good = ('console.log("PASS self-test: one case");\n'
            'process.stdout.write(JSON.stringify({declared:[{id:"a",sentence:"FAIL: a"}],fired:["a"]})+"\\n");\n')
    unfired = ('process.stdout.write(JSON.stringify({declared:[{id:"a",sentence:"FAIL: a"},{id:"b",sentence:"FAIL: b"}],fired:["a"]})+"\\n");\n')
    junk = 'console.log("not json at all");\n'
    broken = 'process.exit(2);\n'
    shape = 'process.stdout.write(JSON.stringify({declared:[]})+"\\n");\n'
    # a case that prints its own line before the JSON, which is what a converted file does
    noisy = ('console.log("PASS self-test: one case");\nconsole.log("SELF-TEST FAIL: x");\n'
             'process.stdout.write(JSON.stringify({declared:[{id:"a",sentence:"FAIL: a"}],fired:["a"]})+"\\n");\n')

    case('every declared id is fired', good, 'ok', 0, '')
    case('a declared id no case fires is named', unfired, 'unfired', 1, 'b')
    case('output that is not JSON is unreadable, not a fallback', junk, 'unreadable', 3, 'no JSON object')
    case('a flag that exits non-zero is unreadable', broken, 'unreadable', 3, 'exited 2')
    case('an answer without both lists is unreadable', shape, 'unreadable', 3, 'both a declared list and a fired list')
    case('case output before the JSON is still read', noisy, 'ok', 0, '')
    if bad:
        print('SELF-TEST FAILED: %d of %d case(s) did not behave' % (bad, n))
        return 1
    print('SELF-TEST PASS: %d cases - a covered set reads ok, an unfired id is named, non-JSON, a non-zero exit '
          'and a missing list are unreadable rather than a silent fallback, and case output before the JSON '
          'does not confuse the reader' % n)
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if not argv:
        print('COULD-NOT-RUN: no file given, so nothing was read')
        return 3
    v = read(argv[0])
    print(json.dumps(v, indent=1))
    return {'ok': 0, 'unfired': 1, 'unreadable': 3}[v['state']]


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
