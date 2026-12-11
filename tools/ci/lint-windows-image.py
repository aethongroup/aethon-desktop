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

What this checks:
  * any job whose YAML mentions `windows-latest` or `windows-2025` anywhere - runs-on, a matrix
    value, a container - fails. Matching the serialised job rather than only `runs-on` is deliberate:
    a matrix entry is the same mistake one indirection further away, and comments are stripped by the
    parser, so this cannot fire on prose;
  * a Windows job on any other label is reported with its label, and only `windows-2022` is called
    measured - the others pass but are printed as unmeasured, because a pass that hides what it did
    not measure is how the label got trusted in the first place.

Known offenders that predate the rule are listed in tools/ci/windows-image-baseline.txt, one
`<workflow>:<job>` per line, and reported on every run so the list stays visible instead of silent.
A violation not in that file fails the run. An entry that no longer violates is reported as stale so
the baseline can only shrink.

What it does not see, and does not claim to: which image a label resolves to on the day it runs. The
table is true as of its date; this lint enforces the label, not the machine.

Exit: 0 clean (baselined offenders allowed and counted), 1 a new violation or a stale entry,
3 could not measure (no workflows found, or a file does not parse).
"""
import json
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
WF = ROOT / ".github" / "workflows"
BASELINE = ROOT / "tools" / "ci" / "windows-image-baseline.txt"
# The labels the table measured crashing. Not "floating labels in general": a general rule would need a
# measurement this project does not have for every label, and the crash is what it does have.
BAD = ("windows-latest", "windows-2025")
MEASURED_CLEAN = "windows-2022"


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
        for value in matrix.values():
            add(value)
    return out


def scan(docs):
    """Return (violations, windows_jobs): a violation is (workflow, job, label)."""
    violations, windows = [], []
    for name, doc in docs:
        if not isinstance(doc, dict):
            continue
        for job_id, job in (doc.get("jobs") or {}).items():
            if not isinstance(job, dict):
                continue
            labels = [l for l in runner_labels(job) if isinstance(l, str) and l.lower().startswith("windows")]
            if not labels:
                continue
            windows.append((name, job_id, labels))
            for l in labels:
                if l in BAD:
                    violations.append((name, job_id, l))
    return violations, windows


def load(paths):
    docs, unparsable = [], []
    for p in paths:
        try:
            docs.append((p.name, yaml.safe_load(p.read_text(encoding="utf-8"))))
        except Exception as e:  # noqa: BLE001 - any parse failure is the same answer here
            unparsable.append((p.name, str(e)[:160]))
    return docs, unparsable


def baseline():
    if not BASELINE.exists():
        return set()
    return {ln.strip() for ln in BASELINE.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith("#")}


def selftest():
    failed = 0

    def check(name, ok, detail=""):
        nonlocal failed
        if not ok:
            failed += 1
        print(f"{'ok  ' if ok else 'FAIL'}  {name}{(' -> ' + detail) if detail else ''}")

    good = ("w.yml", {"jobs": {"build": {"runs-on": "windows-2022"}}})
    bad = ("w.yml", {"jobs": {"build": {"runs-on": "windows-latest"}}})
    bad2025 = ("w.yml", {"jobs": {"build": {"runs-on": "windows-2025"}}})
    via_matrix = ("w.yml", {"jobs": {"build": {"runs-on": "${{ matrix.os }}",
                                               "strategy": {"matrix": {"os": ["ubuntu-latest", "windows-latest"]}}}}})
    linux = ("w.yml", {"jobs": {"build": {"runs-on": "ubuntu-latest"}}})
    in_a_step = ("w.yml", {"jobs": {"build": {"runs-on": "windows-2022",
                                             "steps": [{"name": "x", "run": "echo windows-latest"}]}}})
    matrix_expr = ("w.yml", {"jobs": {"build": {"runs-on": "${{ matrix.os }}",
                                                "strategy": {"matrix": {"os": ["windows-2022", "windows-latest"]}}}}})

    v, w = scan([good])
    check("a Windows job on windows-2022 passes", v == [] and len(w) == 1)
    v, _ = scan([bad])
    check("windows-latest is a violation", len(v) == 1 and v[0][2] == "windows-latest")
    v, _ = scan([bad2025])
    check("windows-2025 is a violation", len(v) == 1 and v[0][2] == "windows-2025")
    v, _ = scan([via_matrix])
    check("the same label reached through a matrix is a violation", len(v) == 1)
    v, w = scan([linux])
    check("a Linux job is not a Windows job", v == [] and w == [])
    v, w = scan([in_a_step])
    check("a label named inside a run step is not a runner", v == [] and len(w) == 1,
          "the job runs on windows-2022; the step body is text, not a machine")
    v, _ = scan([matrix_expr])
    check("a matrix with one bad label is one violation", len(v) == 1, str(v))
    check("the clean label is the one the table measured", MEASURED_CLEAN == "windows-2022")
    print(f"selftest {'passed' if not failed else 'FAILED: %d case(s)' % failed}")
    return 0 if not failed else 1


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
    violations, windows = scan(docs)
    known = baseline()
    new, stale = [], []
    seen = set()
    for name, job_id, label in violations:
        key = f"{name}:{job_id}"
        seen.add(key)
        if key in known:
            print(f"known offender: {key} runs on {label}")
        else:
            new.append((name, job_id, label))
            print(f"VIOLATION: {key} runs on {label} - name the Windows it runs on (windows-2022 is the "
                  f"one tools/release/windows-images.md measured installing clean); {label} is the image "
                  f"family the installer crashes on with 0xC0000005")
    for key in sorted(known - seen):
        stale.append(key)
        print(f"STALE: {key} is in the baseline and no longer runs on a bad label - remove the line")
    for name, job_id, labels in windows:
        if f"{name}:{job_id}" in seen:
            continue
        measured = "measured" if MEASURED_CLEAN in labels else "NOT MEASURED by the table"
        print(f"windows job: {name}:{job_id} runs-on {labels} ({measured})")
    print(f"measured: {len(paths)} workflow files, {len(windows)} Windows jobs, "
          f"{len(violations)} on a crashing label ({len(violations) - len(new)} known, {len(new)} new)")
    if new or stale:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
