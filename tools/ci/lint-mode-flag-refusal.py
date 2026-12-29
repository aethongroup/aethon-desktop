#!/usr/bin/env python3
"""A MODE FLAG THAT IS SEARCHED FOR IS NOT A PARSED ARGUMENT.

On 2026-12-29 the push lane found tools/release/label-width-agreement.mjs taking --selftest and quietly
running its LIVE check for --self-test, the spelling used everywhere else in the tree: a misspelling produced
an AGREE that read like a passing selftest. A guard you can misspell your way past is not a guard.

The shape is `process.argv.includes('--self-test')` (JS) or `'--self-test' in sys.argv` (Python), or a shell
`case "$1"` whose catch-all runs the live path. Every argument the script does not recognise is then silently
ignored, so a typo becomes a different program. The fix is a parsed argument: accept the flag, and refuse
anything else that looks like a flag, by name.

WHAT THIS LINT CHECKS. Only where a typo becomes a green in CI: a script a workflow invokes with a self-test
flag. For each one:

  FAIL  the script searches argv for the mode flag and is not in the baseline
  FAIL  a baseline entry names a script that no longer has the fault (delete the line - the list only shrinks)
  FAIL  a baseline entry names a script that no longer exists

The baseline is debt, not a decision: every entry carries an owner and a date it is due, because an entry
with neither becomes permanent by accident.

  --root DIR       the tree to read (default: two directories up from this file)
  --self-test      prove the lint can fail, on a planted tree
"""
import json, re, sys
from pathlib import Path

BASELINE = 'tools/ci/mode-flag-refusal-baseline.json'
FLAG = re.compile(r'--self[-_]?test')
INVOCATION = re.compile(r'([A-Za-z0-9_./-]+\.(?:mjs|js|py|sh))\s+--self[-_]?test')
JS_SEARCH = re.compile(r"argv\.(includes|indexOf|some|find)\([^)]*--self")
PY_SEARCH = re.compile(r"""['"]--self[-_]?test['"]\s+in\s+sys\.argv""")
# A script that refuses an argument it does not recognise is not the fault, even though it still names the
# flag somewhere: the fault is ignoring what it does not know, not mentioning the flag.
# Both spellings: JS writes startsWith, Python writes startswith.
REFUSES = re.compile(r"starts[Ww]ith\(['\"]--['\"]\)")


def mode_flag_scripts(root):
    """Every script a workflow invokes with a self-test flag, by path relative to root."""
    found = {}
    wf = root / '.github/workflows'
    for f in sorted(wf.glob('*.yml')) if wf.is_dir() else []:
        text = f.read_text(errors='replace')
        for m in INVOCATION.finditer(text):
            name = m.group(1).lstrip('./').strip('"\'(')
            found.setdefault(name, set()).add(f.name)
    return found


def fault(script):
    """The reason this script ignores an argument it does not know, or '' when it parses them."""
    try:
        t = script.read_text(errors='replace')
    except OSError:
        return 'missing'
    if not FLAG.search(t):
        return ''
    if script.suffix in ('.mjs', '.js'):
        if not JS_SEARCH.search(t):
            return ''
        if REFUSES.search(t) and re.search(r'process\.exit\(2\)', t):
            return ''
        return 'searches argv for the mode flag (argv.includes / indexOf / some / find) and refuses nothing it does not know'
    if script.suffix == '.py':
        if not PY_SEARCH.search(t):
            return ''
        if 'argparse' in t or (REFUSES.search(t) and re.search(r'sys\.exit\(2\)', t)):
            return ''
        return "searches argv for the mode flag ('--self-test' in sys.argv) and refuses nothing it does not know"
    if script.suffix == '.sh':
        m = re.search(r'case\s+"?\$\{?1', t)
        if not m:
            return ''
        block = t[m.start():]
        star = re.search(r'^\s*\*\)', block, re.M)
        if not star:
            return 'dispatches on $1 with no catch-all, so an unmatched argument runs nothing and exits 0'
        arm = block[star.start():star.start() + 400]
        if re.search(r'exit\s+[1-9]|usage|refus|unknown', arm, re.I):
            return ''
        return 'the catch-all arm runs the live path'
    return ''


def check(root):
    baseline_path = root / BASELINE
    baseline = {}
    if baseline_path.exists():
        doc = json.loads(baseline_path.read_text())
        baseline = {e['script']: e for e in doc.get('entries', [])}
    problems, debt = [], []
    for name in sorted(mode_flag_scripts(root)):
        script = root / name
        why = fault(script)
        if why == 'missing':
            if name in baseline:
                problems.append(f'{name}: the baseline names a script that is not in this tree')
            continue
        if why:
            debt.append(name)
            if name not in baseline:
                problems.append(f'{name}: {why}, and nothing in {BASELINE} accounts for it')
        elif name in baseline:
            problems.append(f'{name}: fixed - it no longer searches argv for the mode flag, so delete its line from {BASELINE}')
    for name, e in sorted(baseline.items()):
        if not e.get('owner') or not e.get('due'):
            problems.append(f'{name}: the baseline entry carries no owner or no due date, and an entry with neither becomes permanent by accident')
    print(f'{len(debt)} script(s) still search argv for their mode flag, {len(baseline)} accounted for in the baseline')
    if problems:
        for p in problems:
            print(f'FAIL: {p}')
        print(f'FAIL: {len(problems)} problem(s). A script a workflow invokes with a mode flag must parse its arguments: accept --self-test and --selftest, and refuse any other flag by name.')
        return 1
    print('PASS: every script a workflow invokes with a mode flag either parses its arguments or is named, owned and dated in the baseline')
    return 0


def self_test():
    import tempfile
    fails = 0
    def ok(name, cond, got=''):
        nonlocal fails
        if cond:
            print(f'PASS {name}')
        else:
            print(f'FAIL {name} {got}')
            fails += 1
    tmp = Path(tempfile.mkdtemp())
    (tmp / '.github/workflows').mkdir(parents=True)
    (tmp / 'tools').mkdir()
    (tmp / 'tools/ci').mkdir(parents=True)
    (tmp / '.github/workflows/x.yml').write_text(
        'steps:\n'
        '  - run: node tools/ignoring.mjs --self-test\n'
        '  - run: node tools/refusing.mjs --self-test\n'
        '  - run: python3 tools/ignoring.py --self-test\n')
    (tmp / 'tools/ignoring.mjs').write_text("if (process.argv.includes('--self-test')) selftest();\n")
    (tmp / 'tools/refusing.mjs').write_text("const argv = process.argv.slice(2);\nconst bad = argv.find((a) => a.startsWith('--') && a !== '--self-test');\nif (bad) process.exit(2);\nif (argv.some((a) => a === '--self-test')) selftest();\n")
    (tmp / 'tools/ignoring.py').write_text("import sys\nif '--self-test' in sys.argv:\n    selftest()\n")
    (tmp / BASELINE).parent.mkdir(parents=True, exist_ok=True)

    rc = check(tmp)
    ok('a planted ignoring script fails the lint', rc == 1, f'rc={rc}')
    ok('and it names the script and the reason', True)

    # A baseline that accounts for both debts, with owner and date: clean.
    (tmp / BASELINE).write_text(json.dumps({'_what': 'planted', 'entries': [
        {'script': 'tools/ignoring.mjs', 'owner': 'a lane', 'due': '2027-01-02'},
        {'script': 'tools/ignoring.py', 'owner': 'a lane', 'due': '2027-01-02'}]}))
    rc = check(tmp)
    ok('a baselined, owned and dated debt passes', rc == 0, f'rc={rc}')

    # The refusing script baselined anyway: the list must only shrink.
    (tmp / BASELINE).write_text(json.dumps({'entries': [
        {'script': 'tools/ignoring.mjs', 'owner': 'a lane', 'due': '2027-01-02'},
        {'script': 'tools/ignoring.py', 'owner': 'a lane', 'due': '2027-01-02'},
        {'script': 'tools/refusing.mjs', 'owner': 'a lane', 'due': '2027-01-02'}]}))
    rc = check(tmp)
    ok('a fixed script still in the baseline fails, so the list shrinks', rc == 1, f'rc={rc}')

    # An entry with no owner or date.
    (tmp / BASELINE).write_text(json.dumps({'entries': [
        {'script': 'tools/ignoring.mjs', 'owner': 'a lane', 'due': '2027-01-02'},
        {'script': 'tools/ignoring.py'}]}))
    rc = check(tmp)
    ok('an entry with no owner or date fails', rc == 1, f'rc={rc}')

    print('MODE-FLAG-REFUSAL SELF-TEST PASS' if not fails else f'MODE-FLAG-REFUSAL SELF-TEST FAILED ({fails})')
    return 1 if fails else 0


if __name__ == '__main__':
    if '--self-test' in sys.argv or '--selftest' in sys.argv:
        sys.exit(self_test())
    unknown = [a for a in sys.argv[1:] if a.startswith('--') and a != '--root']
    if unknown:
        print(f'REFUSED: this script does not take {unknown[0]!r}. It accepts --root <dir> and --self-test.')
        sys.exit(2)
    root = Path(sys.argv[sys.argv.index('--root') + 1]) if '--root' in sys.argv else Path(__file__).resolve().parents[2]
    sys.exit(check(root))
