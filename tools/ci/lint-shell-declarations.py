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
    if not isinstance(matrix, dict):
        # An expression (`${{ fromJSON(needs.plan.outputs.matrix) }}`) cannot be read statically, and this
        # function only runs on the offline workflow text. Measured 2026-12-19 on run 50458773199: the two
        # jobs that use that form made this line raise AttributeError, so the whole gate died with a
        # traceback and measured nothing - install-probe-win.yml and token-reach-probe.yml.
        # The reading is the conservative one: a job whose OS set cannot be read is treated as able to run
        # on Windows, because missing a Windows job is the failure this gate exists to prevent, and the
        # cost of the other direction is a step that declares `shell: bash` and did not need to.
        return True
    for value in matrix.values():
        if isinstance(value, list):
            for item in value:
                if isinstance(item, dict):
                    if any("windows" in str(v).lower() for v in item.values()):
                        return True
                elif "windows" in str(item).lower():
                    return True
    return False


def looks_like_bash(body):
    return any(tell.search(body or "") for tell in BASH_TELLS)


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
                body = str(step.get("run") or "")
                if looks_like_bash(body):
                    findings.append((path, job_name, step.get("name") or "(unnamed step)"))
    return swept, findings


def main():
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if "--self-test" in sys.argv or "--selftest" in sys.argv:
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
        # PATH:LINE FIRST. The position this gate knows is the step, not a line, so 0 is the honest token and the job and
        # step move into the objection - printed as "FAIL: " + path nothing could attribute the finding.
        print(f"{os.path.relpath(path)}:0  job '{job_name}' step '{step_name}' has a bash body and no shell, so a Windows runner runs it under PowerShell")
    print(f"FAIL: {len(findings)} step(s) would not run as written on Windows")
    return 1


if __name__ == "__main__":
    sys.exit(main())
