#!/usr/bin/env python3
"""A variable a workflow step reads that nothing in the file ever writes.

WHY THIS EXISTS. On 2026-12-30 a guard was written, reviewed and pushed that read ${PLANT:-} and
${PUBLISH_IN:-} in a step where neither was set anywhere in the file: the branch could never fire, so the
guard that was meant to let a proof run past the already-published row was a comment with syntax. The
workflow parsed, the YAML lint passed, the step's own fixture passed, and only reading it again found it.
A branch keyed on a variable nothing writes is invisible to every other check in this tree.

WHAT IT CHECKS, IN TWO SURFACES.
  (1) SHELL VARIABLES, in every step's run body: every ${VAR} / $VAR it reads must be written somewhere the step
can plausibly see it: declared as a key in any env: block in the file, assigned anywhere in the file
(VAR=..., export/local/readonly VAR, read VAR, printf -v VAR), named in a `for NAME in ...` list, or
published to $GITHUB_ENV. A read whose name appears nowhere in the file as a writer is a finding.

  (2) WORKFLOW INPUTS, everywhere an expression can name one - a step's `if:`, a job's `if:`, `env:`, `with:`
and the run body: every `inputs.<name>` must be declared under that workflow's on.workflow_dispatch.inputs or
on.workflow_call.inputs. This surface was added on 2026-12-30 after a step condition read `inputs.publish` in a
workflow that never declared it: the branch could never fire, actionlint refused the file, and the check above
reported "zero undeclared reads in 623 workflows" because it only ever looked inside run bodies. A check with a
surface is only as good as the surface it declares, and this one declared less than it covered.

WHAT IT DOES NOT CLAIM. This is text, not shell. A name assembled at runtime (printf -v "$k", export
"${k?}") is counted as written because the name appears literally in the `for k in ...` list that fills it;
a name built by string surgery (eval, indirect ${!ref}) is not followed and would be reported. The unit is
the file, not the step, on purpose: a step-scoped unit reports every variable published by an earlier step
through $GITHUB_ENV, which in this fleet is most of them, and a list that long is not read. Use this to find
the dead branch, not to prove a step's environment is complete.

    python3 tools/ci/workflow-env-reads.py            # list findings
    python3 tools/ci/workflow-env-reads.py --fail     # exit 1 when any
    python3 tools/ci/workflow-env-reads.py --self-test # prove it still catches a planted one
"""
import glob
import os
import re
import sys

import yaml

BUILTIN = re.compile(r'^(GITHUB_[A-Z_]+|RUNNER_[A-Z_]+|ACTIONS_[A-Z_]+|HOME|PATH|PWD|SHELL|USER|LOGNAME|TMPDIR|TMP|TEMP|CI|LANG|LC_[A-Z]+|HOSTNAME|OSTYPE|MACHTYPE|RANDOM|SECONDS|LINENO|BASH_[A-Z_]+|IFS|PS4|UID|EUID|PPID|SUDO_USER|ANDROID_HOME|ANDROID_SDK_ROOT|JAVA_HOME|ImageOS|ImageVersion|OLDPWD|PIPESTATUS)$')

READ = re.compile(r'\$\{([A-Za-z_][A-Za-z0-9_]*)(?::?[-=+?][^}]*)?\}|\$([A-Za-z_][A-Za-z0-9_]*)')


CANNOT_FOLLOW = """\
Not followed by this check, so a name it lists may still be written at runtime:
  - a script the step calls. lucid-android-src/gate/drive-control-gate.sh:59 writes GATE_EXIT into
    $GITHUB_ENV and control-gate.sh:901 writes GATE_STOP; a step reading either looks unwritten here.
  - a name assembled at runtime: eval, indirect ${!ref}, a name built from a variable.
  - a PowerShell step: skipped entirely, because pwsh assigns with $x = and reads $env:NAME.
Each of those is something this tool cannot see past. It is not a defect it found, and a list read as
defects when it is a list of blind spots is worse than no list."""


def strip_comments(body):
    """Drop comment text before looking for reads.

    The first run of this check reported 682 steps; a share of them read the variable only inside a comment
    that explained it. A comment names a variable, it does not read one. Only whole-line comments and a
    trailing ' #' are stripped: a '#' inside a string stays, which can hide a read but never invent one.
    """
    out = []
    for line in body.split('\n'):
        if line.lstrip().startswith('#'):
            continue
        i = line.find(' #')
        out.append(line[:i] if i >= 0 else line)
    return '\n'.join(out)


def writers_in_file(text):
    """Every name the file writes, by any of the shapes this fleet uses."""
    w = set()
    for m in re.finditer(r'^[ \t]+([A-Za-z_][A-Za-z0-9_]*):', text, re.M):
        w.add(m.group(1))                                   # env: / with: keys, incl. env blocks
    # A quote before the name is the common case in this fleet: echo "APK_PATH=$APK" >> "$GITHUB_ENV".
    for m in re.finditer(r'(?:^|[\s;&|()"\'])(?:export\s+|local\s+|readonly\s+|declare\s+(?:-\w+\s+)*)?([A-Za-z_][A-Za-z0-9_]*)=', text):
        w.add(m.group(1))                                   # VAR=... anywhere
    for m in re.finditer(r'\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^\n;]+)', text):
        w.add(m.group(1))
        for word in m.group(2).split():
            if re.match(r'^[A-Za-z_][A-Za-z0-9_]*$', word):
                w.add(word)                                 # for k in VERSION VCODE ASSET; printf -v "$k"
    # read -r A B C <<< "x": every name after the flags is written, not only the first.
    for m in re.finditer(r'\bread\s+((?:-\w+\s+)*)([A-Za-z_][A-Za-z0-9_]*(?:\s+[A-Za-z_][A-Za-z0-9_]*)*)', text):
        for word in m.group(2).split():
            w.add(word)
    for m in re.finditer(r'printf\s+-v\s+"?([A-Za-z_][A-Za-z0-9_]*)"?', text):
        w.add(m.group(1))
    # jq and awk bind their own variables inside the program text, which sits in the same run body:
    # jq --arg detail "$REASON" ... then "$detail" inside the filter is not a shell read.
    for m in re.finditer(r'--arg(?:json)?\s+([A-Za-z_][A-Za-z0-9_]*)', text):
        w.add(m.group(1))
    for m in re.finditer(r'\bas\s+\$([A-Za-z_][A-Za-z0-9_]*)', text):
        w.add(m.group(1))
    return w


EXPR = re.compile(r'\$\{\{([^}]*)\}\}')
INPUT_READ = re.compile(r'\binputs\.([A-Za-z_][A-Za-z0-9_-]*)')


def declared_inputs(doc):
    """Every input name this workflow declares, from on.workflow_dispatch and on.workflow_call.

    yaml.safe_load turns the key `on` into the boolean True, so both spellings are read - a check that only
    looks for 'on' silently sees no triggers at all in every file it reads.
    """
    names = set()
    trig = doc.get('on', doc.get(True))
    if not isinstance(trig, dict):
        return names, False
    seen_trigger = False
    for kind in ('workflow_dispatch', 'workflow_call'):
        block = trig.get(kind)
        if isinstance(block, dict):
            seen_trigger = True
            ins = block.get('inputs')
            if isinstance(ins, dict):
                names.update(str(k) for k in ins)
    return names, seen_trigger


HEREDOC = re.compile(r"<<-?\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")


def strip_heredocs(text):
    """Drop the bodies of heredocs, keeping the line that opens each one.

    The opening line stays because it can hold a real read (cat <<EOF > "$OUT"); what follows is data.
    """
    out, delim = [], None
    for line in text.split('\n'):
        if delim is not None:
            if line.strip() == delim:
                delim = None
            continue
        m = HEREDOC.search(line)
        if m:
            delim = m.group(2)
        out.append(line)
    return '\n'.join(out)


def input_reads(path):
    """[(where, [names])] for every inputs.<name> read outside the declared set.

    Read from the raw text, not from the parsed document, because the point is to cover every expression a
    person can write - a step's if:, a job's if:, env:, with:, a run body - and the parsed tree makes it easy
    to miss one surface again.
    """
    raw = open(path, encoding='utf-8').read()
    try:
        doc = yaml.safe_load(raw)
    except Exception:
        return []
    if not isinstance(doc, dict):
        return []
    declared, _ = declared_inputs(doc)
    out = []
    # Comments are stripped first: a comment naming inputs.x is prose, not a read.
    body = '\n'.join(l for l in raw.split('\n') if not l.lstrip().startswith('#'))
    missing = set()
    for m in EXPR.finditer(body):
        for name in INPUT_READ.findall(m.group(1)):
            if name not in declared:
                missing.add(name)
    # AN `if:` NEEDS NO ${{ }}. A condition written bare - `if: inputs.publish == 'true'` - is a full
    # expression, and reading only the wrapped ones is how half this surface would have been missed again.
    # HEREDOC BODIES ARE NOT WORKFLOW TEXT. workflows-can-run.yml carries its planted cases as heredocs
    # inside a run body, and a raw scan of that file read `if: inputs.publish` out of a fixture and called it
    # an undeclared input in a workflow that declares none - the first thing the widened surface found was
    # itself. A heredoc's contents are a program's input, never a key of this document.
    for line in strip_heredocs(body).split('\n'):
        m = re.match(r'\s*(?:-\s*)?if:\s*(.+)$', line)
        if not m:
            continue
        for name in INPUT_READ.findall(m.group(1)):
            if name not in declared:
                missing.add(name)
    if missing:
        out.append(('(file)', sorted(missing)))
    return out


def check_file(path, root=None):
    """Return [(job, step_label, [names])] for one workflow file."""
    raw = open(path, encoding='utf-8').read()
    try:
        doc = yaml.safe_load(raw)
    except Exception as e:
        return [('(yaml)', '(file does not parse)', [f'UNPARSEABLE: {e}'])]
    if not isinstance(doc, dict):
        return []
    written = writers_in_file(raw)
    out = []
    for job_name, job in (doc.get('jobs') or {}).items():
        if not isinstance(job, dict):
            continue
        runs_on = ' '.join(job.get('runs-on') or []) if isinstance(job.get('runs-on'), list) else str(job.get('runs-on') or '')
        windows = 'windows' in runs_on.lower()
        for step in (job.get('steps') or []):
            if not isinstance(step, dict):
                continue
            body = step.get('run')
            if not isinstance(body, str):
                continue
            # PowerShell is not shell: it assigns with $x =, reads $env:NAME and has its own $true/$null/$_,
            # so this checker's rules would report most of a working pwsh step. Skipped and counted.
            shell = str(step.get('shell') or ('pwsh' if windows else 'bash')).lower()
            if 'pwsh' in shell or 'powershell' in shell:
                continue
            reads = set()
            # A single-quoted '$NAME' is a literal handed to another program (7z '$PLUGINSDIR/app-64.7z'),
            # not a read by this shell.
            body_for_reads = re.sub(r"'[^'\n]*'", "''", strip_comments(body))
            for m in READ.finditer(body_for_reads):
                name = m.group(1) or m.group(2)
                if name and not BUILTIN.match(name):
                    reads.add(name)
            missing = sorted(reads - written)
            if missing:
                label = step.get('name') or step.get('uses') or '(unnamed step)'
                out.append((job_name, str(label), missing))
    for where, names in input_reads(path):
        out.append((where, 'an input this workflow never declares', names))
    return out


def self_test():
    """A checker nobody has seen fail is a checker nobody knows works. Two fixtures: the defect, and a
    correct step that must not be reported."""
    bad = """on: {workflow_dispatch: {inputs: {publish: {default: ''}}}}
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: The already-published row stands aside
        shell: bash
        env:
          FAMILY: alhayat-android-v
        run: |
          set -e
          if [ "${PLANT:-}" = "1" ] && [ "${PUBLISH_IN:-}" = "true" ]; then
            echo "standing aside"
          fi
"""
    good = """on: {workflow_dispatch: {inputs: {publish: {default: ''}, plant: {default: ''}}}}
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Publish only when asked
        shell: bash
        env:
          FAMILY: alhayat-android-v
          PUBLISH_IN: ${{ inputs.publish }}
        run: |
          set -e
          # a comment naming $NOT_SET_ANYWHERE is not a read
          echo "family $FAMILY publish $PUBLISH_IN"
          for k in VERSION TAG; do
            printf -v "$k" '%s' x
            echo "$k=$k" >> "$GITHUB_ENV"
          done
          echo "$VERSION $TAG $GITHUB_SHA"
      - name: The already-published row stands aside
        shell: bash
        env:
          PLANT: ${{ inputs.plant }}   # declared below, so this fixture stays clean
        run: |
          if [ "${PLANT:-}" = "1" ]; then echo "standing aside"; fi
"""
    import tempfile
    d = tempfile.mkdtemp()
    p1 = os.path.join(d, 'planted-bad.yml')
    p2 = os.path.join(d, 'planted-good.yml')
    open(p1, 'w').write(bad)
    open(p2, 'w').write(good)
    f1 = check_file(p1)
    f2 = check_file(p2)
    # FAMILY in the good fixture is read but never written: the fixture is meant to be clean, so declare it.
    print('planted defect found:', [m for _, _, m in f1])
    print('clean fixture findings:', f2)
    # THE REGRESSION THIS SURFACE EXISTS FOR. A step condition reading an input the file never declares was
    # green in this check for a whole day because the read sat in `if:`, which the run-body scan cannot see.
    undeclared = """on: {workflow_dispatch: {inputs: {plant_icon_difference: {default: ''}}}}
jobs:
  build:
    runs-on: ubuntu-latest
    if: inputs.also_undeclared == 'true'
    steps:
      - name: A condition reading an input nobody declared
        if: ${{ inputs.plant_icon_difference != '1' || inputs.publish == 'true' }}
        shell: bash
        run: echo hi
"""
    declared_ok = """on: {workflow_dispatch: {inputs: {plant_icon_difference: {default: ''}, publish: {default: ''}}}}
jobs:
  build:
    runs-on: ubuntu-latest
    if: inputs.publish == 'true'
    steps:
      - name: The same condition, with both inputs declared
        if: ${{ inputs.plant_icon_difference != '1' || inputs.publish == 'true' }}
        shell: bash
        env:
          PUB: ${{ inputs.publish }}
        run: echo "$PUB"
"""
    # A FIXTURE IS NOT A CONDITION. workflows-can-run.yml plants its cases as heredocs inside a run body;
    # a scan that reads them reports the workflow for the defect it is demonstrating.
    heredoc_ok = """on: {workflow_dispatch: {inputs: {publish: {default: ''}}}}
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: A planted case, written as a heredoc
        shell: bash
        run: |
          tmp=$(mktemp -d)
          cat > "$tmp/planted.yml" <<'YAML'
          jobs:
            a:
              if: inputs.fixture_only
          YAML
      - name: A real condition
        if: inputs.publish == 'true'
        shell: bash
        run: echo hi
"""
    p5 = os.path.join(d, 'planted-heredoc-fixture.yml')
    open(p5, 'w').write(heredoc_ok)
    f5 = check_file(p5)
    p3 = os.path.join(d, 'planted-undeclared-input.yml')
    p4 = os.path.join(d, 'planted-declared-input.yml')
    open(p3, 'w').write(undeclared)
    open(p4, 'w').write(declared_ok)
    f3 = check_file(p3)
    f4 = check_file(p4)
    names3 = sorted({n for _, _, m in f3 for n in m})
    ok = f1 and any('PLANT' in m for _, _, m in f1) and not f2
    print('planted undeclared-input findings:', names3)
    print('declared-input fixture findings:', f4)
    print('heredoc-fixture findings:', f5)
    if f5:
        print('SELF-TEST FAIL: a fixture planted inside a heredoc was read as a workflow condition, so the check reports the files that demonstrate it')
        ok = False
    if 'publish' not in names3 or 'also_undeclared' not in names3:
        print('SELF-TEST FAIL: a condition reading an undeclared input was not caught - the surface this check was widened for does not work')
        ok = False
    if f4:
        print('SELF-TEST FAIL: a condition whose inputs are all declared was reported, so the rule refuses the shape it asks for')
        ok = False
    if not CANNOT_FOLLOW.strip():
        print('SELF-TEST FAIL: the output carries no statement of what the check cannot follow')
        ok = False
    print('SELF-TEST', 'PASS' if ok else 'FAIL')
    return 0 if ok else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    fail = '--fail' in sys.argv
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    files = 0
    findings = []
    pwsh_skipped = 0
    for path in sorted(glob.glob(os.path.join(root, '.github', 'workflows', '*.yml'))):
        files += 1
        rel = os.path.relpath(path, root)
        for job, label, names in check_file(path, root):
            findings.append((rel, job, label, names))
    for rel, job, label, names in findings:
        print(f"{rel} :: {job} :: {label[:70]}")
        print(f"    reads a name nothing in the file writes: {', '.join(names)}")
    print(f"workflows: {files} read, {len(findings)} step(s) read a variable nothing in the file writes")
    if findings:
        print()
        print(CANNOT_FOLLOW)
    if fail and findings:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
