#!/usr/bin/env python3
"""A step whose body is bash must say so, or a Windows runner runs it under PowerShell.

WHY
---
On a Windows runner the default shell for a `run:` step is PowerShell. A body written for bash therefore
arrives at PowerShell verbatim: `set -e` becomes Set-Variable with no argument and the step dies on its first
line with "Missing an argument for parameter 'Exclude'". The step shows as failed in the log, but when it is a
gate that has not yet run, nobody notices until it happens to block a cut - which is what happened to the icon
gate in desktop-release.yml on 11 December: three releases (Al-Hayat, Nur, ORION) failed on a check that had
never read an icon on Windows since it landed in d17be66c.

A gate that cannot start is worse than a gate that fails, because the step list shows a name and the log shows
an error nobody is reading.

WHAT THIS CHECKS
----------------
For every workflow job that can run on Windows, every step with a `run:` body that looks like bash - it starts
with a shebang, or with `set -e`, or it contains a construct that only means something in a shell that is not
PowerShell (`[[`, `$(`, `${VAR`, `test -f`, `export `) - must declare a shell that is not PowerShell.

A step that declares `shell: bash` is fine wherever it runs. A step with no shell on a Linux or macOS job is
left alone: the default there is bash, and changing it would be churn.

EXIT CODES (house rule)
-----------------------
0 nothing to fix; 1 at least one step would run under PowerShell with a bash body (named, file and step);
3 could not measure - a workflow file would not parse.
"""
import json
import os
import re
import sys

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD NOT MEASURE: no yaml module, so no workflow was read")
    sys.exit(3)

BASH_TELLS = (
    re.compile(r"^#!"),
    re.compile(r"^\s*set -e"),
    re.compile(r"\[\[ "),
    re.compile(r"\$\("),
    re.compile(r"\$\{[A-Za-z_]"),
    re.compile(r"^\s*test -[fdex]"),
    re.compile(r"^\s*export "),
    re.compile(r"\|\| \{"),
)


def can_run_on_windows(job):
    runs = job.get("runs-on")
    if isinstance(runs, str) and "windows" in runs.lower():
        return True
    if isinstance(runs, list) and any("windows" in str(r).lower() for r in runs):
        return True
    matrix = (job.get("strategy") or {}).get("matrix") or {}
    for value in matrix.values():
        if isinstance(value, list):
            for item in value:
                if isinstance(item, dict):
                    if any("windows" in str(v).lower() for v in item.values()):
                        return True
                elif "windows" in str(item).lower():
                    return True
    return False


# PowerShell shares `$(...)` and `${VAR}` with bash, and those two tells are most of what this lint
# used to fire on: the FERRY Windows install check was reported five times for bash bodies that are
# PowerShell from their first line to their last, while the workflow itself ran green. A body that
# names a PowerShell-only command or variable is PowerShell, and no bash body does.
POWERSHELL_TELLS = (
    re.compile(r"\$ErrorActionPreference"),
    re.compile(r"\bWrite-Host\b"),
    re.compile(r"\bStart-Process\b"),
    re.compile(r"\bGet-ChildItem\b"),
    re.compile(r"\bGet-FileHash\b"),
    re.compile(r"\bInvoke-RestMethod\b"),
    re.compile(r"\bJoin-Path\b"),
    re.compile(r"^\s*param\s*\(", re.M),
    re.compile(r"^\s*function\s+[A-Za-z-]+\s*\(", re.M),
)


def looks_like_bash(body):
    body = body or ""
    if any(tell.search(body) for tell in POWERSHELL_TELLS):
        return False
    return any(tell.search(body) for tell in BASH_TELLS)


def default_shell(doc, job):
    """The shell a step inherits, from the workflow's or the job's defaults.run.shell."""
    for owner in (job, doc):
        run = ((owner.get("defaults") or {}).get("run") or {})
        shell = run.get("shell")
        if shell:
            return str(shell)
    return None


def sweep(paths):
    findings = []
    swept = 0
    for path in paths:
        with open(path, encoding="utf-8") as handle:
            try:
                doc = yaml.safe_load(handle)
            except Exception as exc:  # noqa: BLE001 - a file that will not parse is unmeasurable
                print(f"COULD NOT MEASURE: {path}: {exc}")
                return None, None
        if not isinstance(doc, dict) or not isinstance(doc.get("jobs"), dict):
            continue
        for job_name, job in doc["jobs"].items():
            if not isinstance(job, dict):
                continue
            if not can_run_on_windows(job):
                continue
            for step in job.get("steps") or []:
                if not isinstance(step, dict) or "run" not in step:
                    continue
                swept += 1
                shell = step.get("shell")
                if shell:
                    continue
                inherited = default_shell(doc, job)
                if inherited and not re.search(r"pwsh|powershell", inherited, re.I):
                    # the job already runs its steps in a shell that is not PowerShell
                    continue
                body = str(step.get("run") or "")
                if looks_like_bash(body):
                    findings.append((path, job_name, step.get("name") or "(unnamed step)"))
    return swept, findings


def main():
    if "--self-test" in sys.argv:
        # A planted case: a bash body under a Windows matrix with no shell, which must be found.
        import tempfile

        planted = {
            "jobs": {
                "win": {
                    "runs-on": "${{ matrix.os }}",
                    "strategy": {"matrix": {"os": ["windows-latest", "ubuntu-latest"]}},
                    "steps": [
                        {"name": "planted bash gate", "run": "set -e\nnode tools/release/icon-gate.mjs\n"},
                        {"name": "declared bash", "shell": "bash", "run": "set -e\necho ok\n"},
                        {"name": "pwsh on purpose", "shell": "pwsh", "run": "Write-Host ok\n"},
                    ],
                },
                "linux": {
                    "runs-on": "ubuntu-latest",
                    "steps": [{"name": "linux bash", "run": "set -e\necho ok\n"}],
                },
            }
        }
        with tempfile.NamedTemporaryFile("w", suffix=".yml", delete=False) as handle:
            yaml.safe_dump(planted, handle)
            tmp = handle.name
        swept, findings = sweep([tmp])
        os.unlink(tmp)
        if swept != 3:
            print(f"self-test FAIL: swept {swept} steps, expected 3 (every run step in the Windows job)")
            return 1
        if len(findings) != 1 or findings[0][2] != "planted bash gate":
            print(f"self-test FAIL: findings {findings}, expected exactly the planted step")
            return 1
        # And the other direction: with the shell declared there is nothing to report.
        # The other false positive: a PowerShell body under a Windows job, full of `$(...)`,
        # which is not a bash body and must not be reported.
        planted["jobs"]["win"]["steps"][0].pop("shell", None)
        planted["jobs"]["win"]["steps"].append({
            "name": "planted pwsh body",
            "run": "Write-Host \"$(Get-Date) starting\"\n$ErrorActionPreference = 'Stop'\n",
        })
        with tempfile.NamedTemporaryFile("w", suffix=".yml", delete=False) as handle:
            yaml.safe_dump(planted, handle)
            tmp = handle.name
        _, findings_ps = sweep([tmp])
        os.unlink(tmp)
        if [f for f in findings_ps if f[2] == "planted pwsh body"]:
            print(f"self-test FAIL: a PowerShell body was reported as bash: {findings_ps}")
            return 1
        planted["jobs"]["win"]["steps"].pop()
        # And a job whose own defaults are bash needs no per-step declaration either.
        planted["jobs"]["bashy"] = {
            "runs-on": "windows-latest",
            "defaults": {"run": {"shell": "bash"}},
            "steps": [{"name": "inherited bash", "run": "set -e\necho ok\n"}],
        }
        with tempfile.NamedTemporaryFile("w", suffix=".yml", delete=False) as handle:
            yaml.safe_dump(planted, handle)
            tmp = handle.name
        _, findings_inherit = sweep([tmp])
        os.unlink(tmp)
        if [f for f in findings_inherit if f[2] == "inherited bash"]:
            print(f"self-test FAIL: a job that defaults to bash still reported {findings_inherit}")
            return 1
        planted["jobs"].pop("bashy")
        planted["jobs"]["win"]["steps"][0]["shell"] = "bash"
        with tempfile.NamedTemporaryFile("w", suffix=".yml", delete=False) as handle:
            yaml.safe_dump(planted, handle)
            tmp = handle.name
        _, findings2 = sweep([tmp])
        os.unlink(tmp)
        if findings2:
            print(f"self-test FAIL: a declared shell still reported {findings2}")
            return 1
        print("self-test PASS: the planted bash body under Windows was found, and the declared one was not")
        return 0

    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".github", "workflows")
    paths = sorted(
        os.path.join(root, name) for name in os.listdir(root) if name.endswith((".yml", ".yaml"))
    )
    swept, findings = sweep(paths)
    if swept is None:
        return 3
    print(f"shell-declarations: swept {swept} run steps in {len(paths)} workflow file(s) that can run on Windows")
    if not findings:
        print("every bash body on a Windows-capable job declares its shell")
        return 0
    for path, job_name, step_name in findings:
        print(f"FAIL: {os.path.relpath(path)} job '{job_name}' step '{step_name}' has a bash body and no shell, so a Windows runner runs it under PowerShell")
    print(f"FAIL: {len(findings)} step(s) would not run as written on Windows")
    return 1


if __name__ == "__main__":
    sys.exit(main())
