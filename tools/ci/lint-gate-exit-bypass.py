#!/usr/bin/env python3
"""Every check here was written to prove something works, and almost none to prove they can see.

Six instances on 2026-12-15, one shape:

  1. the desk copy recorded a build it had not synced, and its check compared the copy to itself;
  2. a release tag was typed at dispatch, so it named bytes that did not exist yet;
  3. the IME row printed NOT MEASURED twice while the photograph showed the layout right;
  4. the feed readback was handed an empty version and agreed with it;
  5. gate-exit turned "could not measure" into a green step for a day;
  6. a triage of that day's reds was keyed on step names that `gh run view --json jobs` truncates at 60
     characters, so the join matched nothing for the long ones and two steps that had printed their own
     sentence were reported as silent. The instrument could not see, and it reported what it could not
     see as what the subject did. Re-keying on each step's start and end time is the repair.

And two more of the same, from the same evening, both about this file rather than the tree it reads:

  7. its first run reported eleven bypasses; four of them were self-test assertions - `[ $rc -eq 3 ] || {
     echo "self-test FAILED..."; }` - which assert that a child exited 3 and pass when it did. Changing
     those files would have broken four working self-tests to satisfy a rule that never applied to them.
     The rule now knows an assertion from a bypass;
  8. and it reported itself as a copy of the adapter, because the marker it searches for is a literal in
     its own source.

Both were found by opening the file rather than trusting the report. That is the lesson worth keeping:
the danger is not a lint that is wrong, it is a lint that cannot see and says so in a shape that looks
like a finding.

Each of those passed because nothing asked the instrument whether it had seen anything. This lint is
about the last one: tools/release/gate-exit.sh is the single place that turns a gate's 0/1/3/4 into a
step conclusion, and since 2026-12-15 a 3 is a failing step. The temptation that follows is to put the
green back by wrapping the call, and each wrapping leaves a log that looks tidy:

  * a call followed by a swallowing `||` - `|| true`, `|| :`, `|| exit 0`, `; true`. The step then
    passes whatever the gate said, and the only trace is a line nobody reads;
  * a copy of the script somewhere else, edited so 3 returns 0. A copy falls behind the file it came
    from, so every later fix stops at the tree it was made in;
  * any other construction that turns 3 into 0 - a comparison against 3 whose branch exits 0, or
    `continue-on-error: true` on a step that runs the adapter.

None of these is a way to fix a red. A lane whose measurement cannot work brings what it cannot see to
main; the three answers are: fix the instrument, declare the measurement impossible in that path's own
report, or delete a path that was measuring the wrong thing.

    python3 tools/ci/lint-gate-exit-bypass.py
    python3 tools/ci/lint-gate-exit-bypass.py --self-test

The self-test plants each of the three violations in a throwaway tree and requires the exact verdict,
plus a clean tree that must pass - a lint that cannot fail is not a lint, and one that always fails is
not one either.
"""
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
from shell_regions import COMMENT, DOUBLE, HEREDOC, SINGLE, classify  # noqa: E402 - the shared answer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if '--root' in sys.argv:
    ROOT = os.path.abspath(sys.argv[sys.argv.index('--root') + 1])

ADAPTER = 'tools/release/gate-exit.sh'
ADAPTER_NAME = 'gate-exit.sh'
# The sentence the real adapter prints when it cannot carry a gate's own words into the annotation. A
# file that carries it is a copy of the adapter, wherever it sits - a rename does not make it a fork.
ADAPTER_MARK = "gate-exit.sh needs the gate's log"
BASELINE = 'tools/ci/gate-exit-bypass-baseline.txt'
SCAN_EXT = ('.sh', '.py', '.mjs', '.js', '.yml', '.yaml')
SCAN_DIRS = ('tools', 'gate-common', '.github')

# The call itself, with the remainder of that line captured so the swallow can be seen.
CALL = re.compile(r'gate-exit\.sh\b([^\n]*)')
SWALLOW = re.compile(r'\|\|\s*(?:true\b|:\s*$|:\s*[;)\n]|exit\s+0\b|return\s+0\b)|;\s*true\s*$')
# A comparison against 3 that hands back a pass. The window is four lines, which covers the two shapes
# people actually write: one-line `[ ... = 3 ] && exit 0`, and an `if` whose body is the next line.
THREE = re.compile(r'(?:==?|-eq)\s*["\']?3["\']?(?!\d)')
PASS_OUT = re.compile(r'^\s*(?:exit\s+0|return\s+0)\b')
CASE_ARM = re.compile(r'^\s*3\)')
CONTINUE_ON_ERROR = re.compile(r'^\s*continue-on-error:\s*true\s*$')


def tracked(root):
    out = subprocess.run(['git', '-C', root, 'ls-files'], capture_output=True, text=True)
    if out.returncode == 0:
        return [f for f in out.stdout.split('\n') if f]
    files = []
    for base, dirs, names in os.walk(root):
        dirs[:] = [d for d in dirs if d not in ('.git', 'node_modules')]
        for n in names:
            files.append(os.path.relpath(os.path.join(base, n), root).replace(os.sep, '/'))
    if not files:
        print('COULD-NOT-RUN: neither git nor a walk of %s found a file, so nothing was read' % root)
        raise SystemExit(3)
    return files


def candidates(root, files):
    for f in files:
        if not f.endswith(SCAN_EXT):
            continue
        if not f.startswith(SCAN_DIRS):
            continue
        path = os.path.join(root, f)
        if not os.path.exists(path):
            continue
        try:
            yield f, open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue


def code_lines(text):
    """(line number, line) for the lines that can carry shell, with comment, quoted and heredoc lines dropped.

    A line that only describes the rule - in a header, in a refusal message, in this lint's own docstring - is
    not a violation. The first version of the copy rule read the adapter's own header and called the adapter a
    copy of itself.

    The tokenizer answers it now. The previous version toggled a flag on every odd apostrophe in a line, which
    is the same parity guess that read the awk program's own `exit 0 }'; then` in tools/release/toolchain-floor.sh
    as a shell exit: it is wrong on any line carrying an apostrophe inside a double-quoted string, and it knows
    nothing about a heredoc body, which is data too.

    A LINE THE TOKENIZER CANNOT DECIDE IS READ AS SHELL HERE. Dropping it would hide a bypass in the one place
    nobody is looking; reading it can only produce a visible finding that someone then argues with.
    """
    for line in classify(text):
        if line.unknown:
            yield line.number, line.text
            continue
        kinds = set(line.kinds())
        if kinds and kinds <= {COMMENT, SINGLE, DOUBLE, HEREDOC}:
            continue
        yield line.number, line.text


def leads_to_pass(lines, i, line):
    """True when the 3-comparison on this line has a pass in the branch that comparison guards.

    Same line, or inside the block that line opens. The window stops at `fi`, `else`, `}`, a `case` arm
    boundary, or a dedent - the earlier version looked four lines ahead regardless, which read every
    script that asserts "3 is could-not-run, exit 0" as a bypass.
    """
    m = THREE.search(line)
    arm = CASE_ARM.match(line)
    if not m and not arm:
        return False
    rest = line[(m.end() if m else arm.end()):]
    # `[ "$rc" = 3 ] || { echo "self-test FAILED..."; }` is an assertion that a child exited 3, not a
    # gate handing back a pass: the branch it guards is the failure report, and the pass comes later for
    # reasons of its own. Four of the tree's first findings were this shape.
    if re.search(r'\|\|\s*\{', rest):
        return False
    if re.search(r'\b(?:exit|return)\s+0\b', rest):
        return True
    if not (re.match(r'^\s*(?:if|elif|while)\b', line) or '{' in rest):
        return False
    base = len(line) - len(line.lstrip())
    for _n, t in lines[i + 1:i + 8]:  # i is an index into lines, not a line number
        st = t.strip()
        if not st:
            continue
        if st.startswith(('fi', 'else', '}', 'end', 'elif', ';;')) or (len(t) - len(t.lstrip())) < base:
            break
        # `fi` and `done` can close on the end of a line, which is how a one-line `if ...; then ...; fi`
        # above the scan reads: the block this comparison opened is over, so nothing below it is its branch.
        if re.search(r'(^|;\s*)(fi|done)\s*$', st):
            break
        if PASS_OUT.match(t):
            return True
    return False


DECLARE = re.compile(r'#\s*gate-exit-bypass:\s*declared\s*(.*)$')
STALE_DAYS = 90


def declarations(text):
    """line number -> {date, why, rejudge, raw}, from `# gate-exit-bypass: declared ...` in the file itself.

    WHY IN THE FILE AND NOT IN THE BASELINE. The baseline is a list of file names with no room for the reason,
    it lives away from the code, and this lint's own history says what happens then: an entry nobody can
    re-judge becomes permanent. A declaration sits on the line it excuses and is printed on every run, so the
    exceptions are as visible as the findings and a reader can disagree with one without opening another file.

    AND IT HAS TO EXPIRE, OR IT IS A COMMENT. The shape is:

        # gate-exit-bypass: declared 2026-12-30 - <why> - re-judge when <what would change>

    A date and a condition are both required: without them the next person inherits a sentence with no way to
    tell whether it is still true. A declaration older than STALE_DAYS is printed as STALE on every run rather
    than failing it - a red that arrives because a calendar moved is a red people learn to skip, and the point
    is that somebody sees the age and re-judges it.
    """
    out = {}
    for i, line in enumerate(text.splitlines(), 1):
        m = DECLARE.search(line)
        if m:
            body = (m.group(1) or '').strip()
            dm = re.match(r'(\d{4}-\d{2}-\d{2})\s*-\s*(.*)$', body)
            date = dm.group(1) if dm else ''
            rest = dm.group(2) if dm else body
            why, _, rejudge = rest.partition('- re-judge when ')
            out[i] = {'date': date, 'why': why.strip(), 'rejudge': rejudge.strip(), 'raw': body}
    return out


def age_days(date):
    import datetime
    try:
        d = datetime.date.fromisoformat(date)
    except ValueError:
        return None
    return (datetime.date.today() - d).days


def findings(root, files):
    found = []
    for f, text in candidates(root, files):
        # Rule 2: a copy of the adapter, wherever it is.
        if f not in (ADAPTER, 'tools/ci/lint-gate-exit-bypass.py') and \
                (os.path.basename(f) == ADAPTER_NAME or ADAPTER_MARK in text):
            found.append({'rule': 'copy', 'file': f, 'line': 0,
                          'why': 'a copy of %s - a copy falls behind the file it came from, and a 3 edited out of it is a green nobody reads' % ADAPTER})
            continue
        # Itself: the marker below is a literal in this file, so the rule that finds a renamed copy finds
        # this lint first. A rule has to be able to name the thing it looks for without being that thing.
        if f in (ADAPTER, 'tools/ci/lint-gate-exit-bypass.py'):
            continue
        lines = list(code_lines(text))
        for idx, (i, line) in enumerate(lines):
            # Rule 1: the call, then a swallow on the same line.
            m = CALL.search(line)
            if m and SWALLOW.search(m.group(1)):
                found.append({'rule': 'swallow', 'file': f, 'line': i,
                              'why': 'the adapter\'s code is thrown away after the call, so the step passes whatever the gate said'})
            # Rule 3a: a comparison against 3 whose own branch hands back a pass. Scoped to shell and
            # workflow files: a self-test in .py or .mjs asserts that a child exited 3 and returns 0 to
            # say the case held, which is the opposite of a bypass - five such lines were flagged by the
            # first version of this rule, and a lint that reds on every self-test is a lint nobody keeps.
            # The limit is stated rather than hidden: a gate written in python that turns its own 3 into
            # a pass is not caught here yet.
            if f.endswith(('.sh', '.yml', '.yaml')) and leads_to_pass(lines, idx, line):
                found.append({'rule': 'three-to-zero', 'file': f, 'line': i,
                              'why': 'a could-not-measure is turned into a pass here, which is the one thing the adapter exists to stop'})
            # Rule 3b: a step that swallows every code at the runner instead.
            if CONTINUE_ON_ERROR.match(line):
                window = [t for _n, t in lines if i <= _n <= i + 25]
                if any('gate-exit.sh' in t for t in window):
                    found.append({'rule': 'three-to-zero', 'file': f, 'line': i,
                                  'why': 'continue-on-error on a step that runs the adapter makes every code a green at the runner, including 3'})
    # A DECLARATION ANYWHERE IN THE CONTIGUOUS COMMENT BLOCK ABOVE THE FINDING EXCUSES IT, AND MUST SAY WHY.
    # Three lines was an arbitrary number and it bit on 2026-12-30: toolchain-floor.sh's declaration sat five lines
    # above its finding, inside a comment block that had grown, and the lint reported "three-to-zero ... a
    # could-not-measure is turned into a pass here" about a line that was already declared. A blank line ends the
    # block, so a declaration cannot be read as excusing something further down the file.
    raw = dict(candidates(root, files))
    for x in found:
        text = raw.get(x['file'], '')
        marks = declarations(text)
        lines = text.split('\n')
        block = []
        k = x['line'] - 1          # the finding's line number is 1-based; the list is 0-based
        while k - 1 >= 0:
            above = lines[k - 1]
            if not above.strip().startswith('#'):
                break
            block.append(k)
            k -= 1
        for cand in [x['line']] + block:
            if cand in marks:
                x['declared'] = marks[cand]
                break
    return found


def declared():
    path = os.path.join(ROOT, BASELINE)
    if not os.path.exists(path):
        return set()
    out = set()
    for line in open(path, encoding='utf-8'):
        if line.strip() and not line.lstrip().startswith('#'):
            out.add(re.split(r'\s+#', line.strip(), 1)[0])
    return out


def main():
    files = tracked(ROOT)
    found = findings(ROOT, files)
    debt = declared()
    excused = [x for x in found if x.get('declared') is not None]
    unexplained = [x for x in excused
                   if not x['declared']['why'] or not x['declared']['date'] or not x['declared']['rejudge']
                   or age_days(x['declared']['date']) is None]
    new = [x for x in found if x['file'] not in debt and x.get('declared') is None]
    stale = sorted(debt - {x['file'] for x in found})
    print('gate-exit bypass: %d file(s) read; %d finding(s); %d declared in %s'
          % (len(files), len(found), len(debt), BASELINE))
    bad = False
    if new:
        bad = True
        for x in new:
            print('FAIL: %s:%d  %s - %s' % (x['file'], x['line'], x['rule'], x['why']))
        print('FAIL: %d undeclared finding(s). The repair is never a wrapper: fix the instrument, declare the'
              ' measurement impossible in that path\'s own report, or delete the path that was measuring the'
              ' wrong thing.' % len(new))
    if stale:
        bad = True
        for f in stale:
            print('FAIL: %s no longer carries a finding, and is still declared - delete that line, because a'
                  ' baseline that can only grow is an escape hatch' % f)
    stale = 0
    for x in excused:
        d = x['declared']
        if d['why'] and d['date'] and d['rejudge']:
            age = age_days(d['date'])
            old = age is not None and age > STALE_DAYS
            if old:
                stale += 1
            print('%s %s:%d  %s - %s - re-judge when %s (declared %s, %d day(s) ago)'
                  % ('STALE DECLARED:' if old else 'DECLARED:', x['file'], x['line'], x['rule'],
                     d['why'], d['rejudge'], d['date'], age if age is not None else -1))
    if unexplained:
        bad = True
        for x in unexplained:
            d = x['declared']
            missing = [n for n, v in (('a date', d['date']), ('a reason', d['why']),
                                      ('a re-judge condition', d['rejudge'])) if not v]
            print('FAIL: %s:%d  %s - declared without %s; a declaration that cannot expire is a comment, and'
                  ' one with no sentence is a hiding place'
                  % (x['file'], x['line'], x['rule'], ' or '.join(missing) or 'a usable date'))
    if bad:
        return 1
    print('PASS: nothing new wraps the adapter, nothing copies it, and nothing new turns a 3 into a 0'
          + ('; %d declared in the file, each with its date and its re-judge condition, printed above'
             % len(excused) if excused else '')
          + ('; %d of them older than %d days, printed as STALE and not failing this run' % (stale, STALE_DAYS)
             if stale else '')
          + ('; %d pre-existing row(s) declared in %s' % (len(debt), BASELINE) if debt else ''))
    return 0


def self_test():
    import shutil
    import tempfile

    fails = 0
    total = 0

    def case(label, want, files):
        nonlocal fails, total
        total += 1
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, 'tools', 'release'))
        os.makedirs(os.path.join(d, 'tools', 'ci'))
        os.makedirs(os.path.join(d, '.github', 'workflows'))
        # The real adapter's own marker, so a copy is recognisable by its text and not only its name.
        with open(os.path.join(d, ADAPTER), 'w') as fh:
            fh.write('#!/usr/bin/env bash\n# ' + ADAPTER_MARK + '\necho gate\n')
        for rel, body in files.items():
            full = os.path.join(d, rel)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, 'w') as fh:
                fh.write(body)
        r = subprocess.run([sys.executable, os.path.abspath(__file__), '--root', d],
                           capture_output=True, text=True)
        if r.returncode == want:
            print('PASS self-test: %s (exit %d)' % (label, r.returncode))
        else:
            print('SELF-TEST FAIL: %s wanted exit %d, got %d: %s' % (label, want, r.returncode, r.stdout.strip()[-300:]))
            fails += 1
        shutil.rmtree(d, ignore_errors=True)

    wrapped = ('#!/usr/bin/env bash\nrc=0\nbash tools/release/thing.sh || rc=$?\n'
               'bash tools/release/gate-exit.sh "a gate" "$rc" /tmp/log\n')
    case('a clean wrapped call passes', 0, {'tools/release/a.sh': wrapped})
    # THE DECLARATION ITSELF HAS TWO CASES, AND BOTH MATTER. A declaration with a reason turns a finding into a
    # printed exception; a declaration with no reason is still a finding, because the point is that somebody wrote
    # down why. Without the second case a marker would become a way of saying nothing at all.
    bypass = ('#!/usr/bin/env bash\n'
              'if [ "$rc" = 3 ]; then\n  echo "nothing measured, carrying on"\n  exit 0\nfi\n')
    # AN APOSTROPHE INSIDE A DOUBLE-QUOTED STRING USED TO HIDE THE BYPASS BELOW IT. The old reader toggled an
    # "inside a program" flag on every odd apostrophe in a line, so one apostrophe in a sentence flipped it and
    # every line after it was skipped as program text. Two real declarations in this tree were invisible that
    # way: .github/workflows/downloads-page.yml:2613 and tools/release/step17-run.sh:86.
    apostrophe = ('#!/usr/bin/env bash\n'
                  'echo "the probe\'s device is missing"\n'
                  'if [ "$rc" = 3 ]; then\n  echo "nothing measured, carrying on"\n  exit 0\nfi\n')
    case('an apostrophe in a sentence does not hide the bypass below it', 1, {'tools/release/c.sh': apostrophe})
    case('a three-to-zero with no declaration fails', 1, {'tools/release/b.sh': bypass})
    case('the same three-to-zero declared with its reason passes', 0,
         {'tools/release/b.sh': bypass.replace(
             'if [ "$rc" = 3 ]; then',
             '# gate-exit-bypass: declared 2026-12-30 - this probe cannot measure on a runner without a device'
             ' - re-judge when the probe can run without one.\n'
             'if [ "$rc" = 3 ]; then')})
    case('a declaration with no reason is still a finding', 1,
         {'tools/release/b.sh': bypass.replace(
             'if [ "$rc" = 3 ]; then',
             '# gate-exit-bypass: declared -\nif [ "$rc" = 3 ]; then')})
    case('a declaration with a date and a reason but no re-judge condition is a finding', 1,
         {'tools/release/b.sh': bypass.replace(
             'if [ "$rc" = 3 ]; then',
             '# gate-exit-bypass: declared 2026-12-30 - it cannot measure here, and nothing says when that stops.\n'
             'if [ "$rc" = 3 ]; then')})
    case('a call followed by || true fails', 1,
         {'tools/release/a.sh': 'bash tools/release/gate-exit.sh "a gate" "$rc" /tmp/log || true\n'})
    case('a call followed by || : fails', 1,
         {'tools/release/a.sh': 'bash tools/release/gate-exit.sh "a gate" "$rc" /tmp/log || :\n'})
    case('a call followed by || exit 0 fails', 1,
         {'tools/release/a.sh': 'bash tools/release/gate-exit.sh "a gate" "$rc" /tmp/log || exit 0\n'})
    case('a call followed by ; true fails', 1,
         {'tools/release/a.sh': 'bash tools/release/gate-exit.sh "a gate" "$rc" /tmp/log; true\n'})
    case('a copy by name fails', 1,
         {'tools/release/local/gate-exit.sh': '#!/usr/bin/env bash\nexit 0\n'})
    case('a copy by text under another name fails', 1,
         {'tools/release/my-exit.sh': '#!/usr/bin/env bash\n# ' + ADAPTER_MARK + '\n'})
    case('a comparison against 3 that exits 0 fails', 1,
         {'tools/release/a.sh': 'if [ "$rc" = 3 ]; then\n  exit 0\nfi\n'})
    case('a one-line 3 that exits 0 fails', 1,
         {'tools/release/a.sh': '[ "$rc" -eq 3 ] && exit 0\n'})
    case('continue-on-error on a step that runs the adapter fails', 1,
         {'.github/workflows/w.yml': ('name: w\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n'
                                      '    steps:\n      - name: g\n        continue-on-error: true\n'
                                      '        run: bash tools/release/gate-exit.sh "x" "$rc" /tmp/log\n')})
    case('a 3 that exits 3 passes', 0,
         {'tools/release/a.sh': 'if [ "$rc" = 3 ]; then\n  exit 3\nfi\n'})
    case('a comment about the rule passes', 0,
         {'tools/release/a.sh': '# never write: bash gate-exit.sh "x" "$rc" log || true\n'})
    case('a workflow that names the adapter in prose passes', 0,
         {'.github/workflows/w.yml': ('name: w\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n'
                                      '    steps:\n      - name: g\n        # gate-exit.sh is the one place that translates\n'
                                      '        run: echo hi\n')})
    print('selftest passed: %d cases' % total if not fails else 'SELF-TEST FAILED: %d case(s)' % fails)
    return 0 if not fails else 1


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
