#!/usr/bin/env python3
"""A recorded verdict needs a reader in the same run, and a gate that records must not run alone.

WHY THIS EXISTS. On 2026-12-29 a patch moved the decision out of two gate jobs: each gate now writes its word
into an artifact (ev/verdict.txt, uploaded as verdict-<label>-unblock-mac / -win) and exits 0, and the job that
reads verdict-* lives in proof-sweep.yml. Dispatched on its own, a gate uploads a verdict into a run whose only
reader is not in it. Measured that afternoon: run 52533114000 was COMPLETED SUCCESS while its own artifact said
"FAIL: refused on: signature gatekeeper notarization". A green job carrying a FAIL artifact is worse than the
red it replaced, because the red at least told the truth.

A THIRD CORRECT SHAPE, found while fixing the two workflows this rule first reded on, and worth keeping
because the next person will meet it: an upload whose own `if:` names the caller records only when this workflow
is CALLED, so a direct dispatch records nothing at all and needs no refusal. hygiene-checks.yml does exactly that
with its four gate-rules receipts. The rule sees it (case "an upload limited to a called run needs no refusal");
without it the lint would red on a workflow that is already right, and the fix someone would reach for - adding a
refusal to a job that cannot record anything - would be noise dressed as safety.

Two rules, both of which need a fixture that makes them fail:

  1. A workflow that uploads an artifact named verdict-... must contain a step in the same file that downloads
     verdict-* - the consumer that decides. No consumer means the recording job is decoration and must fail
     directly instead of recording.
  2. A workflow that both uploads verdict-... and declares workflow_dispatch can be dispatched on its own, so it
     must refuse to run unless it is inside the run that decides it. The refusal is a step whose script names
     the decider and exits non-zero; in a called workflow GITHUB_WORKFLOW is the caller's name, so a direct
     dispatch is the one case where it equals the file's own name.

What this does NOT check: that the consumer actually goes red on a FAIL. That is the fixture inside the consumer
itself (tools/release/unblock-summary.py carries twelve planted cases, including a could-not-run that is never
counted as a pass). This file checks that a consumer exists and that the gate refuses to run without it.
"""
import re
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml, a bare box may not
    print("COULD-NOT-RUN: pyyaml is not importable, so no workflow could be read and nothing is claimed")
    sys.exit(3)

ROOT = Path(__file__).resolve().parents[2]
REFUSAL_MARKER = "only decided inside proof-sweep"


def steps_of(doc):
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        for step in job.get("steps") or []:
            if isinstance(step, dict):
                yield job_name, step


def declares_dispatch(doc):
    on = doc.get(True) if True in doc else doc.get("on")
    if isinstance(on, dict):
        return "workflow_dispatch" in on
    if isinstance(on, list):
        return "workflow_dispatch" in on
    return on == "workflow_dispatch"


def uploads_verdict(doc):
    """Every verdict artifact this file uploads, and whether each upload is already limited to a called run.

    A THIRD CORRECT SHAPE, learned the same afternoon: an upload whose own `if:` names the caller records only
    when this workflow is called, so a direct dispatch records nothing and needs no refusal. hygiene-checks.yml
    does exactly that with its receipt, and the rule has to see it or it reds on a workflow that is already right.
    """
    found = []
    for _, step in steps_of(doc):
        uses = str(step.get("uses") or "")
        if "upload-artifact" not in uses:
            continue
        with_ = step.get("with") or {}
        name = str(with_.get("name") or "")
        if "verdict" in name:
            cond = str(step.get("if") or "")
            found.append((name, "github.workflow" in cond))
    return found


def has_consumer(doc):
    for _, step in steps_of(doc):
        run = str(step.get("run") or "")
        uses = str(step.get("uses") or "")
        if "download-artifact" in uses:
            with_ = step.get("with") or {}
            if "verdict" in str(with_.get("pattern") or ""):
                return True
        if "verdict" in run and ("--pattern" in run or "download" in run):
            return True
    return False


def has_refusal(doc):
    for _, step in steps_of(doc):
        run = str(step.get("run") or "")
        if REFUSAL_MARKER in run and "exit" in run:
            return True
    return False


def callers_of(path, filename, workflows):
    """The workflows that call this one as a reusable workflow: `uses: ./.github/workflows/<filename>`."""
    out = []
    for other in workflows:
        if other == filename:
            continue
        text = (path / other).read_text(errors="replace")
        if re.search(r"uses:\s*\./\.github/workflows/" + re.escape(filename) + r"\b", text):
            out.append(other)
    return out


def findings_for(doc, label, workflows=(), path=None):
    out = []
    uploads = uploads_verdict(doc)
    if not uploads:
        return out
    names_up = [n for n, _ in uploads]
    # A THIRD CORRECT SHAPE: an upload whose own `if:` names the caller records only when this workflow is
    # called, so a direct dispatch records nothing and needs no refusal. hygiene-checks.yml does that with its
    # receipt. Without this the rule reds on a workflow that is already right, which teaches people to ignore it.
    limited_to_caller = all(cond for _, cond in uploads)
    # THE CONSUMER MAY BE IN THE CALLER. A reusable workflow cannot see the run's other jobs, so the job that
    # downloads verdict-* lives in proof-sweep.yml, which calls these gates. A consumer in a caller counts; a
    # consumer nowhere does not.
    consumer_here = has_consumer(doc)
    callers = callers_of(path or (ROOT / ".github" / "workflows"), label, workflows)
    consumer_in_caller = []
    for c in callers:
        try:
            d = yaml.safe_load((path / c).read_text())
        except Exception:
            continue
        if isinstance(d, dict) and has_consumer(d):
            consumer_in_caller.append(c)
    if not consumer_here and not consumer_in_caller:
        out.append(
            f"{label}: uploads {names_up[0]!r} but no step in this file downloads verdict-*, so the recorded "
            "verdict has no reader and this job must fail directly instead of recording"
        )
    # ONLY WHEN THE CONSUMER IS IN A CALLER. If the consumer is a job in this same file, a standalone dispatch
    # carries its own reader and refusing it would be wrong - the hole is the workflow whose decider lives in the
    # workflow that calls it, because a direct dispatch then uploads a verdict into a run without that job.
    if declares_dispatch(doc) and consumer_in_caller and not consumer_here and not limited_to_caller and not has_refusal(doc):
        out.append(
            f"{label}: can be dispatched on its own and records a verdict, but has no step refusing to run "
            "outside the run that decides it, so a direct dispatch uploads a verdict nobody reads and reports green"
        )
    return out


def check_dir(path):
    findings = []
    files = sorted(path.glob("*.yml")) + sorted(path.glob("*.yaml"))
    names = [f.name for f in files]
    for f in files:
        try:
            doc = yaml.safe_load(f.read_text())
        except Exception as e:  # a file that does not parse is another lint's job, but it is not a pass here
            findings.append(f"{f.name}: does not parse ({e}), so whether it records a verdict was not measured")
            continue
        if not isinstance(doc, dict):
            continue
        findings.extend(findings_for(doc, f.name, names, path))
    return findings, len(files)


GATE_HEAD = "name: a gate\non:\n  workflow_call:\n    inputs: {label: {type: string, required: true}}\n"
UPLOAD = """
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: The verdict this run reached
        run: echo hi
      - uses: actions/upload-artifact@v4
        with:
          name: verdict-${{ inputs.label }}-unblock
          path: ev/verdict.txt
"""
CONSUMER = """
      - name: Read back every verdict this run recorded
        run: gh run download "$GITHUB_RUN_ID" --dir verdicts --pattern 'verdict-*'
"""
REFUSAL = """
      - name: This gate is only decided inside proof-sweep
        run: |
          if [ "${GITHUB_WORKFLOW}" = "a gate" ]; then
            echo "::error::this gate's verdict is only decided inside proof-sweep; dispatch proof-sweep, not this workflow"
            exit 3
          fi
"""
DISPATCH = "  workflow_dispatch:\n"


def self_test():
    import tempfile

    cases = []

    def run(name, body, expect, extra=None):
        with tempfile.TemporaryDirectory() as d:
            Path(d, "w.yml").write_text(body)
            for fname, text in (extra or {}).items():
                Path(d, fname).write_text(text)
            findings, _ = check_dir(Path(d))
            got = bool(findings)
            cases.append((name, got == expect, findings))

    run("records a verdict with no consumer is refused", GATE_HEAD + UPLOAD, True)
    run("records a verdict with a consumer passes", GATE_HEAD + UPLOAD + CONSUMER, False)
    # THE HOLE IS A CALLED GATE, NOT A SELF-CONTAINED ONE: the consumer has to be in the CALLER for a direct
    # dispatch to upload a verdict with no reader. These two fixtures are that pair.
    caller = (
        "name: a sweep\non:\n  workflow_dispatch:\njobs:\n  gate:\n    uses: ./.github/workflows/w.yml\n"
        "  summary:\n    runs-on: ubuntu-latest\n    steps:\n"
        "      - name: Read back every verdict this run recorded\n"
        "        run: gh run download \"$GITHUB_RUN_ID\" --dir verdicts --pattern 'verdict-*'\n"
    )
    run("a called gate with no refusal is refused", GATE_HEAD + DISPATCH + UPLOAD, True, {"caller.yml": caller})
    run("a called gate with the refusal passes", GATE_HEAD + DISPATCH + UPLOAD + REFUSAL, False, {"caller.yml": caller})
    run("a self-contained gate that carries its own consumer needs no refusal", GATE_HEAD + DISPATCH + UPLOAD + CONSUMER, False)
    limited = GATE_HEAD + DISPATCH + UPLOAD.replace(
        "      - uses: actions/upload-artifact@v4\n",
        "      - uses: actions/upload-artifact@v4\n        if: ${{ github.workflow != 'a gate' }}\n",
    )
    run("an upload limited to a called run needs no refusal", limited, False, {"caller.yml": caller})
    run(
        "a workflow with no verdict artifact is left alone",
        "name: plain\non:\n  push:\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n",
        False,
    )

    failures = [c for c in cases if not c[1]]
    for name, ok, findings in cases:
        print(("ok   " if ok else "FAIL ") + name + ("" if ok else f": {findings}"))
    if failures:
        print(f"lint-verdict-consumers self-test: {len(failures)} of {len(cases)} case(s) failed")
        return 1
    print(f"lint-verdict-consumers self-test: {len(cases)} of {len(cases)} cases as expected")
    return 0


def main(argv):
    is_program = bool(argv[0]) and Path(argv[0]).resolve() == Path(__file__).resolve()
    if is_program:
        unknown = [a for a in argv[1:] if a.startswith("--") and a not in ("--self-test", "--selftest")]
        if unknown:
            print(
                f'REFUSED: this script does not take {unknown[0]!r}. It accepts --self-test (or --selftest), '
                "and nothing else."
            )
            return 2
        if "--self-test" in argv[1:] or "--selftest" in argv[1:]:
            return self_test()

    findings, count = check_dir(ROOT / ".github" / "workflows")
    if findings:
        print(f"FAIL: {len(findings)} workflow finding(s) across {count} file(s):")
        for f in findings:
            print("  " + f)
        print("A recorded verdict needs a reader in the same run; a gate that records must refuse to run alone.")
        return 1
    print(f"ok: {count} workflow(s) read; every recorded verdict has a consumer in its own run, and every "
          "dispatchable gate that records refuses to run alone")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
