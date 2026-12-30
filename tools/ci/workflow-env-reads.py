#!/usr/bin/env python3
"""A variable a workflow step reads that nothing in the file ever writes.

WHY THIS EXISTS. On 2026-12-30 a guard was written, reviewed and pushed that read ${PLANT:-} and
${PUBLISH_IN:-} in a step where neither was set anywhere in the file: the branch could never fire, so the
guard that was meant to let a proof run past the already-published row was a comment with syntax. The
workflow parsed, the YAML lint passed, the step's own fixture passed, and only reading it again found it.
A branch keyed on a variable nothing writes is invisible to every other check in this tree.

WHAT IT CHECKS. For every step's run body, every ${VAR} / $VAR it reads must be written somewhere the step
can plausibly see it: declared as a key in any env: block in the file, assigned anywhere in the file
(VAR=..., export/local/readonly VAR, read VAR, printf -v VAR), named in a `for NAME in ...` list, or
published to $GITHUB_ENV. A read whose name appears nowhere in the file as a writer is a finding.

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
    good = """on: {workflow_dispatch: {inputs: {publish: {default: ''}}}}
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
          PLANT: ${{ inputs.plant }}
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
    ok = f1 and any('PLANT' in m for _, _, m in f1) and not f2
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
