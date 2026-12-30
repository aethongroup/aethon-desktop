#!/usr/bin/env python3
"""A workflow step's shell must parse before the workflow is allowed to be green.

On 2026-12-13 an edit moved a flag off a generator line and left it after the closing `fi`:

    if [ "$gen_rc" != 0 ]; then ...; exit 0; fi --no-check-links

That is a bash syntax error, and bash exits 2 on one. Nothing in the tree could see it. actionlint parses
the workflow, not the shell inside it, so the step was well-formed YAML carrying an unparseable script;
the diff review saw one long line change; and the run died with "exit code 2" on a step whose log had
already printed COULD-NOT-MEASURE, so twenty minutes went into a router that had done nothing wrong.

The rule this enforces is the one that failure taught: every shell block a workflow invokes is parsed
before anything else is believed about it.

A second rule lives here because it is the same object of study - the shell a workflow actually runs - and
because it was measured the same way, on a real run. See errexit_rc_captures() below.

Exit codes follow the fleet contract: 0 every block parses, 1 a block does not, 3 could not measure
(no PyYAML, no workflows, or a scan that saw fewer blocks than it has ever seen - a check that looked at
nothing cannot pass).

Usage: tools/ci/lint-workflow-shell.py [--self-test] [--root DIR]
"""
import os
import re
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shell_regions import HEREDOC, SINGLE, classify  # noqa: E402 - the shared answer to "which regions is this line"

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Measured 2026-12-13: 2365 bash blocks across the workflow tree. A scan that finds fewer than this is a
# broken scan, not a clean fleet, and a lint that has gone blind prints PASS forever.
FLOOR = 1500

# Shells that are not bash. A pwsh block judged by bash -n is a false red, and a false red teaches people
# to ignore the lint.
NOT_BASH = ('pwsh', 'powershell', 'cmd', 'python', 'node', 'sh -e {0}')


def shell_blocks(doc):
    """(label, script, shell) for every `run:` in one parsed workflow."""
    out = []
    jobs = doc.get('jobs') if isinstance(doc, dict) else None
    if not isinstance(jobs, dict):
        return out
    for job in jobs.values():
        if not isinstance(job, dict):
            continue
        steps = job.get('steps')
        if not isinstance(steps, list):
            continue
        for st in steps:
            if not isinstance(st, dict):
                continue
            run = st.get('run')
            if not isinstance(run, str) or not run.strip():
                continue
            out.append((str(st.get('name', '(unnamed step)'))[:60], run, str(st.get('shell', 'bash'))))
    return out


# ---- rule 2: a captured exit code that errexit skips ------------------------------------------------
# Measured 2026-12-23, run 51203726751, step "Every release body names its own commit": the step's shell is
# `bash -e`; the script set `set -uo pipefail`, which does NOT clear errexit; and the line was
#
#     out=$(node tools/release/release-body-commit.mjs ... 2>&1); rc=$?
#
# The shell died at the assignment, so `rc=$?` never ran, the printf never ran, and the step went red with
# zero bytes of output in 10.6 seconds. The guard written to catch exactly that silence sat three lines
# below and could not be reached. `set -uo pipefail` reads like "I am handling exit codes here" and does
# not: only `set +e` (or `set +o errexit`) takes the shell out of errexit.
#
# The fix is one operator: `rc=0; out=$(cmd) || rc=$?` - a command in an `||` list is not fatal, and $? on
# the right-hand side is still the left-hand side's status.
RC_CAPTURE = re.compile(r'^\s*[A-Za-z_][A-Za-z0-9_]*=\$\(.*\);\s*rc=\$\?\s*$')
# THE SAME DEFECT WITHOUT A COMMAND SUBSTITUTION, which the rule above could not see. Measured
# 2026-12-25 on run 51790486590: the step ran
#
#     timeout 200 python3 tools/release/route-freshness.py > /tmp/cross-check.out 2>&1
#     rc=$?
#
# under `bash -e`, route-freshness exited 1, and the step ended there with 68 seconds and zero bytes of
# output - the `sed`, the `case` and the "CROSS-CHECK RED" sentence below it never ran, so the run page
# carried only "exit code 1". A hand sweep the same day found six of these and the substitution rule had
# flagged none of them, because it only reads `X=$(cmd); rc=$?` on one line.
#
# The same one-operator fix applies: `rc=0` above, and `|| rc=$?` on the command's own line.
RC_CAPTURE_NEXT = re.compile(r'^\s*(?:local\s+|declare\s+)?[A-Za-z_][A-Za-z0-9_]*=\$\?\s*$')
HEREDOC_OPEN = re.compile(r'<<-?\s*[\'"]?([A-Za-z_][A-Za-z0-9_]*)[\'"]?')
# Lines that cannot be the failable command a capture is about: shell keywords, assignments, and the
# builtins whose failure nobody captures.
NOT_A_COMMAND = re.compile(
    r'^\s*(?:#|$|set\b|export\b|local\b|declare\b|readonly\b|unset\b|echo\b|printf\b|cd\b|'
    r'mkdir\b|rm\b|cp\b|mv\b|chmod\b|sleep\b|exit\b|true\b|false\b|trap\b|shift\b|wait\b|'
    r'if\b|elif\b|else\b|then\b|fi\b|for\b|while\b|until\b|do\b|done\b|case\b|esac\b|'
    r'function\b|\{)|^\s*\}\s*$|^\s*[A-Za-z_][A-Za-z0-9_]*=\S*\s*$')


def _heredoc_mask(lines):
    """Line numbers inside a heredoc body, which are data and not shell.

    Reads the shared tokenizer rather than matching an opener anywhere on a line. Measured 2026-12-30: the
    pattern-only version opened a heredoc on a COMMENT that quoted `<<'EOF'` while explaining one, and then
    treated every line below it in the step as data - including the plain `cmd` / `rc=$?` pair this file's
    rule 2 exists to catch. The lint reported that step clean. A mask that hides the defect it was written to
    find is worse than no mask, so the mask now asks which regions each line carries.
    """
    classified = classify('\n'.join(lines))
    return {line.number for line in classified if HEREDOC in line.kinds()}


def _inner_shell_mask(lines):
    """Lines inside a `bash -c '...'` body, which that inner shell runs and its flags decide.

    The step's own shell is `bash -e`, but a body handed to `bash -c` runs under the flags written on that line,
    and alhayat-room-desktop-open.yml passes `set -uo pipefail` with no -e there. Reading the inner script as
    errexit would report a capture that is not skipped.

    ASKED OF THE TOKENIZER, NOT OF A QUOTE COUNT. The first version toggled on an odd number of apostrophes in a
    line, which is the same parity guess that read an awk program's own exit as a shell exit: it is wrong for a
    body whose text carries an apostrophe inside a double-quoted string, and it cannot tell an opener inside a
    comment from a call.
    """
    classified = classify('\n'.join(lines))
    out, inside = set(), False
    for line in classified:
        shell = ''.join(line.text[r.start:r.end] for r in line.regions if r.kind == 'command')
        if not inside:
            # The opening quote is its own region, so it is not in `shell`: the call ends the command text.
            if line.open_quote == SINGLE and re.search(r"\b(?:ba)?sh\s+-c\s*$", shell):
                inside = True
            continue
        out.add(line.number)
        if line.open_quote != SINGLE:
            inside = False
    return out


def plain_rc_captures(script):
    """(line number, text) for every `cmd` on one line and `X=$?` on the next, under errexit."""
    out = []
    lines = script.split('\n')
    masked = _heredoc_mask(lines) | _inner_shell_mask(lines)
    on = True
    for i, line in enumerate(lines, 1):
        if ERREXIT_OFF.search(line):
            on = False
            continue
        if ERREXIT_ON.search(line):
            on = True
            continue
        if not on or i in masked:
            continue
        if not RC_CAPTURE_NEXT.match(line):
            continue
        # Walk back over blanks and comments to the command this capture is about.
        j = i - 1
        while j >= 1 and (not lines[j - 1].strip() or lines[j - 1].lstrip().startswith('#')):
            j -= 1
        if j < 1 or j in masked:
            continue
        prev = lines[j - 1]
        # The command may be a continuation: walk back to the line that starts it, and judge that one.
        start = j
        while start >= 2 and lines[start - 2].rstrip().endswith('\\'):
            start -= 1
        first = lines[start - 1]
        if NOT_A_COMMAND.search(first):
            continue
        # `cmd && { ... }` and `cmd || ...` are not fatal, so a capture after them does run.
        if '||' in first or '&&' in first or first.rstrip().endswith('|'):
            continue
        out.append((j, prev.strip()))
    return out


ERREXIT_OFF = re.compile(r'^\s*set\s+\+e\b|^\s*set\s+\+o\s+errexit\b')
ERREXIT_ON = re.compile(r'^\s*set\s+(-[A-Za-z]*e[A-Za-z]*\b|-o\s+errexit\b)')


def errexit_rc_captures(script):
    """(line number, line) for every `X=$(...); rc=$?` the shell would never reach on failure."""
    out = []
    on = True  # GitHub's default shell for `run:` is `bash -e`; errexit is on unless the block clears it
    for i, line in enumerate(script.split('\n'), 1):
        if ERREXIT_OFF.search(line):
            on = False
            continue
        if ERREXIT_ON.search(line):
            on = True
            continue
        if on and RC_CAPTURE.match(line):
            out.append((i, line.strip()))
    return out


UNBRACED_SUFFIX = re.compile(r'\$([A-Z][A-Z0-9_]*[a-z][A-Za-z0-9_]*)')
ALLOW_COMMENT = re.compile(r'#\s*shell-lint:\s*allow\s+(\$[A-Za-z0-9_]+)')


def declared_names(text):
    """Every name this workflow declares: env keys and assignments anywhere in the file."""
    names = set()
    for m in re.finditer(r'(?m)^\s*([A-Z][A-Z0-9_]{1,})\s*:', text):
        names.add(m.group(1))
    for m in re.finditer(r'([A-Z][A-Z0-9_]{1,})=', text):
        names.add(m.group(1))
    return names


def unbraced_suffix_refs(script, known):
    """(line number, line, name, prefix) for `$BUDGETm` where BUDGET is declared and BUDGETm is not.

    Measured 2026-12-23 on run 51239320398: i18n-route-fill.yml line 388 wrote `budget $BUDGETm` where the
    step forty lines above wrote `${BUDGET}m`. Under `set -u` that is an unbound variable, so a run that had
    already filled eight minutes of packs died before its `git commit` and threw the work away. Every check
    in tools/ci passed on it, because `$BUDGETm` is a perfectly well-formed reference to a variable nobody
    set - and a linter that only asks whether a block parses cannot see that.

    The rule fires only when the prefix is DECLARED somewhere in this workflow and the longer name is not,
    which is what separates the bug from a variable that legitimately ends in lowercase: `$HOMEbrew` names
    nothing this workflow declares, so it is left alone. A line that really does mean such a variable
    carries `# shell-lint: allow $NAME`, which puts the exception in the diff where a reviewer sees it.
    """
    out = []
    for i, line in enumerate(script.split('\n'), 1):
        allowed = set(ALLOW_COMMENT.findall(line))
        for m in UNBRACED_SUFFIX.finditer(line):
            name = m.group(1)
            if '$' + name in allowed:
                continue
            split = re.match(r'^([A-Z][A-Z0-9_]*?)([a-z][A-Za-z0-9_]*)$', name)
            if not split:
                continue
            prefix = split.group(1)
            if prefix in known and name not in known:
                out.append((i, line.strip(), name, prefix))
    return out


def run(root):
    try:
        import yaml
    except Exception as e:  # noqa: BLE001
        print(f'COULD-NOT-RUN: PyYAML is not importable here ({e}), so no workflow could be read. This is '
              'not a pass. The other workflow lints in tools/ci already require it.')
        return 3
    if subprocess.run(['bash', '--version'], capture_output=True).returncode != 0:
        print('COULD-NOT-RUN: bash is not on this machine, so no shell block could be parsed. Not a pass.')
        return 3
    wf_dir = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(wf_dir):
        print('COULD-NOT-RUN: there is no .github/workflows here, so this looked at nothing and cannot pass.')
        return 3
    files = sorted(f for f in os.listdir(wf_dir) if f.endswith(('.yml', '.yaml')))
    if not files:
        print('COULD-NOT-RUN: .github/workflows holds no workflow files, so this looked at nothing.')
        return 3

    checked = skipped = unreadable = 0
    bad = []
    rc_bad = []
    plain_bad = []
    suffix_bad = []
    tmp = tempfile.mkdtemp()
    for name in files:
        try:
            doc = yaml.safe_load(open(os.path.join(wf_dir, name), encoding='utf-8'))
        except Exception as e:  # noqa: BLE001
            unreadable += 1
            bad.append((name, '(whole file)', f'could not be read as YAML: {str(e)[:90]}'))
            continue
        declared = declared_names(open(os.path.join(wf_dir, name), encoding='utf-8').read())
        for label, script, shell in shell_blocks(doc):
            if any(x in shell for x in NOT_BASH):
                skipped += 1
                continue
            checked += 1
            f = os.path.join(tmp, 'block.sh')
            with open(f, 'w', encoding='utf-8') as fh:
                fh.write(script + '\n')
            for i, text in errexit_rc_captures(script):
                rc_bad.append((name, label, i, text))
            for i, text in plain_rc_captures(script):
                plain_bad.append((name, label, i, text))
            for i, text, bad_name, prefix in unbraced_suffix_refs(script, declared):
                suffix_bad.append((name, label, i, text, bad_name, prefix))
            r = subprocess.run(['bash', '-n', f], capture_output=True, text=True)
            if r.returncode != 0:
                err = [l for l in r.stderr.strip().split('\n') if l.strip()]
                bad.append((name, label, err[-1] if err else 'bash -n failed with no message'))

    print(f'workflow shell: {checked} bash block(s) parsed, {skipped} in another shell skipped, '
          f'{unreadable} file(s) unreadable')
    if checked == 0 and skipped == 0:
        print('COULD-NOT-RUN: not one shell block was found, so this looked at nothing and cannot pass.')
        return 3
    # The floor is a property of the real tree, so it is not applied to a --root scan of a planted fixture.
    if os.path.abspath(root) == os.path.abspath(ROOT) and checked < FLOOR:
        print(f'COULD-NOT-RUN: only {checked} bash block(s) were found, under the {FLOOR} this scan has seen '
              'before. The extraction is what broke, so this says nothing about the fleet and is not a pass.')
        return 3
    if rc_bad:
        print(f'FAIL: {len(rc_bad)} line(s) capture $? after a command substitution in a shell running with '
              'errexit. On failure the capture never runs, so the step dies with no output at all and no '
              'guard below it can say why:')
        for name, label, i, text in rc_bad:
            print(f'  {name} :: {label} line {i}')
            print(f'      {text[:170]}')
        print("      Write it as `rc=0; out=$(cmd) || rc=$?` - a command in an `||` list is not fatal, and "
              "$? on the right is still the command's status.")
    if plain_bad:
        print(f'FAIL: {len(plain_bad)} line(s) capture $? on the line after the command, in a shell running with '
              'errexit. The shell dies at the command, so the capture and every sentence written to explain it '
              'never run, and the step goes red with no output:')
        for name, label, i, text in plain_bad:
            print(f'  {name} :: {label} line {i}')
            print(f'      {text[:170]}')
        print('      Write it as `rc=0` above and `cmd || rc=$?` on the command\'s own line - a command in an '
              "`||` list is not fatal, and $? on the right is still the command's status.")
    if bad:
        print(f'FAIL: {len(bad)} shell block(s) a workflow runs do not parse, so those steps cannot run at all:')
        for name, label, err in bad:
            print(f'  {name} :: {label}\n      {err}')
        return 1
    if suffix_bad:
        print(f'FAIL: {len(suffix_bad)} reference(s) name a variable this workflow never declares, and the name '
              'is a declared variable with text stuck on the end - `$BUDGETm` where `${BUDGET}m` was meant. '
              'Under `set -u` that is an unbound variable, so the step dies at that line:')
        for name, label, i, text, bad_name, prefix in suffix_bad:
            print(f'  {name} :: {label} line {i}')
            print(f'      {text[:170]}')
            print(f"      ${bad_name} is not declared; ${prefix} is. Write it as ${{{prefix}}} followed by the text.")
        print("      A line that really does mean a variable ending in lowercase carries "
              "`# shell-lint: allow $NAME` on the line, so the exception is visible in the diff.")
    if rc_bad or suffix_bad or plain_bad:
        return 1
    print('PASS: every shell block a workflow runs parses, and none captures $? where errexit would skip '
          'the capture. A step whose shell does not parse, or that dies silently at its own assignment, '
          'cannot be green, and no YAML or actionlint check can see either.')
    return 0


def self_test():
    d = tempfile.mkdtemp()
    wf = os.path.join(d, '.github', 'workflows')
    os.makedirs(wf)
    fails = 0

    ran = []

    def case(label, body, want):
        nonlocal fails
        ran.append(label)
        open(os.path.join(wf, 'planted.yml'), 'w').write(body)
        r = subprocess.run([sys.executable, os.path.abspath(__file__), '--root', d],
                           capture_output=True, text=True)
        got = r.returncode
        if got == want:
            print(f'PASS self-test: {label} (exit {got})')
        else:
            print(f'SELF-TEST FAIL: {label} wanted exit {want}, got {got}: {r.stdout.strip()[-300:]}')
            fails += 1

    head = 'name: planted\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n'
    case('a good block passes', head + """      - name: fine
        run: |
          set -e
          if true; then echo yes; fi
          python3 - <<'PY'
          print("a heredoc whose terminator is at column 0")
          PY
""", 0)
    case('a flag after fi is refused', head + """      - name: a flag after fi
        run: |
          set -e
          if true; then echo yes; exit 0; fi --no-check-links
""", 1)
    case('an unterminated if is refused', head + """      - name: unterminated if
        run: |
          if [ -n "$X" ]; then
            echo here
""", 1)
    case('a pwsh block is not judged by bash', head + """      - name: powershell is not bash
        shell: pwsh
        run: |
          if ($x -eq 1) { Write-Host "}" }
""", 0)
    case('a file with no shell blocks cannot pass', head + """      - name: nothing to run
        uses: actions/checkout@v4
""", 3)

    # Proved by the real input that defeated it, byte for byte, from run 51203726751.
    case('the capture that killed run 51203726751 is refused', head + '''      - name: Every release body names its own commit
        env:
          RULE_FROM: ${{ inputs.rule_from }}
        run: |
          set -uo pipefail
          if [ -n "${RULE_FROM:-}" ]; then
            out=$(node tools/release/release-body-commit.mjs --releases /tmp/releases.json --tags /tmp/tags.txt --rule-from "$RULE_FROM" 2>&1); rc=$?
          else
            out=$(node tools/release/release-body-commit.mjs --releases /tmp/releases.json --tags /tmp/tags.txt 2>&1); rc=$?
          fi
          exit "$rc"
''', 1)
    case('the same capture is allowed where the block cleared errexit', head + '''      - name: ask
        run: |
          set +e
          out=$(command curl -sS "$url" 2>/dev/null); rc=$?
          set -e
''', 0)
    case('the fixed form is allowed', head + '''      - name: fixed
        run: |
          set -uo pipefail
          rc=0
          out=$(node tools/release/release-body-commit.mjs 2>&1) || rc=$?
          exit "$rc"
''', 0)

    # Proved by the real input that defeated it, byte for byte, from run 51239320398.
    case('the line that killed run 51239320398 is refused', head + """      - name: The filled packs go back to the repository that holds them
        env:
          BUDGET_IN: ${{ inputs.budget_minutes }}
        run: |
          set -uo pipefail
          BUDGET=${BUDGET_IN:-8}
          echo "i18n: packs filled by the route $ROUTE, budget $BUDGETm"
""", 1)
    case('a variable that really ends in lowercase is left alone', head + """      - name: not a bug
        run: |
          set -u
          echo "$HOMEbrew is a name this workflow never declares, so the rule must not fire on it"
""", 0)
    case('the same line braced is not refused', head + """      - name: braced is the fix
        env:
          BUDGET_IN: ${{ inputs.budget_minutes }}
        run: |
          set -u
          BUDGET=${BUDGET_IN:-8}
          echo "i18n: budget ${BUDGET}m"
""", 0)

    # Proved by the real input that defeated it, byte for byte, from run 51790486590.
    case('a command and a capture on the next line are refused', head + """      - name: The duplicate report against a live read of the release lists
        run: |
          set -uo pipefail
          timeout 200 python3 tools/release/route-freshness.py > /tmp/cross-check.out 2>&1
          rc=$?
          case "$rc" in
            1) echo "CROSS-CHECK RED"; exit 1 ;;
          esac
""", 1)
    case('the same two lines with || on the command are allowed', head + """      - name: fixed
        run: |
          set -uo pipefail
          rc=0
          timeout 200 python3 tools/release/route-freshness.py > /tmp/cross-check.out 2>&1 || rc=$?
          case "$rc" in
            1) echo "CROSS-CHECK RED"; exit 1 ;;
          esac
""", 0)
    # THE SAME-LINE FORM IS ITS OWN SHAPE, and it is the one that reached four products at once: a capture
    # written after the substitution on one line reads as if it runs, and under errexit it never does. Measured
    # 2026-12-30 in eon-android-build.yml, ident-android.yml, lucid-build-android.yml and orion-android.yml.
    case('a capture on the same line as the substitution is refused', head + """      - name: The generator produced the icons this commit carries
        run: |
          set -e
          out=$(bash tools/release/icon-tree-clean.sh eon-android-src/android/app/src/main/res 2>&1); rc=$?
          case \"$rc\" in
            0) echo equal ;;
            *) echo \"$out\"; exit 1 ;;
          esac
""", 1)
    case('the same line with rc=0 and || is allowed', head + """      - name: fixed
        run: |
          set -e
          rc=0; out=$(bash tools/release/icon-tree-clean.sh eon-android-src/android/app/src/main/res 2>&1) || rc=$?
          case \"$rc\" in
            0) echo equal ;;
            *) echo \"$out\"; exit 1 ;;
          esac
""", 0)
    case('a capture after a multi-line command is refused', head + """      - name: the vars comparison
        run: |
          set -uo pipefail
          python3 tools/release/worker-vars-drift.py --config cortex/site-src/api-d1/cortex-wrangler.toml \\
            --worker cortex-cloud-api
          rc=$?
          exit "$rc"
""", 1)
    # A COMMENT that quotes a heredoc opener opens nothing. Measured 2026-12-30: the pattern-only mask opened a
    # heredoc on the comment below and masked the rest of the step, so the plain capture under it - the exact
    # defect this lint exists to catch - was reported clean.
    case('a comment quoting a heredoc opener does not mask the capture below it', head + """      - name: a comment that quotes an opener
        run: |
          set -e
          # this step ends with a heredoc opener <<'EOF' in the workflow text, quoted here so a reader sees it
          timeout 200 python3 tools/release/route-freshness.py > /tmp/cross-check.out 2>&1
          rc=$?
""", 1)
    case('a capture after a heredoc body is left alone', head + """      - name: the record
        run: |
          set -euo pipefail
          python3 - "$a" <<'PY' || rc=$?
          print("the heredoc body is data, and the || above it is the fix")
          PY
          rc=$?
""", 0)
    # AN APOSTROPHE INSIDE AN INNER SHELL BODY'S TEXT USED TO UNMASK THE REST OF THAT BODY. The old mask toggled
    # on an odd number of apostrophes per line, so `echo "the app's log"` inside a bash -c body ended the mask and
    # the capture below it was reported - against a body whose flags the step does not decide.
    case('an apostrophe in an inner shell body does not unmask the capture below it', head + """      - name: inner shell
        run: |
          set -e
          bash -c '
            echo "the app'"'"'s log, last 40 lines"
            python3 tools/desktop/open-proof.py --out shots
            RC=$?
            exit $RC
          '
""", 0)
    case('a capture is allowed where the block cleared errexit', head + """      - name: ask
        run: |
          set +e
          curl -sS "$url" -o /tmp/out.json
          rc=$?
          set -e
""", 0)
    # The count is measured, not written down: a self-test that prints a number it does not count is a claim
    # about itself.
    print(f'selftest passed: {len(ran)} cases' if not fails else f'SELF-TEST FAILED: {fails} of {len(ran)} case(s)')
    return 0 if not fails else 1


if __name__ == '__main__':
    args = sys.argv[1:]
    if '--self-test' in args:
        sys.exit(self_test())
    root = args[args.index('--root') + 1] if '--root' in args else ROOT
    sys.exit(run(root))
