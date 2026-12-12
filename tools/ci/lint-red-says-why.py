#!/usr/bin/env python3
"""Fail when a gate in the hygiene workflow can go red without saying why.

11 December: main went red on four jobs and one of them, lint-defaulted-inputs, printed its findings and
its remedy and then exited 1 with no line that started FAIL. The person reading the run scans for the
word; a job whose only red text is "Process completed with exit code 1" is the same defect as a check
that cannot print why it failed, one level down from the thing it was checking.

The rule, narrow on purpose: a literal red exit - `return 1`, `sys.exit(1)`, `raise SystemExit(1)`, or
`process.exit(1)` in a gate the workflow runs - must be preceded by a line that prints FAIL, in the same
function for Python and within fifteen lines above for JavaScript. A gate that funnels its red through a
helper (`return fail('...')`) is not a finding: the helper is where the FAIL line lives, and changing
correct code to please a check is the mistake this repo has made twice.

Blind spots, written down so that silence from this lint means something:

- The Python rule reads the syntax tree, so it knows which function a red exit is in. The JavaScript rule
  is a line window and does not: a FAIL printed in a different function above the exit would satisfy it.
- On 2026-12-12 this lint named four files as reds without a reason. Two were real and were fixed in the
  files (apk-install-evidence.py, sync-installer-check.mjs). Two were the lint reading its own subject
  wrong: gate-run.mjs:30 is a self-test fixture - a process.exit(1) inside a string it plants on purpose -
  and lint-workflow-parse.mjs:90 prints FAIL on the same line as the exit, which is a person's whole red in
  one line. Both are now handled below: a match inside a quoted string is not code, and a FAIL earlier on
  the same line counts. A check that names correct code teaches people to ignore its reds.
- A red exit through a helper, a variable, or an exit code other than 1 is not looked at. Exit 3 is the
  fleet's could-not-run and prints COULD-NOT-RUN or NOT MEASURED; this lint does not police those words.
- The set it checks is the set the workflow names. A gate that runs from somewhere else is not covered.

Usage:
  python3 tools/ci/lint-red-says-why.py             # check the hygiene workflow's gates
  python3 tools/ci/lint-red-says-why.py --self-test # prove the check still catches a planted case
"""
import ast
import glob
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
# The hygiene family, not one file: on 2026-12-11 the push path became workflow-hygiene-push.yml, and a
# lint that names one file silently stops covering a file it never named. Globbed, and the glob is
# reported on every run so a new sibling is visible the moment it appears.
WORKFLOWS = sorted(glob.glob(os.path.join(ROOT, '.github/workflows/workflow-hygiene*.yml')))
JS_WINDOW = 15

PY_REF = re.compile(r'\bpython3\s+(tools/ci/[A-Za-z0-9_.-]+\.py)')
JS_REF = re.compile(r'\bnode\s+((?:tools|tests)/[A-Za-z0-9_./-]+\.(?:mjs|js))')


def gates():
    """The gate scripts the hygiene family runs, in file order, and the files that were read."""
    if not WORKFLOWS:
        return None, []
    seen = []
    read = []
    for wf in WORKFLOWS:
        try:
            text = open(wf, encoding='utf-8').read()
        except OSError:
            continue
        read.append(os.path.relpath(wf, ROOT))
        for m in PY_REF.finditer(text):
            seen.append(m.group(1))
        for m in JS_REF.finditer(text):
            seen.append(m.group(1))
    out = []
    for rel in seen:
        if rel not in out:
            out.append(rel)
    return out, read


def _const_text(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    if isinstance(node, ast.JoinedStr):
        return ''.join(v.value for v in node.values
                       if isinstance(v, ast.Constant) and isinstance(v.value, str))
    if isinstance(node, ast.BinOp):
        return _const_text(node.left) + _const_text(node.right)
    return ''


def _is_fail_print(node):
    if not isinstance(node, ast.Call):
        return False
    f = node.func
    name = getattr(f, 'id', None) or getattr(f, 'attr', None)
    if name not in ('print', 'write', 'warn', 'error', 'notice'):
        return False
    return any('FAIL' in _const_text(a) for a in node.args)


def _is_literal_one(node):
    return isinstance(node, ast.Constant) and node.value == 1 and not isinstance(node.value, bool)


def _red_exit(node):
    """True when this statement is a literal exit 1."""
    if isinstance(node, ast.Return) and node.value is not None and _is_literal_one(node.value):
        return True
    if isinstance(node, ast.Raise) and node.exc is not None:
        exc = node.exc
        if isinstance(exc, ast.Call) and getattr(exc.func, 'id', None) == 'SystemExit' \
                and len(exc.args) == 1 and _is_literal_one(exc.args[0]):
            return True
    if isinstance(node, ast.Expr) and isinstance(node.value, ast.Call):
        call = node.value
        f = call.func
        if getattr(f, 'attr', None) == 'exit' and getattr(f.value, 'id', None) == 'sys' \
                and len(call.args) == 1 and _is_literal_one(call.args[0]):
            return True
    return False


def python_findings(path, rel=None):
    rel = rel or path
    try:
        tree = ast.parse(open(path, encoding='utf-8').read())
    except (OSError, SyntaxError) as e:
        return [(rel, 0, 'could not be parsed: %s' % e)]
    funcs = [(None, 0)]
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            funcs.append((node, node.lineno))
    fails = sorted(n.lineno for n in ast.walk(tree) if _is_fail_print(n))
    out = []
    for node in ast.walk(tree):
        if not _red_exit(node):
            continue
        line = node.lineno
        owner, start = None, 0
        for f, lo in funcs:
            if f is None:
                continue
            if lo <= line <= getattr(f, 'end_lineno', line) and lo >= start:
                owner, start = f, lo
        if not any(start < fl < line for fl in fails):
            where = ('%s()' % owner.name) if owner is not None else 'the module body'
            out.append((rel, line, 'exits 1 in %s with no FAIL line above it, so the red job says only '
                                   '"exit code 1"' % where))
    return out


def _in_string(line, pos):
    """True when pos falls inside a quoted literal on this line, so the match is text and not code.

    gate-run.mjs plants `process.exit(1)` inside a string on purpose - it is the fixture that proves a
    gate with findings stays findings - and a lint that counts it is reading a test case as a gate.
    """
    quote = None
    i = 0
    while i < pos:
        c = line[i]
        if quote:
            if c == '\\':
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in ('"', "'", '`'):
            quote = c
        i += 1
    return quote is not None


def js_findings(path, rel=None):
    rel = rel or path
    try:
        lines = open(path, encoding='utf-8', errors='replace').read().splitlines()
    except OSError:
        return []
    out = []
    for i, line in enumerate(lines, 1):
        marks = [m for m in ('process.exit(1)', 'exitCode = 1') if m in line]
        if not marks:
            continue
        if line.lstrip().startswith('//'):
            continue
        pos = min(line.find(m) for m in marks)
        if _in_string(line, pos):
            continue
        # A FAIL earlier on the same line is the same red in one line: `if (!x) { console.log('FAIL: ...');
        # process.exit(1); }`. The statement that decides is the statement that prints.
        if 'FAIL' in line[:pos]:
            continue
        window = '\n'.join(lines[max(0, i - 1 - JS_WINDOW):i - 1])
        if 'FAIL' not in window:
            out.append((rel, i, 'exits 1 with no FAIL line in the %d lines above it' % JS_WINDOW))
    return out


def scan(rels):
    out = []
    for rel in rels:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            out.append((rel, 0, 'is named by the workflow and does not exist'))
            continue
        if rel.endswith('.py'):
            out.extend(python_findings(path, rel))
        else:
            out.extend(js_findings(path, rel))
    return out


def self_test():
    tmp = tempfile.mkdtemp()
    cases = {
        'silent.py': ('def main():\n    print("check: 2 finding(s)")\n    return 1\n', True),
        'says_why.py': ('def main():\n    print("FAIL: 2 finding(s) in 1 file")\n    return 1\n', False),
        'through_helper.py': ('def main():\n    return fail("2 findings")\n', False),
        'other_function.py': ('def show():\n    print("FAIL: elsewhere")\n\ndef main():\n    return 1\n', True),
        'silent.mjs': ('console.log("n: 1");\nprocess.exit(1);\n', True),
        'says_why.mjs': ('console.log("FAIL: n is 1");\nprocess.exit(1);\n', False),
        'same_line.mjs': ('if (!x) { console.log("FAIL: no x"); process.exit(1); }\n', False),
        'fixture.mjs': ('const cases = [[\'finds.mjs\', \'console.log(1); process.exit(1);\\n\', 1]];\n', False),
    }
    ok = True
    for name, (body, want) in cases.items():
        p = os.path.join(tmp, name)
        open(p, 'w').write(body)
        got = bool(python_findings(p, name) if name.endswith('.py') else js_findings(p, name))
        if got != want:
            print('SELF-TEST FAIL: %s was %s and should have been %s'
                  % (name, 'flagged' if got else 'left alone', 'flagged' if want else 'left alone'))
            ok = False
    # Each correction gets its own line, so a regression names the shape that came back rather than
    # failing the suite as a whole: a FAIL earlier on the exit line, and a process.exit(1) planted inside
    # a fixture string, are the two ways this check named correct code on 2026-12-12.
    for name, why in (('same_line.mjs', 'a FAIL earlier on the exit line'),
                      ('fixture.mjs', 'a process.exit(1) inside a planted fixture string')):
        clean = not js_findings(os.path.join(tmp, name), name)
        print(('PASS ' if clean else 'SELF-TEST FAIL ') + 'self-test: %s is not named' % why)
        if not clean:
            ok = False
    if ok:
        print('SELF-TEST PASS: a silent red exit is flagged in Python and JavaScript, a FAIL line above '
              'it is left alone, a red through a helper is left alone, a FAIL in another function does '
              'not excuse one, and neither a FAIL on the same line nor a process.exit(1) inside a planted '
              'fixture string is named')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    rels, read = gates()
    if rels is None:
        print('REFUSED: no workflow-hygiene*.yml could be read, so the set of gates is unknown')
        return 3
    print('linted %d hygiene workflow file(s): %s' % (len(read), ', '.join(read) or 'none'))
    if not rels:
        print('REFUSED: the workflow names no gate script, so this check would report on nothing')
        return 3
    bad = scan(rels)
    if bad:
        for rel, line, why in bad:
            print('  %s:%d  %s' % (rel, line, why))
        print('\nFAIL: %d red exit(s) in %d gate(s) would go red without saying why in a line a person '
              'can act on.' % (len(bad), len(rels)))
        print('      Print the objection on a line starting with FAIL before the exit, and keep the exit '
              'in the same function as the print.')
        return 1
    print('red-says-why: %d gate(s) read, every literal red exit is preceded by a FAIL line' % len(rels))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
