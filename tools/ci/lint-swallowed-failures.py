#!/usr/bin/env python3
"""Fail when a gate swallows a failure without saying why.

Twice tonight the same shape cost a night. The OCR capability install ended in `|| true`, so a package
the mirror did not carry went by unnoticed and the row later reported a failure of the app. The Linux
window-manager install ended in `|| true`, so openbox was never installed and the maximize row failed as
if the app could not maximize. In both cases the cause was upstream of the thing being measured, and
the reader was pointed at the product.

The rule:

  * A `|| true` or `|| :` on a line that establishes a precondition - an install, a dependency, a tool
    whose absence changes what the row means - or produces a value that feeds a comparison, must carry
    `# no-fail: <reason>` on the same line or on the line directly above it. An empty reason is a
    finding: "I did not want this to stop me" is not a reason.

    Teardown is deliberately not judged. A force-stop or a settings put that fails after the verdict
    has been reached cannot change the verdict, and demanding a reason for each one trains people to
    write the reason without thinking. The lines this check does not judge are printed on every run,
    by class and with a count, so the exclusion is visible in the output and not only in this file.
  * A `2>/dev/null` whose output becomes an answer is the same defect, but it is a much larger class:
    565 lines in these scripts, nearly all `VAR=$(adb shell ... 2>/dev/null | ...)`, and the check that
    owns it is lint-tool-absence.py - "a count read out of a tool nobody asserted". Two checks flagging
    one line is how a lint gets switched off, so this one leaves that class to the check that names the
    missing tool, and here only the `|| true` and the `set +e` are judged.
  * `set +e` must be matched by a later `set -e` in the same file, or every failure after it is swallowed
    by the file rather than by a line.

The frozen list in tools/ci/swallowed-failures-baseline.json is debt recorded, not permission: it may
only shrink. Every entry is keyed by file, kind and the line's own text, so a line that moves keeps its
entry and a new swallow does not inherit one.

Usage:
  python3 tools/ci/lint-swallowed-failures.py              # check the repo
  python3 tools/ci/lint-swallowed-failures.py --self-test  # prove it still catches planted cases
  python3 tools/ci/lint-swallowed-failures.py --baseline   # rewrite the frozen list (shrink only)
"""
import glob
import json
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BASE = os.path.join(HERE, 'swallowed-failures-baseline.json')
MARKER = 'no-fail:'

SET_E = re.compile(r'^\s*set\s+(-[a-zA-Z]*e[a-zA-Z]*|-o\s+errexit)\b')
SET_PLUS_E = re.compile(r'^\s*set\s+\+e\b')
OR_TRUE = re.compile(r'\|\|\s*(true|:)\s*(;|$|\))')
# `cmd || return 0` throws a command's failure away and reports success to the caller. `[ -n "$x" ] ||
# return 0` is a guard on a test, not on a command, and is not this shape: the test asked a question
# whose answer was "nothing to do". The two are told apart by what sits to the left of the ||.
OR_RETURN0 = re.compile(r'\|\|\s*return\s+0\b')
TEST_ON_LEFT = re.compile(r'^\s*(\[|\[\[|test\b|:|!\s|\{?\s*\[)')
DEVNULL = re.compile(r'2>\s*/dev/null')
GUARDED = re.compile(r'^\s*(if|elif|while|until)\b')


def targets(root=ROOT):
    paths = []
    for pat in ('tools/**/*.sh', '*-android-src/gate/*.sh', '*-android-gate/*.sh',
                '.github/actions/**/*.sh', 'tools/device/*.sh', 'tools/release/**/*.sh',
                'gate-common/*.sh'):
        paths += glob.glob(os.path.join(root, pat), recursive=True)
    return sorted(set(p for p in paths if os.path.isfile(p)))


def rel(path):
    return os.path.relpath(path, ROOT).replace(os.sep, '/')


def annotated(lines, i):
    """A reason on the line itself or on the line directly above it."""
    line = lines[i]
    m = re.search(re.escape(MARKER) + r'(.*)$', line)
    if m and m.group(1).strip():
        return True
    if i > 0:
        up = lines[i - 1]
        if up.lstrip().startswith('#'):
            m2 = re.search(re.escape(MARKER) + r'(.*)$', up)
            if m2 and m2.group(1).strip():
                return True
    return False


# What makes a line a precondition: it installs something, fetches something, asks whether a tool is
# there, or turns a command's output into a value that a comparison later reads.
PRECONDITION = re.compile(
    r'\b(apt-get|apt|pip|pip3|npm|npx|yarn|gem|brew|dpkg|sdkmanager|avdmanager|update-alternatives|'
    r'ldconfig|systemctl|git\s+(clone|fetch|pull|submodule)|go\s+install|cargo\s+install|'
    r'dotnet\s+tool|command\s+-v|which|type\s+-p|require-binaries|install|mkdir|chmod|chown|'
    r'Xvfb|openbox|wmctrl|emulator\s+-)\b')
FETCHES = re.compile(r'\b(curl|wget)\b')
ADB_INSTALL = re.compile(r'\badb\b.*\b(install|push)\b')
PRODUCES_VALUE = re.compile(r'^\s*(?:local\s+|export\s+)?[A-Za-z_][A-Za-z0-9_]*=|\|\s*(?:wc\s+-l|grep\s+-c)\b')


def judged(line):
    """True when this line establishes a precondition or produces a value a comparison reads."""
    return bool(PRECONDITION.search(line) or FETCHES.search(line) or ADB_INSTALL.search(line)
                or PRODUCES_VALUE.search(line))


def teardown_class(line):
    """How an unjudged line is described in the report, so the exclusion is readable."""
    s = line.strip()
    s = re.sub(r'^\$\(?\s*', '', s)
    s = re.sub(r'^adb\s+shell\s+', 'adb shell ', s)
    m = re.match(r'^((?:adb\s+shell\s+)?[A-Za-z0-9_.\/-]+(?:\s+[A-Za-z0-9_.\/-]+)?)', s)
    return (m.group(1) if m else s)[:42]


ASSIGN = re.compile(r'^\s*(?:local\s+|export\s+|readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)=')
# Close enough to be the next thing that reads the value, not a guard about something else entirely.
GUARD_WINDOW = 40


def guarded_read(lines, i):
    """The value this line reads is refused, a few lines down, when it came back empty.

    `X="$(grep -c ... || true)"` followed by `if [ -z "$X" ]; then ... NOT MEASURED / exit 3` is not a
    swallow. The exit code was never the signal there; the value is, and an unreadable file comes back as
    a named refusal instead of a 0. The guard has to name the same variable and sit within the window
    below (a summary can read seven counts and refuse them all in one test 30 lines later), so
    this excuses a read the script actually checks, not any read followed by any test.
    """
    m = ASSIGN.match(lines[i])
    if not m:
        return False
    v = re.escape(m.group(1))
    # ${VAR}, ${VAR:-}, ${VAR:-default} and bare $VAR all name the same value, and the scripts use all
    # four spellings; a guard that only matched one of them excused the reads written the other way.
    val = rf'\$(?:\{{{v}(?::-?[^}}]*)?\}}|{v}\b)'
    pats = (
        rf'\[\s*-z\s+"{val}"\s*\]',
        rf'\[\s*"({val})"\s*=\s*(""|\'\')\s*\]',
        rf'case\s+"?{val}"?\s+in',
        rf'\[\s*-n\s+"{val}"\s*\]\s*\|\|',
    )
    # A test is not a refusal. The guard only counts when the lines right after it actually refuse the
    # value - exit, fail, stop, return, or a row that says COULD-NOT-RUN / NOT MEASURED - so
    # `[ -z "$N" ] && echo "hmm"` is not a guard, it is a comment with a test around it.
    # The gates name their refusals in their own vocabulary: verdict_could_not_run, row COULD-NOT-RUN,
    # stop, fail, fatal, exit N. A detector that only knew the shell builtins missed the helper these
    # scripts actually use, and a guard it could not see is a read it reported as unguarded.
    refuses = re.compile(r'\b(exit\s+[0-9]|fail\b|fatal\b|stop\b|return\b|could[-_ ]?not[-_ ]?run|'
                         r'could[-_ ]?not[-_ ]?measure|not[-_ ]?measured|verdict_\w+|verdict\b)', re.I)
    for j in range(i + 1, min(len(lines), i + 1 + GUARD_WINDOW)):
        ln = lines[j]
        if ln.lstrip().startswith('#'):
            continue
        if any(re.search(p, ln) for p in pats):
            tail = '\n'.join(lines[j:j + 5])
            if refuses.search(tail):
                return True
    return False


def kind_of(line, errexit):
    """The swallow this line makes, or None. One line makes one finding, the first it makes."""
    if OR_TRUE.search(line) and judged(line):
        return 'or-true'
    if OR_RETURN0.search(line) and judged(line):
        left = line.split('||')[0].strip()
        if not TEST_ON_LEFT.match(left):
            return 'or-return-zero'
    if SET_PLUS_E.match(line):
        return 'set-plus-e'
    return None


def findings(paths):
    bad = []
    for path in paths:
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        errexit = False
        for i, line in enumerate(lines):
            stripped = line.strip()
            if SET_E.match(line):
                errexit = True
                continue
            if not stripped or stripped.startswith('#'):
                continue
            kind = kind_of(line, errexit)
            if kind is None:
                continue
            if kind == 'set-plus-e':
                # The file has to turn it back on, or the rest of the script is inside the swallow.
                rest = lines[i + 1:]
                if not any(SET_E.match(x) for x in rest):
                    if not annotated(lines, i):
                        bad.append((path, i + 1, kind, stripped))
                continue
            if not annotated(lines, i) and not guarded_read(lines, i):
                bad.append((path, i + 1, kind, stripped))
    return bad


def guarded_count(paths):
    """How many lines were excused because the value they read is refused when it is empty."""
    n = 0
    for path in paths:
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        for i, line in enumerate(lines):
            stripped = line.strip()
            if not stripped or stripped.startswith('#'):
                continue
            if OR_TRUE.search(line) and judged(line) and not annotated(lines, i) and guarded_read(lines, i):
                n += 1
    return n


def key(path, n, kind, text):
    return rel(path) + '|' + kind + '|' + re.sub(r'\s+', ' ', text)


DEBT = os.path.join(HERE, 'swallowed-failures-debt.txt')


def load_debt():
    """The standing findings nobody owns yet, carried by count per file.

    It sits beside the frozen list rather than replacing it: a frozen entry names one line and a reason, a
    debt entry names a file and how many of its lines are still unfixed. It can only shrink - a file past
    its count, or a file not in it, fails, and a file that has dropped below its count is an error so the
    commit that fixed a line takes the number down with it. Returns (debt, problems).
    """
    debt, problems = {}, []
    try:
        with open(DEBT, encoding='utf-8') as fh:
            for line in fh:
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                parts = line.rsplit(' ', 1)
                if len(parts) != 2 or not parts[1].isdigit():
                    problems.append('%r is not "<file> <count>", so which findings it carries is unknown'
                                    % line)
                    continue
                debt[parts[0]] = int(parts[1])
    except OSError:
        debt = {}
    return debt, problems


def load_baseline():
    try:
        with open(BASE, encoding='utf-8') as fh:
            data = json.load(fh)
        return set(data.get('entries', []))
    except (OSError, ValueError):
        return set()


def self_test():
    root = tempfile.mkdtemp(prefix='swallowed-')
    d = os.path.join(root, 'gate')
    os.makedirs(d)

    def write(name, body):
        p = os.path.join(d, name)
        with open(p, 'w', encoding='utf-8') as fh:
            fh.write(body)
        return p

    caught = write('caught.sh', '#!/usr/bin/env bash\napt-get install -y tesseract || true\necho done\n')
    reasons = write('reasons.sh', (
        '#!/usr/bin/env bash\n'
        '# no-fail: the OCR package is optional here and its absence is measured by the row below\n'
        'apt-get install -y tesseract || true\n'
        'apt-get install -y openbox || true  # no-fail: the maximize row reports openbox itself\n'))
    empty = write('empty.sh', '#!/usr/bin/env bash\n# no-fail:\napt-get install -y tesseract || true\n')
    guarded = write('guarded.sh', (
        '#!/usr/bin/env bash\n'
        'set -euo pipefail\n'
        'N=$(ls /tmp/x 2>/dev/null | wc -l)\n'
        'if grep -q x /tmp/y 2>/dev/null; then echo yes; fi\n'
        'true && echo "and a chain is a use"\n'))
    teardown = write('teardown.sh', (
        '#!/usr/bin/env bash\n'
        'adb shell am force-stop com.x >/dev/null 2>&1 || true\n'
        'adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true\n'))
    read_guarded = write('readguarded.sh', (
        '#!/usr/bin/env bash\n'
        'set -euo pipefail\n'
        'N=$(grep -c x /tmp/f 2>/dev/null || true)\n'
        'if [ -z "$N" ]; then echo "NOT MEASURED: /tmp/f could not be read"; exit 3; fi\n'
        'echo "$N"\n'))
    read_case = write('readcase.sh', (
        '#!/usr/bin/env bash\n'
        'set -euo pipefail\n'
        'K=$(ps aux | grep -cE "[o]penbox" || true)\n'
        'case "$K" in\n'
        "  ''|*[!0-9]*) echo 'COULD NOT MEASURE'; exit 3 ;;\n"
        'esac\n'))
    read_unguarded = write('readunguarded.sh', (
        '#!/usr/bin/env bash\n'
        'set -euo pipefail\n'
        'N=$(grep -c x /tmp/f 2>/dev/null || true)\n'
        'if [ "$N" -gt 0 ]; then echo "the app raised an ANR"; fi\n'))
    read_wrongvar = write('readwrongvar.sh', (
        '#!/usr/bin/env bash\n'
        'set -euo pipefail\n'
        'N=$(grep -c x /tmp/f 2>/dev/null || true)\n'
        'if [ -z "$M" ]; then echo "NOT MEASURED"; exit 3; fi\n'))
    ret0_caught = write('ret0caught.sh', (
        '#!/usr/bin/env bash\n'
        'probe() {\n'
        "  pj=$(python3 tools/page-probe.py eval 'x' 2>/dev/null) || return 0\n"
        '  printf %s "$pj"\n'
        '}\n'))
    ret0_guard = write('ret0guard.sh', (
        '#!/usr/bin/env bash\n'
        'probe() {\n'
        '  [ -n "${WANT:-}" ] || return 0\n'
        '  echo yes\n'
        '}\n'))
    plus_e = write('pluse.sh', '#!/usr/bin/env bash\nset +e\nmake test\n')
    plus_back = write('plusback.sh', '#!/usr/bin/env bash\nset +e\nmake test\nset -e\nmake other\n')

    got = findings([caught, reasons, empty, guarded, teardown, plus_e, plus_back,
                    read_guarded, read_case, read_unguarded, read_wrongvar, ret0_caught, ret0_guard])
    by = {}
    for p, n, kind, text in got:
        by.setdefault(os.path.basename(p), []).append(kind)

    problems = []
    if by.get('caught.sh') != ['or-true']:
        problems.append('an unannotated || true was not caught, or was caught twice')
    if 'reasons.sh' in by:
        problems.append('a line with a written reason was flagged')
    if by.get('empty.sh') != ['or-true']:
        problems.append('an empty no-fail marker was accepted as a reason')
    if 'guarded.sh' in by:
        problems.append('a set -e file with a captured value, an if condition and a && chain were flagged')
    if by.get('ret0caught.sh') != ['or-return-zero']:
        problems.append('a command whose failure is thrown away with || return 0 was not caught')
    if 'ret0guard.sh' in by:
        problems.append('a test guard, [ -n "$x" ] || return 0, was flagged as a swallowed failure')
    if by.get('pluse.sh') != ['set-plus-e']:
        problems.append('set +e with no later set -e was not caught')
    if 'plusback.sh' in by:
        problems.append('set +e that is turned back on was flagged')
    if 'readguarded.sh' in by or 'readcase.sh' in by:
        problems.append('a value that is refused when it comes back empty was still flagged')
    if by.get('readunguarded.sh') != ['or-true']:
        problems.append('a value nothing guards was excused, so a count that collapses unreadable into 0 '
                        'would pass')
    if by.get('readwrongvar.sh') != ['or-true']:
        problems.append('a guard on a different variable excused the read')
    if 'teardown.sh' in by:
        problems.append('a force-stop and a settings put were judged as preconditions')
    if problems:
        print('FAIL: the swallowed-failure check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: it catches an unannotated || true on a precondition, an empty reason and a set +e that is '
          'never turned back on, and it leaves a written reason, a set -e file, an if condition, a && chain, '
          'teardown, and a value the script refuses when it is empty alone')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad = findings(targets())
    if '--baseline' in argv:
        entries = sorted({key(*b) for b in bad})
        # Shrink only, enforced rather than asked for. Until 14 December this rewrote the list from every
        # finding in the tree, so one command would have frozen all 90 unfixed lines and turned the red
        # green without a line being repaired - the list's own rule, broken by the tool that maintains it.
        grown = sorted(set(entries) - load_baseline())
        if grown:
            print(f'FAIL: --baseline would ADD {len(grown)} entr(ies) to the frozen list, and the list may '
                  f'only shrink. A finding is fixed by annotating the line with "# no-fail: <reason>" or by '
                  f'stopping the swallow, never by freezing it:')
            for g in grown[:10]:
                print('  ' + g)
            return 1
        with open(BASE, 'w', encoding='utf-8') as fh:
            json.dump({
                'why': 'Swallows that already existed when the check was written. The list may only shrink: '
                       'annotate the line with "# no-fail: <reason>" and remove its entry.',
                'entries': entries,
            }, fh, indent=2)
            fh.write('\n')
        print(f'swallowed-failures: wrote {len(entries)} frozen entr(ies) to {rel(BASE)}')
        return 0
    skipped = {}
    for path in targets():
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                for line in fh.read().splitlines():
                    t = line.strip()
                    if not t or t.startswith('#'):
                        continue
                    if OR_TRUE.search(line) and not judged(line):
                        k = teardown_class(line)
                        skipped[k] = skipped.get(k, 0) + 1
        except OSError:
            continue
    frozen = load_baseline()
    seen = {key(*b) for b in bad}
    new = [b for b in bad if key(*b) not in frozen]
    stale = frozen - seen
    debt, debt_problems = load_debt()
    per_file = {}
    for path, n, kind, text in new:
        per_file[rel(path)] = per_file.get(rel(path), 0) + 1
    carried = [b for b in new if rel(b[0]) in debt and per_file[rel(b[0])] <= debt[rel(b[0])]]
    live = [b for b in new if rel(b[0]) not in debt or per_file[rel(b[0])] > debt[rel(b[0])]]
    stale_debt = [f for f, n in debt.items() if per_file.get(f, 0) < n]
    print(f'swallowed-failures: {len(targets())} script(s) read, {len(live)} new finding(s), '
          f'{len(carried)} carried as known debt in {len({rel(b[0]) for b in carried})} file(s), '
          f'{len(stale)} stale frozen entr(ies), {len(frozen)} frozen.')
    if carried:
        print(f'swallowed-failures: {len(carried)} of the {len(new)} finding(s) are known debt, named here '
              f'and not failing this run - tools/ci/swallowed-failures-debt.txt, {len(debt)} file(s), '
              f'{sum(debt.values())} finding(s) recorded. The total going down is the point; the per-file '
              f'number comes down in the commit that fixes the line:')
        for f in sorted({rel(b[0]) for b in carried}):
            # No colon after the path: gate-vs-base.py reads "<path>:<line>  <objection>" as a finding, and
            # a carried count is not one. Printed as "file  n of m" so the count stays out of that sum.
            print(f'  {f}  {per_file[f]} of {debt[f]}')
    for f in stale_debt:
        print(f'swallowed-failures: FAIL: the debt entry for {f} says {debt[f]} and the file now has '
              f'{per_file.get(f, 0)} - take it down in the commit that fixed the line, or the file stops '
              f'being a measurement.')
    for p in debt_problems:
        print(f'swallowed-failures: FAIL: {DEBT}: {p}')
    for path, n, kind, text in live:
        print(f'  {rel(path)}:{n}  {kind}  {text[:150]}')
    guarded = guarded_count(targets())
    print(f'not judged: {guarded} value(s) that are read and then refused when they come back empty - a '
          f'named NOT MEASURED or a stop, not a 0. The exit code is not the signal on those lines; the '
          f'value is, and the guard reads it.')
    total_skipped = sum(skipped.values())
    print(f'not judged: {total_skipped} swallowed line(s) that reach no verdict - teardown and clean-up '
          f'only. This check is aimed at preconditions and values, and says so here rather than in a comment.')
    for k in sorted(skipped, key=lambda x: -skipped[x])[:8]:
        print(f'  {skipped[k]:5d}  {k}')
    if stale:
        print('  stale (the line changed or went away - remove these from the frozen list):')
        for s in sorted(stale)[:10]:
            print('    ' + s)
    if live:
        print(f'FAIL: {len(live)} swallowed failure(s) reach a verdict with no written reason above the line, '
              f'in {len({rel(b[0]) for b in live})} file(s) that are new or past their recorded count.')
        print('Either write "# no-fail: <reason>" above the line saying why the failure may be ignored, '
              'or stop swallowing it. The frozen list and the debt file may only shrink, never grow.')
        return 1
    if stale_debt or debt_problems:
        return 1
    if stale:
        print('  (the frozen list has entr(ies) whose line has changed or gone: run --baseline to shrink it)')
    print(f'PASS: every swallow in these scripts carries a written reason, or is frozen or carried as debt '
          f'that has not grown - {len(frozen)} frozen, {sum(debt.values())} carried across {len(debt)} file(s)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
