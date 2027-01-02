#!/usr/bin/env python3
"""Fail when a gate in a workflow cannot see what it compares.

Two rules, one subject: a step that goes green (or red) without measuring the thing it names.

RULE 1, empty read: a comparison whose operand is a command substitution nobody proved non-empty.
On 2026-12-09 the gates carried 158 of them. The shape
`[ "$(grep firstInstallTime before)" = "$(grep firstInstallTime after)" ]` was true when both reads
came back empty - package not installed, adb hiccup, empty file, missing manifest - so the step went
green while proving nothing. The one-sided version lied the other way: `test "$(sha256sum f | cut -d' ' -f1)" =
"3f8d..."` told the reader "the payload is not the one the manifest names" when the truth was that
the file was never there.

The fix depends on the runner, and both shapes are accepted:

  one shell per step (run: blocks) - read once into a variable, assert, compare:

    _got_main_js="$(sha256sum work/main.js | cut -d' ' -f1 || true)"
    [ -n "$_got_main_js" ] || { echo "FAIL: nothing was compared: work/main.js gave no hash"; exit 1; }
    test "$_got_main_js" = "3f8d..." || { echo "FAIL: payload main.js is not the verified one"; exit 1; }

  one process per line (an action's script: block) - assert and compare, each line reading for itself:

    [ -n "$(cat ev/pkgcount.txt 2>/dev/null)" ] || { echo "FAIL: nothing was compared: ..."; exit 1; }
    [ "$(cat ev/pkgcount.txt 2>/dev/null)" = "1" ] || { echo "FAIL: ev/pkgcount.txt reads ..."; exit 1; }

A self-test fixture whose other side is the literal it expects carries `# empty-read-ok: <reason>` and is
left alone: an empty answer fails the case loudly, and the case's own sentence says which one.

So rule 1 flags a comparison - `[ ]`, `[[ ]]` or `test` - whose operand is a command substitution,
unless the same block already asserted that exact read non-empty with `[ -n "$(...)" ]`. It leaves
assignments, `case`, arithmetic, and the captured-value idiom alone, and leaves comparisons of
counters alone (`| wc -l`, `| wc -w`, `| grep -c`, `| grep -vc`): a counter always prints a number,
and a comparison against it fails truthfully. A counter handed to a program as a measurement is rule
3's business, not rule 1's.

RULE 3, count to flag: a count taken from a pipeline that prints 0 when the read fails, handed to a
program as the value of a flag, is a measurement claim with nothing behind it when the read failed.
On 2026-12-09 almahdy's gate did exactly this:

    STRIP_FRAMES=$(ls /tmp/frames/*.png 2>/dev/null | wc -l | tr -d ' ')
    coldstart-verdict.py --strip-frames "${STRIP_FRAMES:-0}" ...

`ls` on a directory that is not there, or a strip step that captured nothing, both give 0, and the
verdict read 0 frames as a fast start. Rule 3 flags a variable assigned from a pipeline ending in
`wc -l`, `wc -w` or `grep -c` that a later line hands to a `--flag`, unless the same file checks that
variable against zero or empty first (`[ -z "$V" ]`, `[ "$V" = "0" ]`, `-eq 0`) or the assignment or
use line carries `count-ok:` with the reason zero is a real answer.

RULE 2, one line per shell: reactivecircus/android-emulator-runner does not run a script: block in
one shell. Its parseScript splits the input on newlines and drops comments and blank lines, and
main.ts runs each remaining line as `sh -c`. A variable set on one line is therefore empty on the
next, and a construct that spans lines is a syntax error.

WHICH BLOCKS ARE ONE SHELL PER LINE, AND WHICH ONLY LOOK LIKE IT. The `script:` input to this
repository's own `./.github/actions/android-emu` is NOT one of them, and until 2027-01-01 this page
said it was: the action writes the whole input to a temporary file and runs `sh` on that file
(.github/actions/android-emu/action.yml, the step that echoes AETHON_EMU_GATE_SCRIPT, and
run-gate.sh's `sh "$GATE_SH"`). So a caller of that action may set a variable on one line and read it
on the next, and may write a multi-line if or a shell function - 87 blocks in this tree do exactly
that, and they are correct. What that path does NOT carry is bash: it is `sh`, so bashisms and
`set -o pipefail` still break there, which is what PER_LINE_PIPEFAIL_ONLY below is for.

The contrast that makes the rule teachable is one pattern in two blocks: reading a code on the line
after the command that produced it is CORRECT at .github/workflows/sentrix-android-src-gate.yml:228
because that block is a `run:` block, one shell, and it is WRONG in the nine sentrix device gates,
which had the same shape inside a `script:` block and handed gate-exit.sh an empty code on every run
until 2027-01-01. Before that, four lines in stash-android-emu.yml wrote an if/then/fi inside a
`script:` block and died with "end of file unexpected (expecting fi)". The question is never the
shape on its own: it is which block the shape is in.

So inside a one-shell-per-line block (a step using reactivecircus/android-emulator-runner directly)
rule 2 flags:

  - a variable assigned on one line and read on another. Fourteen version gates read
    `V=$(adb shell dumpsys package PKG | ...)` and then tested `$V` on the next line: the test
    compared an empty string against the expected version, so the gate could never pass, and its
    message blamed the installed version.
  - a line that cannot run on its own: a heredoc, or a block that opens on one line and closes on
    another (if/then, for/do, a `{ ... }` group).

The fix for both: keep the capture and its use on one line
(`V=$(probe || true); [ -n "$V" ] || { ... }`), write a value that several lines need into a file
and read it back (`printf '%s' "$APK" > ev/apk.path`, then `$(cat ev/apk.path)`), or put the whole
construct on one line.

RULE 4, inert protection: a `script:` block the runner splits into one sh -c per line opens with
`set -e`, or `set -u`, or `set -euo pipefail`. The line runs in its own shell and exits, so nothing is
set for the lines that follow: the block reads as protected and is not. Twenty-one blocks in this tree
stood that way on 2026-12-10. The fix is to move the body into a script under tools/device/ with
`set -euo pipefail` at its top and call it with `script: bash tools/device/<gate>_run.sh`.

The rule is a ratchet, in tools/ci/inert-set-e-baseline.json, per file:
  - a block above the baseline fails: the twenty-second one cannot be written;
  - a count below the baseline fails unless the drop is written down, because a baseline that shrinks
    without a word is how the whole class comes back - either lower the entry in the same commit as the
    conversion, or add a `retired` entry saying what the block guarded and where that thing went. A
    retired entry with no reason is refused, and so is one for a file that still sets -e.

Usage:
  python3 tools/ci/lint-empty-verdict.py                 # both rules over the repo
  python3 tools/ci/lint-empty-verdict.py --rule empty-read
  python3 tools/ci/lint-empty-verdict.py --rule script-lines
  python3 tools/ci/lint-empty-verdict.py --rule count-to-flag
  python3 tools/ci/lint-empty-verdict.py --rule inert-set-e
  python3 tools/ci/lint-empty-verdict.py --self-test     # prove both rules still catch a planted case
"""
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

OPS = ('==', '!=', '=', '-eq', '-ne', '-gt', '-ge', '-lt', '-le')
OPENER = re.compile(r'^[ \t]*(?:if |elif |while )?(test|\[\[|\[)[ \t]+')
ASSERT = re.compile(r'^[ \t]*(?:\[|test)[ \t]+-n[ \t]+"(?P<operand>\$\(.*?\))"')
BLOCK = re.compile(r'^(?P<ind>[ \t]*)(?:-[ \t]+)?(?:run|script):[ \t]*\|[-+]?[ \t]*$')
USES = re.compile(r'^[ \t]*(?:-[ \t]+)?uses:[ \t]*(\S+)')
ASSIGN = re.compile(r'^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)=')
USE = re.compile(r'\$\{?([A-Za-z_][A-Za-z0-9_]*)')
HEREDOC = re.compile(r'<<-?[A-Za-z_\'"]')

# The runner splits these blocks into one shell per line; the composite action forwards to it.
# TWO KINDS OF ONE-SHELL-PER-LINE BLOCK, BECAUSE THE TWO CALLERS ARE NOT THE SAME.
# reactivecircus/android-emulator-runner splits a script: input into one `sh -c` per line, so every set option in
# one is inert - -e, -u and pipefail alike.
# THIS REPOSITORY'S android-emu ACTION DOES NOT SPLIT IT: it writes the whole input to a temporary file and runs
# `sh "$GATE_SH"` on it (action.yml, the step that echoes AETHON_EMU_GATE_SCRIPT), so `set -e` and `set -u` do
# apply there. `set -o pipefail` still does not, and that is the trap: dash refuses the option, and with -e already
# in effect the whole set aborts - so a block opening `set -euo pipefail` has no protection and never gets past its
# first line. Measured 2026-12-25: four blocks carried exactly that (alhayat-room-android-publish,
# alhayat-room-clean-install, orion-android-selfupdate, datum-tv-android) and the fourth had never run.
PER_LINE_ALL = ('reactivecircus/android-emulator-runner',)
PER_LINE_PIPEFAIL_ONLY = ('./.github/actions/android-emu',)
PIPEFAIL_OPT = re.compile(r'set[ \t]+-[a-z]*o[ \t]+pipefail|set[ \t]+-[a-z]*[eu][a-z]*o[ \t]+pipefail')

# A pipeline that ends in a counter always prints something: 0 when the read found nothing. wc -c and wc -m
# are the same fact as wc -l - a byte or character count of nothing is 0, not an empty string - and wc -c is
# usually spelled with a redirect rather than a pipe (`wc -c < /tmp/dl-part.bin`), so the pipe is optional.
COUNTER = re.compile(r'(?<![\w-])(?:wc\s+-[lwmc]|grep\s+-[a-zA-Z]*c[a-zA-Z]*\b)')

# NUMERIC COMPARISONS ARE NOT DECIDED BY AN EMPTY READ, THEY FAIL. `[ "" -ge 5 ]` writes "integer expression
# expected" and returns 2, so the branch is not taken and the step cannot go green on nothing. Only a STRING
# comparison can be decided by two empty reads, which is the whole of rule 1's subject. Flagging the numeric
# ones asked for guards that would have changed nothing, and a rule that asks for nothing gets ignored.
NUMERIC_OPS = ('-eq', '-ne', '-gt', '-ge', '-lt', '-le')


def _numeric_op(line):
    for op in NUMERIC_OPS:
        if re.search(r'(?:^|[\s\[(])' + re.escape(op) + r'(?:[\s\])]|$)', line):
            return True
    return False
GREP_C = re.compile(r'^\s*"?\$\(\s*grep\s+-[a-zA-Z]*c\b')


# ---------------------------------------------------------------- rule 1 helpers

def _split(line, start):
    """Index of the first top-level comparison operator at or after start, outside quotes."""
    i, n = start, len(line)
    in_s = in_d = False
    depth = 0
    while i < n:
        c = line[i]
        if in_s:
            in_s = c != "'"
            i += 1
            continue
        if in_d:
            if c == '\\':
                i += 2
                continue
            in_d = c != '"'
            i += 1
            continue
        if c == "'":
            in_s = True
            i += 1
            continue
        if c == '"':
            in_d = True
            i += 1
            continue
        if c == '$' and i + 1 < n and line[i + 1] == '(':
            depth += 1
            i += 2
            continue
        if c == ')' and depth:
            depth -= 1
            i += 1
            continue
        if depth == 0 and c in ' \t':
            for op in OPS:
                end = i + 1 + len(op)
                if line.startswith(op, i + 1) and end < n and line[end] in ' \t':
                    return i, op, end
        i += 1
    return None


def _close(line, start):
    """Index of the closing bracket at or after start, outside quotes; None for `test`."""
    i, n = start, len(line)
    in_s = in_d = False
    depth = 0
    while i < n:
        c = line[i]
        if in_s:
            in_s = c != "'"
            i += 1
            continue
        if in_d:
            if c == '\\':
                i += 2
                continue
            in_d = c != '"'
            i += 1
            continue
        if c == "'":
            in_s = True
            i += 1
            continue
        if c == '"':
            in_d = True
            i += 1
            continue
        if c == '$' and i + 1 < n and line[i + 1] == '(':
            depth += 1
            i += 2
            continue
        if c == ')' and depth:
            depth -= 1
            i += 1
            continue
        if depth == 0 and c == ']':
            return i
        i += 1
    return None


def operands(line):
    """The two operands of a comparison on this line, or None when the line is not one."""
    m = OPENER.match(line)
    if not m:
        return None
    start = m.end()
    split = _split(line, start)
    if not split:
        return None
    lhs_end, _op, op_end = split
    lhs = line[start:lhs_end].strip()
    if m.group(1) == 'test':
        rest = line[op_end:]
        cut = re.search(r'[ \t]*(\|\||&&|;|$)', rest)
        rhs = rest[:cut.start()] if cut else rest
    else:
        close = _close(line, op_end)
        rhs = line[op_end:close] if close is not None else line[op_end:]
    return lhs, rhs.strip()


def _norm(operand):
    return operand.strip().strip('"').strip()


def _is_bare_read(side):
    """True when this operand is a command substitution that can print nothing."""
    if '$(' not in side:
        return False
    if side.lstrip('"').startswith('$(('):
        # Arithmetic expansion, not a read, whether or not a space follows the double parenthesis:
        # `$((attempt % 4))` was flagged as a comparison an empty read could decide, and it cannot be,
        # because arithmetic always prints a number. The guard matched only the spaced spelling, which
        # is the same mistake as writing a rule against the one example in front of you.
        return False
    if COUNTER.search(side) or GREP_C.match(side):
        return False          # a counter always prints a number
    if re.search(r'\|\|[ \t]*echo[ \t]+[\'"]?[^\s\'"]', side):
        # `$(git rev-parse --is-shallow-repository 2>/dev/null || echo false)` cannot print nothing: the
        # fallback always writes a word. Only an `|| echo ""` - a fallback that is itself empty - can hand
        # back an empty string, and that spelling is not matched here.
        return False
    return True


# ---------------------------------------------------------------- block helpers

def blocks(path):
    """Yield (start_line, [(line_no, text)]) for every run:/script: block, plus the rest of the file."""
    try:
        text = open(path, encoding='utf-8').read()
    except OSError:
        return
    lines = text.split('\n')
    out = []
    outside = []
    i = 0
    while i < len(lines):
        m = BLOCK.match(lines[i])
        if not m:
            outside.append((i + 1, lines[i]))
            i += 1
            continue
        ind = len(m.group('ind'))
        body = []
        j = i + 1
        while j < len(lines):
            line = lines[j]
            if line.strip() == '':
                body.append((j + 1, line))
                j += 1
                continue
            if len(line) - len(line.lstrip()) <= ind:
                break
            body.append((j + 1, line))
            j += 1
        out.append((i + 1, body, lines[i]))
        i = j
    if outside:
        out.append((0, outside, ''))
    return out


def _action_above(lines, idx):
    """The nearest `uses:` above line idx (1-based), if it is close enough to own this block."""
    for k in range(idx - 2, max(-1, idx - 42), -1):
        m = USES.match(lines[k])
        if m:
            return m.group(1)
    return None


def per_line_blocks(path):
    """Yield (start_line, [(line_no, text)], kind) for script: blocks that do not get one shell.

    kind is 'all' when every set option in the block is inert, and 'pipefail' when the block does get one shell and
    only -o pipefail is refused."""
    try:
        raw = open(path, encoding='utf-8').read().split('\n')
    except OSError:
        return
    for start, body, header in blocks(path):
        if not header.lstrip().lstrip('-').lstrip().startswith('script:'):
            continue
        action = _action_above(raw, start)
        if action and any(p in action for p in PER_LINE_ALL):
            yield start, body, 'all'
        elif action and any(p in action for p in PER_LINE_PIPEFAIL_ONLY):
            yield start, body, 'pipefail'


def _runs_alone(line):
    """(ok, reason) for one line of a per-line block, run the way the runner runs it."""
    s = line.strip()
    if not s or s.startswith('#'):
        return True, ''
    if HEREDOC.search(s) and '<<<' not in s:
        return False, 'a heredoc needs the lines below it, and they run as their own commands'
    r = subprocess.run(['sh', '-n', '-c', s], capture_output=True, text=True)
    if r.returncode:
        first = (r.stderr.strip().splitlines() or ['syntax error'])[0]
        return False, 'this line cannot run on its own: ' + first
    return True, ''


# ---------------------------------------------------------------- the exemption

# A SELF-TEST FIXTURE IS NOT A GATE. A case that compares a helper's answer with the literal it was
# written to expect cannot be decided by an empty read: an empty answer fails the case, and the case's own
# sentence says so accurately ("the proof cannot see a 301 to the target"). Writing a guard there would add
# a second way to fail the same case and teach the reader that this rule is noise. The marker demands the
# reason, exactly as count-ok: does - a bare marker is not an exemption, because an exemption with nothing
# written down is how a rule stops being read.
EMPTY_OK = 'empty-read-ok:'
EMPTY_OK_REASON = 20


def empty_read_ok(line):
    if EMPTY_OK not in line:
        return False
    return len(line.split(EMPTY_OK, 1)[1].strip()) >= EMPTY_OK_REASON


# ---------------------------------------------------------------- the two rules

def findings(paths):
    """[(path, line, rule, detail)] for every site either rule rejects."""
    out = []
    for path in paths:
        for _start, body, header in blocks(path):
            head = header.lstrip().lstrip('-').lstrip()
            if head and not head.startswith('run:') and not head.startswith('script:'):
                continue
            asserted = set()
            for n, line in body:
                m = ASSERT.match(line)
                if m:
                    asserted.add(_norm(m.group('operand')))
                    continue
                if '$(' not in line:
                    continue
                if _numeric_op(line) or empty_read_ok(line):
                    continue
                got = operands(line)
                if not got:
                    continue
                for side in got:
                    if _is_bare_read(side) and _norm(side) not in asserted:
                        out.append((path, n, 'empty-read', side.strip()))
                        break
        for _start, body, kind in per_line_blocks(path):
            if kind != 'all':
                # A block the android-emu action runs as ONE shell (it writes the input to a file and runs sh on
                # it) can carry a multi-line construct; only a block the runner really splits per line is judged
                # line by line. Rule 4 above still holds this one to no pipefail.
                continue
            assigned = {}
            for n, line in body:
                m = ASSIGN.match(line)
                if m:
                    assigned.setdefault(m.group(1), n)
            for n, line in body:
                if not line.strip() or line.strip().startswith('#'):
                    continue
                ok, why = _runs_alone(line)
                if not ok:
                    out.append((path, n, 'script-lines', why))
                if ASSIGN.match(line):
                    continue
                for name in dict.fromkeys(USE.findall(line)):
                    if name in assigned and assigned[name] != n:
                        item = (path, n, 'script-lines',
                                f'${name} is set on line {assigned[name]} and read here, and '
                                f'each line of this block gets its own shell')
                        if item not in out:
                            out.append(item)
    return out


INERT_BASELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                              'inert-set-e-baseline.json')
# set -e, set -u, set -euo pipefail, set -o pipefail: every one of them is a line that ends with its
# own process when the runner gives each line its own shell.
SET_OPTS = re.compile(r'^[ \t]*set[ \t]+(?:-[a-z]*[eu]|-o[ \t]+pipefail)')
RETIRED_REASON = 20


def inert_set_e_blocks(paths):
    """{path: [line, ...]}, one entry per line that sets -e/-u/pipefail in a one-shell-per-line block.

    Lines, not blocks: a block that already sets -u and then gains a `set -e` reads as twice protected
    and is twice inert, and a count of blocks cannot see the second line.
    """
    out = {}
    for path in paths:
        for _start, body, kind in per_line_blocks(path):
            for n, line in body:
                if kind == 'all' and SET_OPTS.match(line):
                    out.setdefault(path, []).append(n)
                elif kind == 'pipefail' and PIPEFAIL_OPT.search(line):
                    out.setdefault(path, []).append(n)
    return out


def load_inert_baseline(path=None):
    with open(path or INERT_BASELINE, encoding='utf-8') as fh:
        doc = json.load(fh)
    return doc.get('files', {}), doc.get('retired', {})


def inert_set_e_findings(paths, baseline=None):
    """The ratchet: no new inert block, and no baselined block that quietly stopped existing."""
    files, retired = baseline if baseline is not None else load_inert_baseline()
    found = inert_set_e_blocks(paths)
    out = []
    for path in sorted(set(found) | set(files) | set(retired)):
        lines = found.get(path, [])
        have, want = len(lines), files.get(path, 0)
        if have > want:
            out.append((path, lines[want], 'inert-set-e',
                        f'{have} line(s) here set -e/-u in a block the runner splits into one sh -c '
                        f'per line and the baseline has {want}: the one at line {lines[want]} is new, '
                        f'and it protects nothing'))
        elif have < want and path not in retired:
            out.append((path, 0, 'inert-set-e',
                        f'the baseline says {want} line(s) and {have} is left: if you converted one, '
                        f'lower this entry in the same commit; if the block is gone because what it '
                        f'guarded went away, add a retired entry saying where that went'))
        if path in retired:
            reason = (retired[path] or '').strip()
            if have:
                out.append((path, lines[0], 'inert-set-e',
                            f'a retired entry only covers a file with no inert line left, and line '
                            f'{lines[0]} still sets -e in a one-shell-per-line block: lower this entry '
                            f'instead'))
            elif len(reason) < RETIRED_REASON:
                out.append((path, 0, 'inert-set-e',
                            'the retired entry does not say why the block went away: name what it '
                            'guarded and where that thing went'))
    return out


def targets():
    return sorted(
        glob.glob('.github/workflows/*.yml')
        + glob.glob('.github/workflows/*.yaml')
        + glob.glob('.github/actions/**/action.yml', recursive=True)
        + glob.glob('.github/actions/**/action.yaml', recursive=True)
        + glob.glob('tools/release/**/*.sh', recursive=True)
    )


SELF_TEST = '''jobs:
  planted:
    steps:
      - run: |
          test "$(sha256sum work/main.js | cut -d' ' -f1)" = "3f8d22ad" || exit 1
          [ "$(grep firstInstallTime a.txt)" = "$(grep firstInstallTime b.txt)" ]
          [ "$(ls out | wc -l)" = "3" ]
          test "$_got_main_js" = "3f8d22ad" || exit 1
          [ "$X" = "$(cat ev/pkgcount.txt)" ]
          [[ "$(jq -r .version m.json)" == "1.0.0" ]]
          [ -n "$(grep -c x f)" ]
          [ $(( $(date +%s) - started )) -ge "$TIMEOUT" ]
          test "$N" = "$(ls out | grep -vc '^SHA256SUMS.txt$')" || exit 1
          [ -n "$(cat ev/asserted.txt 2>/dev/null)" ] || exit 1
          [ "$(cat ev/asserted.txt 2>/dev/null)" = "1" ] || exit 1
          [ -n "$(cat ev/other.txt 2>/dev/null)" ] || exit 1
          [ "$(cat ev/not-asserted.txt 2>/dev/null)" = "1" ] || exit 1
      - uses: reactivecircus/android-emulator-runner@v2
        with:
          script: |
            V=$(probe || true)
            echo "installed versionName: '${V}'"
            test "$V" = "1.0.0" || exit 1
            V=$(probe || true); [ -n "$V" ] || exit 1
            V=$(probe || true); test "$V" = "1.0.0" || exit 1
            if [ -n "$HOME" ]; then echo ok; fi
            if [ -n "$V" ]; then
              echo ok
            fi
            python3 - <<'GATEPY'
            print("planted")
            GATEPY
            for L in a b; do echo "$L"; done
            for L in a b; do
              echo "$L"
            done
      - uses: ./.github/actions/android-emu
        with:
          script: |
            DPI=$(sed -n 's/.*density: *\\([0-9]*\\).*/\\1/p' ev/density.txt)
            python3 assert.py "$DPI"
            DPI=$(sed -n 's/.*density: *\\([0-9]*\\).*/\\1/p' ev/density.txt); python3 assert.py "$DPI"
      - run: |
          V=$(probe || true)
          test "$V" = "1.0.0" || exit 1
      - uses: ./.github/actions/android-emu
        with:
          script: |
            GATE_MODE=$(cat ev/mode.txt 2>/dev/null || true)
            if [ -n "$GATE_MODE" ]; then
              echo "mode: $GATE_MODE"
            fi
            report() { echo "row: $1"; }
            report "the gate is one shell"
            for L in a b; do
              report "$L"
            done
            python3 - <<'GATEPY'
            print("a heredoc body, which is a file here and not a line")
            GATEPY
            echo "after the heredoc: $GATE_MODE"
'''


def self_test():
    """Plant every shape both rules exist for, and prove each is still caught or still allowed."""
    with tempfile.NamedTemporaryFile('w', suffix='.yml', delete=False) as fh:
        fh.write(SELF_TEST)
        path = fh.name
    try:
        found = findings([path])
    finally:
        os.unlink(path)
    by_line = {}
    for _p, n, rule, detail in found:
        by_line.setdefault(n, []).append(rule)
    problems = []

    def caught(n, rule, what):
        if rule not in by_line.get(n, []):
            problems.append('not caught: %s (line %d)' % (what, n))

    def allowed(n, what):
        if n in by_line:
            problems.append('flagged: %s (line %d: %s)' % (what, n, by_line[n]))

    # rule 1, in a run: block (lines 5-17)
    caught(5, 'empty-read', 'a hash compared against a literal')
    caught(6, 'empty-read', 'two reads compared against each other')
    allowed(7, 'a counter pipeline (wc -l always prints a number)')
    allowed(8, 'the captured-value idiom, which is one of the fixes')
    caught(9, 'empty-read', 'a read on the right-hand side')
    caught(10, 'empty-read', 'a [[ ]] comparison')
    allowed(11, 'grep -c, which always prints a count')
    allowed(12, 'an arithmetic expansion')
    allowed(13, 'grep -vc, which always prints a count')
    allowed(15, 'the assert-then-compare pair')
    caught(17, 'empty-read', 'a comparison of a read that was never asserted')

    # rule 2, in a script: block under the emulator runner (lines 21-35)
    caught(22, 'script-lines', 'a variable set on one line and echoed on another')
    caught(23, 'script-lines', 'a variable set on one line and tested on another')
    allowed(24, 'a same-line capture that asserts before it compares')
    allowed(25, 'a same-line capture that compares')
    allowed(26, 'a one-line if')
    caught(27, 'script-lines', 'an if that opens on one line')
    caught(29, 'script-lines', 'a fi alone on its line')
    caught(30, 'script-lines', 'a heredoc, whose body lines run as their own commands')
    allowed(33, 'a one-line for loop')
    caught(34, 'script-lines', 'a for that opens on one line')
    caught(36, 'script-lines', 'a done alone on its line')

    # rule 2, through the shared composite action (lines 38-42). This action does NOT split its input: it writes
    # the whole script to a file and runs `sh "$GATE_SH"` on it (measured 2026-12-25, and the reason the rule below
    # only judges blocks the runner really splits). So a variable set on one line IS readable on the next here, and
    # the fixture at 41 is kept as the proof of the allowed direction - it was `caught` until 2026-12-29, when the
    # self-test and the rule disagreed and the self-test was the stale half: a corrected rule whose fixture still
    # asserts the old shape fails forever and reads as the rule being broken.
    allowed(41, 'a variable set on one line and used on another, in the action that runs one shell')
    allowed(42, 'a same-line capture that uses its value on the same line')

    # THE CASE THAT PROTECTS THE EIGHTY-SEVEN. A block passed to ./.github/actions/android-emu is one shell: the
    # action writes the input to a file and runs sh on it. On 2027-01-01 this page said the opposite and a lane
    # reading it would have found 87 correct workflows looking like 87 defects; the rule's code was right and the
    # page was stale. So the fixture now carries the shapes those blocks really use - a variable read on a later
    # line, a multi-line if, a shell function, a multi-line for, a heredoc - and requires the lint to stay silent
    # on every one of them. A later "fix" that makes rule 2 stricter fails here instead of breaking the fleet.
    allowed(48, 'a variable set on one line and read further down, in the action that runs one shell')
    allowed(51, 'its fi alone on a line, in the action that runs one shell')
    allowed(52, 'a shell function definition, in the action that runs one shell')
    allowed(56, 'its done alone on a line, in the action that runs one shell')
    allowed(57, 'a heredoc opening, in the action that runs one shell')
    allowed(58, 'a heredoc body line, in the action that runs one shell')
    allowed(59, 'its closing marker, in the action that runs one shell')
    allowed(61, 'a read after the heredoc, in the action that runs one shell')

    # a run: block is one shell, so a variable may cross its lines (lines 43-45)
    allowed(44, 'a variable set on one line and tested on another inside a run: block')
    allowed(45, 'the captured-value idiom inside a run: block')

    # rule 3, on its own planted file
    with tempfile.NamedTemporaryFile('w', suffix='.sh', delete=False) as fh:
        fh.write(SELF_TEST_COUNT)
        cpath = fh.name
    try:
        cfound = [(n, d) for _p, n, rule, d in count_findings([cpath]) if rule == 'count-to-flag']
    finally:
        os.unlink(cpath)
    caught_count = sorted(n for n, _d in cfound)
    # line 4: an unguarded count. line 17: the marker with no reason, which used to be an exemption.
    # The marked case is piped too, because the old fixture's grep -c had no pipe and so was never a
    # candidate: the marker's allow direction was not being exercised at all.
    if caught_count != [4, 17]:
        problems.append(f'rule 3 should catch the unguarded count at line 4 and the reasonless marker at '
                        f'line 17 of its planted file, it caught {caught_count}')
    # rule 4, the inert set -e ratchet: both directions, and a shrink that carries its reason
    with tempfile.NamedTemporaryFile('w', suffix='.yml', delete=False) as fh:
        fh.write(SELF_TEST_INERT)
        ipath = fh.name
    with tempfile.NamedTemporaryFile('w', suffix='.yml', delete=False) as fh:
        fh.write(SELF_TEST_NOINERT)
        npath = fh.name
    try:
        def r4(baseline, paths):
            return [d for _p, _n, rule, d in inert_set_e_findings(paths, baseline)
                    if rule == 'inert-set-e']

        if r4(({ipath: 1}, {}), [ipath, npath]):
            problems.append('rule 4 flagged a file whose count matches its baseline, or the run: block '
                            'that sets -e, which is one shell and is not this rule\'s subject')
        if not r4(({}, {}), [ipath]):
            problems.append('rule 4 missed a block with no baseline entry')
        if not r4(({ipath: 2}, {}), [ipath]):
            problems.append('rule 4 missed a baseline higher than the tree: a block disappeared and '
                            'nothing was said about it')
        if r4(({npath: 1}, {npath: 'the workflow went away with the product it gated'}), [npath]):
            problems.append('rule 4 flagged a shrink that carries a retired reason')
        if not r4(({}, {npath: 'gone'}), [npath]):
            problems.append('rule 4 accepted a retired entry with no reason behind it')
        if r4(({}, {npath: 'the workflow was deleted with the product it gated'}), [npath]):
            problems.append('rule 4 refused a retired entry that says where the block went')
        if not r4(({ipath: 1}, {ipath: 'the workflow was deleted with the product it gated'}), [ipath]):
            problems.append('rule 4 accepted a retired entry for a file that still sets -e')
    finally:
        os.unlink(ipath)
        os.unlink(npath)

    if problems:
        print('FAIL: a rule of the gate check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: rule 3 still catches a count handed to a flag with no zero check and a count-ok: marker '
          'with no reason behind it, and still allows a zero-checked one, a marked one with its reason, '
          'and a value that is not a count')
    print('PASS: rule 4 still catches a new inert set -e and a baseline that dropped without a word, '
          'and still allows a count that matches, a shrink with a retired reason, and a run: block '
          'where set -e does what it says')
    print('PASS: rule 1 still catches an unasserted read on either side and in both bracket forms, '
          'and still ignores counters, arithmetic and the captured-value idiom; rule 2 still catches '
          'a variable that crosses a line and a construct that spans lines in a script: block the '
          'emulator runner splits, and still leaves alone the two blocks that are one shell - the '
          'shared action, which writes its input to a file and runs sh on it, and any run: block')
    return 0


# ---------------------------------------------------------------- rule 3

COUNT_ASSIGN = re.compile(r'^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)=\$\((.*)\)[ \t]*$')
# The marker said "with the reason zero is a real answer" and then accepted any line that carried it, so
# `# count-ok:` on its own silenced a count with nothing written down. Every other exemption in this tree
# demands a reason; this one now does too, and both directions are held in the self-test.
COUNT_OK = 'count-ok:'
COUNT_OK_REASON = 12


def count_ok(line):
    """True when the line carries count-ok: and says why. A marker with no reason is not an exemption."""
    if COUNT_OK not in line:
        return False
    return len(line.split(COUNT_OK, 1)[1].strip()) >= COUNT_OK_REASON
COUNTER_READ = re.compile(r'\|\s*(?:wc\s+-[lw]|grep\s+-[a-zA-Z]*c\b)')


def count_findings(paths):
    """A count from a failing read, handed to a flag as a measurement."""
    out = []
    for path in paths:
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        for i, line in enumerate(lines):
            # The marker rides in a trailing comment, and COUNT_ASSIGN needs the line to end at the
            # closing parenthesis - so with the comment in place the assignment never matched, and the
            # exemption the docstring documents could not apply to any line at all. Match the code half
            # and read the marker from the whole line.
            code = line.split('#', 1)[0].rstrip()
            m = COUNT_ASSIGN.match(code)
            if not m or not COUNTER_READ.search(m.group(2)):
                continue
            var = m.group(1)
            if count_ok(line):
                continue
            use = re.compile(r'--[A-Za-z0-9-]+[ \t]+"\$\{?' + var + r'\b')
            guard = re.compile(r'(?:-z[ \t]+"\$\{?' + var + r'\b|"\$\{?' + var + r'\}?"[ \t]*(?:=|-eq)[ \t]*"?0\b)')
            for j in range(i + 1, min(i + 60, len(lines))):
                later = lines[j]
                if guard.search(later):
                    break
                if use.search(later):
                    if count_ok(later):
                        break
                    out.append((path, i + 1, 'count-to-flag',
                                f'{var} is a count from a pipeline that prints 0 when the read fails, '
                                f'and line {j + 1} hands it to a flag as a measurement'))
                    break
    return out


SELF_TEST_COUNT = r"""
#!/bin/sh
# caught: a count handed to a flag as a measurement
FRAMES=$(ls /tmp/frames/*.png 2>/dev/null | wc -l | tr -d ' ')
coldstart-verdict.py --strip-frames "$FRAMES"
# allowed: the same count with an explicit zero check before its use
FRAMES2=$(ls /tmp/frames/*.png 2>/dev/null | wc -l)
if [ "$FRAMES2" = "0" ]; then exit 3; fi
coldstart-verdict.py --strip-frames "$FRAMES2"
# allowed: a value that is not a count
SHA=$(sha256sum f | cut -d' ' -f1)
report.py --sha "$SHA"
# allowed: piped, and the marker carries its reason
NOTES=$(ls /tmp/notes/*.md 2>/dev/null | wc -l)  # count-ok: zero notes is a real answer on a clean image
report.py --notes "$NOTES"
# caught: the marker on its own, which used to silence this and said nothing about why
WARNS=$(ls /tmp/warn/*.txt 2>/dev/null | wc -l)  # count-ok:
report.py --warnings "$WARNS"
"""

SELF_TEST_INERT = """jobs:
  planted:
    steps:
      - uses: reactivecircus/android-emulator-runner@v2
        with:
          script: |
            set -e
            echo one
      - run: |
          set -e
          echo two
      - uses: reactivecircus/android-emulator-runner@v2
        with:
          script: |
            echo three
"""

# No inert block at all: the file a retired entry can legitimately be about.
SELF_TEST_NOINERT = """jobs:
  planted:
    steps:
      - run: |
          set -e
          echo only a run: block, which is one shell
"""


def main(argv):
    if '--self-test' in argv:
        return self_test()
    only = None
    if '--rule' in argv:
        only = argv[argv.index('--rule') + 1]
    paths = targets()
    bad = findings(paths) + count_findings(paths) + inert_set_e_findings(paths)
    if only:
        bad = [b for b in bad if b[2] == only]
    if bad:
        n_read = sum(1 for b in bad if b[2] == 'empty-read')
        n_line = sum(1 for b in bad if b[2] == 'script-lines')
        if n_read:
            print(f'FAIL: {n_read} comparison(s) can be decided by an empty read.')
            print('      Assert the read is non-empty in its own statement, with its own message, and')
            print('      only then compare. A comparison that two empty reads can make true proves')
            print('      nothing while the step goes green.')
            for path, n, rule, detail in bad:
                if rule != 'empty-read':
                    continue
                print(f'  {path}:{n}  {detail}')
        if n_line:
            print(f'FAIL: {n_line} line(s) in a one-shell-per-line script: block cannot see what '
                  f'they name.')
            print('      reactivecircus/android-emulator-runner runs each line as its own sh -c, so a')
            print('      variable set on one line is empty on the next and a construct that spans')
            print('      lines never runs. Keep the capture and its use on one line, or write the')
            print('      value to a file and read it back.')
            for path, n, rule, detail in bad:
                if rule != 'script-lines':
                    continue
                print(f'  {path}:{n}  {detail}')
        n_count = sum(1 for b in bad if b[2] == 'count-to-flag')
        if n_count:
            print(f'FAIL: {n_count} count(s) from a read that prints 0 on failure are handed to a '
                  f'flag as a measurement.')
            print('      Check the count against zero or empty first and fail with its own message, or')
            print('      say why zero is a real answer with count-ok: on the line.')
            for path, n, rule, detail in bad:
                if rule != 'count-to-flag':
                    continue
                print(f'  {path}:{n}  {detail}')
        n_inert = sum(1 for b in bad if b[2] == 'inert-set-e')
        if n_inert:
            print(f'FAIL: {n_inert} one-shell-per-line script block(s) set -e/-u where the runner '
                  f'gives every line its own shell, or the baseline holding the rest has drifted.')
            print('      A line that sets -e and exits sets it for nothing: the line that fails is its')
            print('      own process. Move the body into tools/device/<gate>_run.sh with')
            print('      set -euo pipefail at the top, call it with `script: bash ...`, and lower its')
            print('      baseline entry in the same commit. A block that is gone because what it')
            print('      guarded went away gets a retired entry saying where that went.')
            for path, n, rule, detail in bad:
                if rule != 'inert-set-e':
                    continue
                print(f'  {path}:{n}  {detail}')
        return 1
    read_ok = ('PASS: every comparison with a command substitution for an operand is preceded by a '
               'non-empty assertion of that same read')
    line_ok = ('PASS: no one-shell-per-line script: block reads a variable set on another line or '
               'contains a line that cannot run on its own')
    if only == 'empty-read':
        print(read_ok)
    elif only == 'script-lines':
        print(line_ok)
    elif only in ('count-to-flag', 'inert-set-e'):
        pass
    else:
        print(read_ok + ', and no one-shell-per-line script: block reads a variable set on another '
              'line or contains a line that cannot run on its own')
    if only in (None, 'count-to-flag'):
        print('PASS: no count taken from a read that prints 0 on failure is handed to a flag as a '
              'measurement without a zero check or a count-ok: marker')
    if only in (None, 'inert-set-e'):
        print('PASS: every one-shell-per-line block that sets -e is in the baseline, none was added, '
              'and no baselined block has quietly disappeared')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
