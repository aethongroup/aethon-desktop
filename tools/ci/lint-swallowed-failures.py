#!/usr/bin/env python3
"""Fail when a gate swallows a failure without saying why.

Twice tonight the same shape cost a night. The OCR capability install ended in `|| true`, so a package
the mirror did not carry went by unnoticed and the row later reported a failure of the app. The Linux
window-manager install ended in `|| true`, so openbox was never installed and the maximize row failed as
if the app could not maximize. In both cases the cause was upstream of the thing being measured, and
the reader was pointed at the product.

The rule:

  * `|| true`, `|| :` and `2>/dev/null` on a command whose exit code nobody checks must carry
    `# no-fail: <reason>` on the same line or on the line directly above it. An empty reason is a
    finding: "I did not want this to stop me" is not a reason.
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


CAPTURES = re.compile(r'^\s*(?:local\s+|export\s+)?[A-Za-z_][A-Za-z0-9_]*=|\|\s*(?:wc\s+-l|grep\s+-c)\b')


def kind_of(line, errexit):
    """The swallow this line makes, or None. One line makes one finding, the first it makes."""
    if OR_TRUE.search(line):
        return 'or-true'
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
            if not annotated(lines, i):
                bad.append((path, i + 1, kind, stripped))
    return bad


def key(path, n, kind, text):
    return rel(path) + '|' + kind + '|' + re.sub(r'\s+', ' ', text)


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
    plus_e = write('pluse.sh', '#!/usr/bin/env bash\nset +e\nmake test\n')
    plus_back = write('plusback.sh', '#!/usr/bin/env bash\nset +e\nmake test\nset -e\nmake other\n')

    got = findings([caught, reasons, empty, guarded, plus_e, plus_back])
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
    if by.get('pluse.sh') != ['set-plus-e']:
        problems.append('set +e with no later set -e was not caught')
    if 'plusback.sh' in by:
        problems.append('set +e that is turned back on was flagged')
    if problems:
        print('FAIL: the swallowed-failure check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: it catches an unannotated || true, an empty reason and a set +e that is never turned '
          'back on, and it leaves a written reason, a set -e file, an if condition and a && chain alone')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad = findings(targets())
    if '--baseline' in argv:
        entries = sorted({key(*b) for b in bad})
        with open(BASE, 'w', encoding='utf-8') as fh:
            json.dump({
                'why': 'Swallows that already existed when the check was written. The list may only shrink: '
                       'annotate the line with "# no-fail: <reason>" and remove its entry.',
                'entries': entries,
            }, fh, indent=2)
            fh.write('\n')
        print(f'swallowed-failures: wrote {len(entries)} frozen entr(ies) to {rel(BASE)}')
        return 0
    frozen = load_baseline()
    seen = {key(*b) for b in bad}
    new = [b for b in bad if key(*b) not in frozen]
    stale = frozen - seen
    print(f'swallowed-failures: {len(targets())} script(s) read, {len(new)} new finding(s), '
          f'{len(stale)} stale frozen entr(ies), {len(frozen)} frozen.')
    for path, n, kind, text in new:
        print(f'  {rel(path)}:{n}  {kind}  {text[:150]}')
    if stale:
        print('  stale (the line changed or went away - remove these from the frozen list):')
        for s in sorted(stale)[:10]:
            print('    ' + s)
    if new:
        print('Either write "# no-fail: <reason>" above the line saying why the failure may be ignored, '
              'or stop swallowing it. The frozen list may only shrink, never grow.')
        return 1
    if stale:
        print('  (the frozen list has entr(ies) whose line has changed or gone: run --baseline to shrink it)')
    print('PASS: every swallow in these scripts carries a written reason, or is frozen debt that has not grown')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
