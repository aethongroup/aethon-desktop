#!/usr/bin/env python3
"""Does an Android publish carry evidence the APK was installed anywhere?

Two outcomes are acceptable, and one is not:
  MEASURED            - the workflow that publishes installs the APK it built, on a device or an emulator
  STATED NOT MEASURED - the release notes say plainly that it was not installed on anything
  SILENT              - neither. An APK goes public with nothing behind it, and nobody reading the release
                        can tell whether that was a decision or an oversight.

Two modes, because the question can be asked in two places:
  --workflow FILE [--job NAME]   the shape, before anything runs. Reads the publisher's own release notes
                                 text (inline --notes or a --notes-file) and the workflow's install steps.
  --release TAG                  the fact, after it published. Reads the release body from the API, which
                                 is what a person actually sees, and looks for the same statement there.

Exit 0 when every publisher checked is MEASURED or STATED NOT MEASURED, 1 when one is SILENT, 3 when the
check could not measure at all (no file, no token, an answer that was not JSON).
"""
import argparse
import json
import os
import re
import sys
import urllib.request

# Install evidence is an ACTION, not a sentence. Two shapes count: a step that uses an emulator runner or
# one of this repo's own composite actions, and a command line that really runs adb install. Prose does
# not count - CORTEX's release notes say "install it with adb install from a computer", and reading that
# as evidence would have marked a lane measured on the strength of its own instructions to the reader.
INSTALL_CMD = re.compile(r"^\s*(?:sudo\s+)?(?:\$?\{?ADB\}?|adb|\S*platform-tools/adb)\s+install\b", re.I)
INSTALL_ACTION = re.compile(r"uses:\s*\S*(android-emulator-runner|/\.github/actions/(android-emu))", re.I)
PUBLISH = re.compile(r"gh\s+release\s+create|gh\s+release\s+upload|gh\s+release\s+edit[^\n]*--draft=false|softprops/action-gh-release", re.I)
NOT_MEASURED = re.compile(r"not\s+measured|not\s+installed\s+on\s+any|no\s+device\s+or\s+emulator", re.I)
# The other acceptable statement: the body names where it was installed. This is a claim, not proof - the
# proof is the workflow's own install step - but the reader is the person deciding to install, and a body
# that says which emulator opened the app is the difference between evidence and a paragraph about keys.
# Both orders: "installed this APK ... on an emulator" and "the CI emulator gate ... installed this APK".
MEASURED_STATEMENT = re.compile(
    r"((installed|opened)\b[^.]{0,120}\b(emulator|device|phone))|((emulator|device|phone)\b[^.]{0,120}\b(installed|opened))",
    re.I,
)


def steps_of(job):
    return job.get("steps") or []


def text_of(step):
    parts = [str(step.get("run") or ""), str(step.get("uses") or ""), str(step.get("with") or "")]
    return "\n".join(parts)


def installs(step):
    """True when this step installs an APK on a device or emulator, by action or by command."""
    uses = str(step.get("uses") or "")
    if INSTALL_ACTION.search("uses: " + uses):
        return True
    for line in str(step.get("run") or "").splitlines():
        if INSTALL_CMD.search(line):
            return True
    return False


def notes_text(step_text, workflow_dir, root):
    """The release notes the publisher writes: inline --notes "..." or a --notes-file path."""
    out = []
    for m in re.finditer(r'--notes\s+"([^"]*)"', step_text):
        out.append(m.group(1))
    for m in re.finditer(r"--notes-file\s+(\S+)", step_text):
        p = m.group(1).strip('"\'')
        for cand in (os.path.join(root, p), os.path.join(workflow_dir, p)):
            if os.path.isfile(cand):
                out.append(open(cand, encoding="utf-8", errors="replace").read())
                break
    return "\n".join(out)


def check_workflow(path, only_job=None):
    import yaml
    with open(path, encoding="utf-8") as fh:
        doc = yaml.safe_load(fh) or {}
    jobs = doc.get("jobs") or {}
    wf_installs = any(installs(s) for j in jobs.values() for s in steps_of(j))
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(path))))
    rows = []
    for name, job in jobs.items():
        if only_job and name != only_job:
            continue
        pubs = [s for s in steps_of(job) if PUBLISH.search(text_of(s))]
        if not pubs:
            continue
        # Android only: a publisher is in scope when what it publishes is an APK. A desktop or mac lane
        # publishes a dmg or an exe and this rule has nothing to say about it.
        android_lane = re.search(r"(android|apk)", os.path.basename(path), re.I) is not None
        if not android_lane and not any(".apk" in text_of(s) for s in pubs):
            continue
        notes = "\n".join(notes_text(text_of(s), os.path.dirname(path), root) for s in pubs)
        stated = bool(NOT_MEASURED.search(notes))
        verdict = "MEASURED" if wf_installs else ("STATED NOT MEASURED" if stated else "SILENT")
        rows.append((os.path.basename(path), name, verdict))
    return rows


def judge_body(body):
    """The reader's side of the rule, as a function so the cases can be tested without a network."""
    body = body or ""
    if NOT_MEASURED.search(body):
        return "STATED NOT MEASURED", NOT_MEASURED.search(body).group(0)[:120]
    if MEASURED_STATEMENT.search(body):
        return "STATES A MEASUREMENT", MEASURED_STATEMENT.search(body).group(0)[:120]
    return "SILENT", " ".join(body.split())[:200]


def report_silent(tag, detail):
    """Print the red a silent release earns, and answer 1. The print and the exit live in one function.

    Split out so a case can read the red without a network - and kept together because a red whose FAIL
    line is printed somewhere else is a red the person reading the job has to go looking for.
    """
    print(f"SILENT: {tag} says nothing about being installed anywhere, and nothing says it was not")
    print("  body: " + detail)
    print(f"FAIL: {tag}'s notes do not say whether these bytes were installed on a device, and a release "
          "silent about the one thing this check reads is not evidence - add the install line to the "
          "release notes, or say in them that it was not installed")
    return 1


def check_release(tag, repo, token):
    url = f"https://api.github.com/repos/{repo}/releases/tags/{tag}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(req) as r:
            data = json.load(r)
    except Exception as e:  # noqa: BLE001 - any failure here is "could not measure"
        print(f"NOT MEASURED: could not read release {tag}: {e}")
        return 3
    verdict, detail = judge_body(data.get("body"))
    if verdict == "STATED NOT MEASURED":
        print(f"STATED NOT MEASURED: {tag} says so in its own body: {detail}")
        return 0
    if verdict == "STATES A MEASUREMENT":
        print(f"STATES A MEASUREMENT: {tag} names where it was installed: {detail}")
        return 0
    return report_silent(tag, detail)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workflow")
    ap.add_argument("--job")
    ap.add_argument("--release")
    ap.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY", "aethongroup/aethon-desktop"))
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if a.release:
        token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""
        if not token:
            print("NOT MEASURED: no token, so the release body was not read")
            return 3
        return check_release(a.release, a.repo, token)
    if not a.workflow:
        print("NOT MEASURED: nothing asked for - pass --workflow FILE or --release TAG")
        return 3
    if not os.path.isfile(a.workflow):
        print(f"NOT MEASURED: {a.workflow} does not exist")
        return 3
    rows = check_workflow(a.workflow, a.job)
    if not rows:
        print(f"NOT MEASURED: {a.workflow} has no job that publishes an APK, so nothing was checked")
        return 3
    bad = 0
    for wf, job, verdict in rows:
        print(f"{verdict:20s} {wf}:{job}")
        if verdict == "SILENT":
            bad += 1
    if bad:
        print(f"FAIL: {bad} publisher(s) publish an APK with no install evidence and no statement that it was not measured")
        return 1
    print("PASS: every publisher either installs what it publishes or says it did not measure")
    return 0


def self_test():
    import tempfile
    cases = [
        ("silent", {"jobs": {"p": {"steps": [{"run": 'gh release create t a.apk --notes "built"'}]}}}, "SILENT"),
        ("stated", {"jobs": {"p": {"steps": [{"run": 'gh release create t a.apk --notes "NOT MEASURED: no emulator in this lane"'}]}}}, "STATED NOT MEASURED"),
        ("measured", {"jobs": {"b": {"steps": [{"run": "adb install app.apk"}]}, "p": {"steps": [{"run": 'gh release create t a.apk --notes "built"'}]}}}, "MEASURED"),
        ("measured by composite action", {"jobs": {"b": {"steps": [{"uses": "./.github/actions/android-emu"}]}, "p": {"steps": [{"run": 'gh release create t a.apk --notes "built"'}]}}}, "MEASURED"),
        ("prose is not evidence", {"jobs": {"p": {"steps": [{"run": 'gh release create t a.apk --notes "install it with adb install from a computer"'}]}}}, "SILENT"),
        ("promote only", {"jobs": {"p": {"steps": [{"run": "gh release edit t --draft=false"}]}}}, "SILENT"),
    ]
    bad = 0
    for name, doc, want in cases:
        import yaml
        with tempfile.NamedTemporaryFile("w", suffix="-android.yml", delete=False) as fh:
            yaml.safe_dump(doc, fh)
            path = fh.name
        got = check_workflow(path)[0][2]
        ok = got == want
        print(("PASS " if ok else "FAIL ") + f"{name}: {got}")
        bad += 0 if ok else 1
    # The reader's side, with the case that caught a real bug: FERRY's body says "the CI emulator gate
    # (API 30, pixel_2, /dev/kvm) installed this APK, opened it", which the first version read as SILENT
    # because it only knew the other order of the same two facts.
    bodies = [
        ("silent body", "IDENT for Android 2.2.31 - the build that updates itself.", "SILENT"),
        ("stated absence", "This build was NOT MEASURED: there is no emulator in this lane.", "STATED NOT MEASURED"),
        ("installed then emulator", "It was installed on an emulator and opened.", "STATES A MEASUREMENT"),
        ("ferry phrasing", "Proven: the CI emulator gate (API 30, pixel_2, /dev/kvm) installed this APK, opened it, reached page finished.", "STATES A MEASUREMENT"),
        ("prism body", "PRISM 1.0.122 for Android, built from prism-payload-v161.", "SILENT"),
    ]
    for name, body, want in bodies:
        got, _ = judge_body(body)
        ok = got == want
        print(("PASS " if ok else "FAIL ") + f"body: {name}: {got}")
        bad += 0 if ok else 1
    # The red itself, not just the verdict: a silent release has to print a line starting FAIL before it
    # exits 1, and that line is what a person reading the job actually acts on.
    import contextlib
    import io
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        code = report_silent("t", "body")
    red = buf.getvalue().splitlines()
    ok = code == 1 and any(line.startswith("FAIL:") for line in red)
    print(("PASS " if ok else "FAIL ") + "self-test: a silent release prints a FAIL line before it exits 1")
    bad += 0 if ok else 1
    total = len(cases) + len(bodies) + 1
    print(f"self-test: {total - bad}/{total}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
