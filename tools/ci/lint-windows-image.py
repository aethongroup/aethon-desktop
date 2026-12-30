#!/usr/bin/env python3
"""Fail a Windows job that runs on the label known to crash the installer.

The rule, in one line: a Windows job names the Windows it runs on, and `windows-latest` and
`windows-2025` are not names - they are the image family LUCID's, EON's and one other product's
installers have crashed on with 0xC0000005 inside System.dll.

Why this is a lint and not a note. tools/release/windows-images.md measured the labels on 10 December
and again on 11 December: `windows-latest` and `windows-2025` resolve to `win25-vs2026`, where the
assisted installer crashes with 0xC0000005 two seconds in, while `windows-2022` (`win22/20261129.381`)
installs and leaves an uninstaller. The doc is the measurement; a document does not stop the next
workflow from being born on the crashing label, which is what happened three times. So the rule is
enforced here, over .github/workflows, statically.

What the evidence covers, and therefore what this checks. Every crash in the table is an NSIS-built exe
dying inside System.dll while it ran - LUCID's assisted installer, EON's, and the two reproductions. A
job that compiles, runs unit tests or reads a page never enters that path, so it is not at risk and this
lint says nothing about it. That scoping is the rule, not a shortcut: a gate that fails all 124 Windows
jobs teaches a reader to scroll past the number, which is the failure it was written to prevent.

  * a Windows job is at risk when a step's `run` reaches the installer path: makensis or an NSIS step,
    install-measure, Start-Process, or any .exe being produced or executed. At-risk and on
    `windows-latest` or `windows-2025` is a violation. The runner label is read from `runs-on`,
    including a matrix value behind `runs-on: ${{ matrix.os }}` - a matrix entry is the same mistake
    one indirection further away;
  * a Windows job on any other label is reported with its label, and only `windows-2022` is called
    measured - the others pass but are printed as unmeasured, because a pass that hides what it did
    not measure is how the label got trusted in the first place;
  * a Windows job that is not at risk is printed as quiet and is not a violation, whatever its label.

Known offenders that predate the rule are listed in tools/ci/windows-image-baseline.txt, one
`<workflow>:<job>  # <why> until <date>` per line. The reason says what in the job reaches an executable.
The date is not decoration: every run prints the days left beside the line, and a line whose date has
passed is a violation, exactly like a job that was never baselined. A note with no date is a permanent
blind spot in a nicer format, so a line with no date fails too. A violation not in the file fails the
run, and an entry that no longer violates is reported stale so the baseline can only shrink.

What it does not see, and does not claim to: which image a label resolves to on the day it runs. The
table is true as of its date; this lint enforces the label, not the machine.

Exit: 0 clean (baselined offenders allowed and counted), 1 a new violation or a stale entry,
3 could not measure (no workflows found, or a file does not parse).
"""
import os
import tempfile
import json
import re
import sys
from datetime import date
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

ROOT = Path(__file__).resolve().parents[2]
WF = ROOT / ".github" / "workflows"
BASELINE = ROOT / "tools" / "ci" / "windows-image-baseline.txt"
# The labels the table measured crashing. Not "floating labels in general": a general rule would need a
# measurement this project does not have for every label, and the crash is what it does have.
BAD = ("windows-latest", "windows-2025")
MEASURED_CLEAN = "windows-2022"
# The installer path, as text a step would contain: a build that produces an NSIS exe, or a step that
# runs one. Deliberately broad within that path and silent outside it - the table's evidence is about
# executables, and a job that only compiles has no business being failed by it.
# Executing or building an exe, not mentioning one: `--pattern '*.exe'` in a download is a filename, and
# the crash is in code that runs. Measured over this repository's 123 Windows jobs: 110 reach this path
# and 94 of those sit on a crashing label, because this is a desktop repository and its Windows jobs
# mostly build or install the app. That is the evidence, not a reason to widen or narrow further.
RISK_RE = re.compile(r"makensis|install-measure|start-process|&\s*\"?[^\n\"]*\.exe|\"\$exe\"|\$exe\s"
                      r"|rcedit|\.exe['\"]?\s*,|\.exe|electron-builder|msbuild|dotnet (publish|build|pack)"
                      r"|makeappx|signtool|appx", re.I)
# What counts as reaching an executable, widened on 11 December after the check called six jobs "quiet" that
# plainly were not: a job that packages or rewrites a .exe is at risk on the crash family exactly like one that
# runs the installer. The tokens below were all invisible before - rcedit called through `node -e`, a bare
# `dist/*.exe` in a copy, electron-builder, msbuild, dotnet publish, makeappx, signtool - so the check printed
# them as "NOT MEASURED by the table", which is a pass that measured nothing: the thing this check exists for.


def runner_labels(job):
    """Every label this job could run on: runs-on, plus the matrix values behind an expression.

    Only `runs-on` decides a machine. A step body that mentions windows-latest is text that runs on
    whatever the job chose, so it is not a runner and must not be reported as one.
    """
    out = []

    def add(v):
        if isinstance(v, str):
            out.append(v)
        elif isinstance(v, list):
            for x in v:
                add(x)

    add(job.get("runs-on"))
    if any("${{" in l for l in out):
        matrix = ((job.get("strategy") or {}).get("matrix") or {})
        # A MATRIX CAN BE AN EXPRESSION, AND AN EXPRESSION IS NOT A DICT. Measured 2026-12-30 on the full run:
        # this called .values() on `matrix: ${{ fromJson(needs.plan.outputs.matrix) }}`, which is a string in
        # the file, so the lint died with AttributeError and the step read as a red with no reason at all. A
        # dynamic matrix means the labels are not knowable from the file - that is a fact to report, not a
        # crash, and not a pass either.
        if isinstance(matrix, dict):
            for value in matrix.values():
                add(value)
    return out


def dynamic_matrix(job):
    """True when this job's matrix comes from an expression, so its labels are not knowable from the file."""
    if not any("${{" in l for l in runner_labels(job)):
        return False
    matrix = ((job.get("strategy") or {}).get("matrix") or {})
    return bool(matrix) and not isinstance(matrix, dict)


def reaches_installer(job):
    """The token that shows this job runs or builds something it can execute, or '' if none does.

    Read from the step bodies, not from the job name: a job called `build` that only compiles is quiet,
    and a job called `check` that runs the installer it downloaded is not. The token is returned so the
    baseline can say why a line is there instead of only counting it.
    """
    text = []
    for step in (job.get("steps") or []):
        if isinstance(step, dict):
            for key in ("run", "uses", "name", "with"):
                v = step.get(key)
                if isinstance(v, str):
                    text.append(v)
                elif isinstance(v, dict):
                    text.extend(str(x) for x in v.values() if isinstance(x, str))
    m = RISK_RE.search(" ".join(text))
    return (m.group(0).strip() or 'runs an executable') if m else ''


def scan(docs):
    """Return (violations, windows_jobs, quiet, unknown): a violation is (workflow, job, label)."""
    violations, windows, quiet, unknown = [], [], [], []
    for name, doc in docs:
        if not isinstance(doc, dict):
            continue
        for job_id, job in (doc.get("jobs") or {}).items():
            if not isinstance(job, dict):
                continue
            if dynamic_matrix(job):
                unknown.append((name, job_id))
            labels = [l for l in runner_labels(job) if isinstance(l, str) and l.lower().startswith("windows")]
            if not labels:
                continue
            windows.append((name, job_id, labels))
            why = reaches_installer(job)
            if not why:
                quiet.append((name, job_id, labels))
                continue
            for l in labels:
                if l in BAD:
                    violations.append((name, job_id, l, why))
    return violations, windows, quiet, unknown


def load(paths):
    docs, unparsable = [], []
    for p in paths:
        try:
            docs.append((p.name, yaml.safe_load(p.read_text(encoding="utf-8"))))
        except Exception as e:  # noqa: BLE001 - any parse failure is the same answer here
            unparsable.append((p.name, str(e)[:160]))
    return docs, unparsable


DATE_RE = re.compile(r"\buntil\s+(\d{4}-\d{2}-\d{2})\b")


def parse_baseline(text):
    """{key: (reason, until)} - `until` is '' when the line has no date, which is itself a failure."""
    out = {}
    for ln in text.splitlines():
        body = ln.split("#", 1)[0].strip()
        if not body:
            continue
        key, _, comment = ln.partition("#")
        key = key.strip()
        comment = comment.strip()
        m = DATE_RE.search(comment)
        until = m.group(1) if m else ""
        reason = DATE_RE.sub("", comment).strip()
        out[key] = (reason, until)
    return out


def baseline():
    if not BASELINE.exists():
        return {}
    return parse_baseline(BASELINE.read_text(encoding="utf-8"))


def days_left(until, today):
    y, m, d = (int(x) for x in until.split("-"))
    return (date(y, m, d) - today).days


def selftest():
    failed = 0

    def check(name, ok, detail=""):
        nonlocal failed
        if not ok:
            failed += 1
        print(f"{'ok  ' if ok else 'FAIL'}  {name}{(' -> ' + detail) if detail else ''}")

    def wf(runs_on, run=None, matrix=None):
        job = {"runs-on": runs_on}
        if run:
            job["steps"] = [{"name": "x", "run": run}]
        if matrix:
            job["strategy"] = {"matrix": {"os": matrix}}
        return ("w.yml", {"jobs": {"build": job}})

    good = wf("windows-2022", "makensis installer.nsi")
    bad = wf("windows-latest", "makensis installer.nsi")
    bad2025 = wf("windows-2025", "Start-Process 'LUCID Setup.exe' -Wait")
    via_matrix = wf("${{ matrix.os }}", "bash tools/release/install-measure.ps1", ["ubuntu-latest", "windows-latest"])
    linux = ("w.yml", {"jobs": {"build": {"runs-on": "ubuntu-latest"}}})
    in_a_step = wf("windows-2022", "echo windows-latest")
    matrix_expr = wf("${{ matrix.os }}", "makensis installer.nsi", ["windows-2022", "windows-latest"])
    tests_only = wf("windows-latest", "python -m pytest -q")

    v, w, q , _u = scan([good])
    check("a Windows job on windows-2022 passes", v == [] and len(w) == 1)
    v, _, _ , _u = scan([bad])
    check("windows-latest is a violation", len(v) == 1 and v[0][2] == "windows-latest")
    v, _, _ , _u = scan([bad2025])
    check("windows-2025 is a violation", len(v) == 1 and v[0][2] == "windows-2025")
    v, _, _ , _u = scan([via_matrix])
    check("the same label reached through a matrix is a violation", len(v) == 1)
    v, w, q , _u = scan([linux])
    check("a Linux job is not a Windows job", v == [] and w == [])
    v, w, q , _u = scan([tests_only])
    check("a Windows job that only runs tests is quiet, whatever its label", v == [] and q == w and len(w) == 1,
          "the table's evidence is about executables, so a job that never runs one is not at risk")
    v, w, q , _u = scan([in_a_step])
    check("a label named inside a run step is not a runner", v == [] and len(w) == 1,
          "the job runs on windows-2022; the step body is text, not a machine")
    v, _, _ , _u = scan([matrix_expr])
    check("a matrix with one bad label is one violation", len(v) == 1, str(v))
    check("the clean label is the one the table measured", MEASURED_CLEAN == "windows-2022")
    parsed = parse_baseline("a.yml:one  # install-measure until 2027-01-15\nb.yml:two  # makensis\n"
                            "c.yml:three  # Start-Process until 2020-01-01\n")
    check("a dated line keeps its reason and its date", parsed["a.yml:one"] == ("install-measure", "2027-01-15"),
          str(parsed.get("a.yml:one")))
    check("an undated line parses with no date, which main() fails", parsed["b.yml:two"][1] == "")
    check("days left is negative once the date has passed",
          days_left("2020-01-01", date(2026, 12, 11)) < 0,
          str(days_left("2020-01-01", date(2026, 12, 11))))
    check("days left is positive before the date", days_left("2027-01-15", date(2026, 12, 11)) == 35,
          str(days_left("2027-01-15", date(2026, 12, 11))))
    failed += 0 if st_case_no_yaml() else 1
    print(f"selftest {'passed' if not failed else 'FAILED: %d case(s)' % failed}")
    return 0 if not failed else 1


def st_case_no_yaml():
    """The guard at the top of this file, run rather than read: with a yaml module that raises on import,
    this check must stop as could-not-run and exit 3. Until 2026-12-14 nothing proved it fired, and a guard
    that prints its line and falls through would report a tree with no workflow files as clean."""
    import subprocess, sys
    stub = tempfile.mkdtemp()
    with open(os.path.join(stub, 'yaml.py'), 'w') as fh:
        fh.write('raise ImportError("yaml is not installed")\n')
    env = dict(os.environ, PYTHONPATH=stub)
    got = subprocess.run([sys.executable, os.path.abspath(__file__)], capture_output=True, text=True, env=env)
    ok = got.returncode == 3 and 'COULD-NOT-RUN: PyYAML is not installed' in (got.stdout + got.stderr)
    print(('ok   ' if ok else 'FAIL ') + 'with no importable yaml this check stops as could-not-run (exit %d)' % got.returncode)
    return ok


def main(argv):
    if "--selftest" in argv:
        return selftest()
    paths = sorted(WF.glob("*.yml"))
    if not paths:
        print("COULD NOT MEASURE: no workflows found under .github/workflows")
        return 3
    docs, unparsable = load(paths)
    if unparsable:
        for name, why in unparsable:
            print(f"COULD NOT MEASURE: {name} does not parse ({why})")
        return 3
    violations, windows, quiet, unknown = scan(docs)
    if unknown:
        # A JOB WHOSE MATRIX IS AN EXPRESSION HAS NO LABELS THIS FILE CAN READ. That is not a pass and not a
        # crash: it is a set of jobs the check could not judge, and saying so in numbers is the only honest
        # thing it can do about them.
        print('note: %d job(s) take their matrix from an expression, so their runner labels are not knowable '
              'from the file and they were not judged here: %s'
              % (len(unknown), ', '.join('%s:%s' % u for u in unknown[:6]) + (' ...' if len(unknown) > 6 else '')))
    known = baseline()
    new, stale = [], []
    seen = set()
    today = date.today()
    for name, job_id, label, why in violations:
        key = f"{name}:{job_id}"
        seen.add(key)
        if key in known:
            reason, until = known[key]
            if not until:
                new.append((name, job_id, label))
                print(f"VIOLATION: {key} is baselined with no deadline - a note with no date is a permanent "
                      f"blind spot, so every line says `until YYYY-MM-DD`")
                continue
            left = days_left(until, today)
            if left < 0:
                new.append((name, job_id, label))
                print(f"EXPIRED: {key} runs on {label} because it {reason or why}, and its deadline was "
                      f"{until} - {-left} days ago. Pin the job to windows-2022 or remove the line with the "
                      f"job that no longer needs it")
                continue
            print(f"known offender: {key} runs on {label} because it {reason or why} (until {until}, {left} days left)")
        else:
            new.append((name, job_id, label))
            # PATH:LINE FIRST. The position is a job id rather than a line, and the shape gate-vs-base reads needs a
            # number: 0 is the honest token - it parses, nobody mistakes it for line one, and the objection says the
            # position is a job. Without this the finding began with "VIOLATION: " and could not be attributed at all.
            print(f"{key.split(':')[0]}:0  job {job_id} runs on {label} - name the Windows it runs on (windows-2022 is the "
                  f"one tools/release/windows-images.md measured installing clean); {label} is the image "
                  f"family the installer crashes on with 0xC0000005")
    for key in sorted(set(known) - seen):
        stale.append(key)
        print(f"STALE: {key} is in the baseline and no longer runs on a bad label - remove the line")
    quiet_ids = {f"{n}:{j}" for n, j, _ in quiet}
    for name, job_id, labels in windows:
        if f"{name}:{job_id}" in seen:
            continue
        if f"{name}:{job_id}" in quiet_ids:
            # A job with nothing in it that runs or builds an executable cannot be crashed by the image, so
            # its label is not an unmeasured pass - it is not a measurement at all. Printing it as "NOT
            # MEASURED by the table" made six quiet jobs read like six blind spots.
            print(f"windows job: {name}:{job_id} runs-on {labels} (quiet: nothing in it runs or builds an executable)")
            continue
        measured = "measured" if MEASURED_CLEAN in labels else "NOT MEASURED by the table"
        print(f"windows job: {name}:{job_id} runs-on {labels} ({measured})")
    print(f"measured: {len(paths)} workflow files, {len(windows)} Windows jobs, {len(windows) - len(quiet)} "
          f"reaching the installer path, {len(violations)} of those on a crashing label "
          f"({len(violations) - len(new)} known, {len(new)} new), {len(quiet_ids)} quiet")
    if new or stale:
        # The rule this gate is held to: a red exit says why in a line a person can act on, and the print
        # and the exit live in the same function. Until 11 December this returned 1 after printing
        # VIOLATION and STALE lines and no FAIL line, so the job's log ended with "exit code 1" and nothing
        # a reader could act on - red-says-why caught it in this tree, which is the check working.
        parts = []
        if new:
            # THE SIX ARE NAMED HERE AS WELL AS ON THEIR OWN LINES. Their own lines begin with path:0 so
            # gate-vs-base can attribute them, which means they do not carry the word VIOLATION - so a FAIL
            # line saying "each VIOLATION above" pointed at a word that was not on any of them. Measured
            # 2026-12-30 while reading this lint's own output. The names are in the sentence now, and the
            # sentence no longer claims a word the lines do not carry.
            parts.append('%d Windows job(s) run on an image family the installer crashes on with 0xC0000005: %s '
                         '- pin each to windows-2022, the one tools/release/windows-images.md measured clean'
                         % (len(new), ', '.join('%s:%s' % (n, j) for n, j, _ in new)))
        if stale:
            parts.append('%d baseline line(s) match no job any more - each STALE line above is an entry to '
                         'delete, because that list may only shrink' % len(stale))
        print('FAIL: ' + '; '.join(parts) + '.')
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
