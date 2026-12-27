#!/usr/bin/env python3
"""Does a DATUM TV publish carry the install-over proof the rule of 2026-12-27 requires?

The user's rule, 2026-12-27: every APK is test-installed before it publishes. Two defects in
datum-tv-android.yml broke it in the same lane and are the reason this file exists:

  1. the device gate installed datum-tv-debug.apk and the publish shipped datum-tv-release.apk, so the bytes a
     person downloads were installed on nothing;
  2. nothing measured installing the new build over the previous published one with nothing removed - the case
     that produces "the app is not installed" (INSTALL_FAILED_UPDATE_INCOMPATIBLE) on a phone.

The shape half (--workflow) is asked before anything runs; the fact half (--log) is asked by the publish step
itself, from the proof's own log, so a run whose device step was skipped or whose log went missing cannot
publish. Same two-mode shape as tools/ci/apk-install-evidence.py, for the same reason: a rule that can only be
checked after the fact is checked too late, and one that can only be checked before it is checked on a guess.

  --log FILE [--proof-exit N | --proof-exit-file FILE]   the fact: a line starting "UPGRADE PROOF:" from a
                                                         proof that exited 0
  --workflow FILE                                        the shape: the device gate installs the package that
                                                         publishes, runs the upgrade case, and comes before
                                                         the publish, which asks this file first
  --self-test                                            both halves, firing and not firing

Exit 0 the publish may go ahead, 1 refuse, 3 could not measure (nothing to read, no exit code, no YAML reader).
"""
import argparse
import json
import os
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOW = os.path.join(ROOT, ".github", "workflows", "datum-tv-android.yml")
PUBLISHING_APK = "datum-tv-release.apk"
DEBUG_APK = "datum-tv-debug.apk"
PROOF_LINE = "UPGRADE PROOF:"
GATE = "datum-tv-publish-proof.py"

# The line has to START with the marker: a log that mentions "UPGRADE PROOF:" inside a sentence is a sentence,
# not a verdict, and the publish step greps for the same prefix.
LINE_RE = re.compile(r"^\s*" + re.escape(PROOF_LINE))
EMU_ACTION = re.compile(r"android-emu|android-emulator-runner")
PUBLISH_CMD = re.compile(r"gh\s+release\s+(create|upload)|softprops/action-gh-release")
# An INSTALL COMMAND, not the word: a refusal message that names both packages ("neither ... exists, so there is
# nothing to install") is not an install of the debug package. The limit of a text-shaped rule is said out loud:
# a script that names the release and then installs the debug package through a variable is invisible here, which
# is why the device gate also prints the file it installed and the proof log names the build it proved.
INSTALL_CMD = re.compile(r"\b(?:adb\s+install|pm\s+install|install\s+-r\b)")


def say(msg):
    print(msg)


def refusal(msg):
    say("FAIL: " + msg)
    return 1


def cannot(msg):
    say("COULD-NOT-RUN: " + msg)
    return 3


# ---------------------------------------------------------------------------------------------------------
# THE FACT: the log the device gate wrote.
def check_log(log_path, proof_exit):
    if not log_path:
        return cannot("no proof log was named, so whether an install-over was measured is unknown")
    if not os.path.isfile(log_path):
        return cannot("there is no proof log at %s, so no install-over was measured in this run" % log_path)
    try:
        text = open(log_path, encoding="utf-8", errors="replace").read()
    except OSError as e:
        return cannot("the proof log at %s could not be read (%s), so nothing was measured" % (log_path, e))
    if not text.strip():
        return cannot("the proof log at %s is empty: the proof ran and recorded nothing, which is not a pass"
                      % log_path)
    lines = [ln.rstrip("\r") for ln in text.splitlines()]
    line = next((ln for ln in lines if LINE_RE.match(ln)), None)
    if line is None:
        tail = "\n".join("    " + ln for ln in lines[-20:])
        say("the proof log carries no line starting %r. Its last lines were:" % PROOF_LINE)
        say(tail)
        return refusal("this run publishes nothing: no line starting %r is in %s, so installing this build over "
                       "the previous published one with nothing removed was not proven" % (PROOF_LINE, log_path))
    if proof_exit is None:
        return cannot("the proof log carries the line, and the proof's own exit code was not passed, so whether "
                      "the proof passed is unknown - and a line from a proof that did not pass is not a proof")
    if proof_exit == 3:
        return cannot("the proof could not measure (exit 3) and the line in the log is from a run that did not "
                      "reach its assertion, so this publish has no install-over proof")
    if proof_exit != 0:
        return refusal("the proof exited %d: it ran and did not pass, so the line in the log is not a verdict "
                       "that this build installs over the previous one" % proof_exit)
    say(line.strip())
    say("PASS: the line above is the install-over proof this publish carries, from a proof that exited 0")
    return 0


# ---------------------------------------------------------------------------------------------------------
# THE SHAPE: the workflow, before anything runs.
def _steps(doc):
    for name, job in (doc.get("jobs") or {}).items():
        for i, step in enumerate(job.get("steps") or []):
            yield name, i, step


def _text(step):
    with_ = step.get("with") or {}
    parts = [str(step.get("run") or ""), str(step.get("uses") or "")]
    if isinstance(with_, dict):
        parts += [str(v) for v in with_.values()]
    return "\n".join(parts)


def check_workflow(path):
    try:
        import yaml
    except ImportError:
        return cannot("PyYAML is not installed here, so %s was not read" % path)
    if not os.path.isfile(path):
        return cannot("%s does not exist, so the shape of the lane was not measured" % path)
    try:
        doc = yaml.safe_load(open(path, encoding="utf-8")) or {}
    except Exception as e:  # noqa: BLE001 - an unreadable file is a could-not-measure, not a verdict
        return cannot("%s could not be parsed (%s)" % (path, e))

    steps = list(_steps(doc))
    if not steps:
        return cannot("%s declares no job steps, so nothing about the lane was measured" % path)

    gates = [(name, i, _text(s)) for name, i, s in steps if EMU_ACTION.search(str(s.get("uses") or ""))]
    if not gates:
        return refusal("no step in %s runs a device gate, so the package that publishes is installed on nothing"
                       % path)

    bad = 0
    # 1. THE BYTES THAT PUBLISH ARE THE BYTES THE DEVICE GETS. An install line naming the debug package is the
    #    defect this file was written for, so it is refused by name even when a release is also named.
    for name, i, text in gates:
        for ln in text.splitlines():
            if DEBUG_APK in ln and INSTALL_CMD.search(ln):
                bad += 1
                say("FAIL: %s job %s step %d installs %s: the package that publishes is %s, so the bytes a "
                    "person downloads are installed on nothing" % (path, name, i, DEBUG_APK, PUBLISHING_APK))
        if PUBLISHING_APK not in text:
            bad += 1
            say("FAIL: %s job %s step %d never names %s, so the device was not handed the package that "
                "publishes" % (path, name, i, PUBLISHING_APK))
        # 2. THE INSTALL-OVER CASE. --upgrade-from is the flag that installs the previous published build and
        #    puts this one on top of it with nothing removed; without it the case a person meets is unmeasured.
        if not re.search(r"apk-install-proof\.sh[^\n]*--upgrade-from", text):
            bad += 1
            say("FAIL: %s job %s step %d does not run apk-install-proof.sh --upgrade-from, so installing this "
                "build over the previous published one was never measured" % (path, name, i))

    # 3. THE PUBLISH ASKS THIS FILE FIRST, AND COMES AFTER THE DEVICE GATE.
    for name, job in (doc.get("jobs") or {}).items():
        job_steps = list(enumerate(job.get("steps") or []))
        pubs = [(i, s) for i, s in job_steps if PUBLISH_CMD.search(_text(s))]
        if not pubs:
            continue
        first_gate = min((i for i, s in job_steps if EMU_ACTION.search(str(s.get("uses") or ""))), default=None)
        for i, s in pubs:
            asks = [(j, t) for j, t in job_steps if GATE in _text(t)]
            before = [(j, t) for j, t in asks if j < i]
            if not before:
                bad += 1
                say("FAIL: %s job %s publishes at step %d and no earlier step asks %s for the install-over "
                    "proof, so a publish can go out without one" % (path, name, i, GATE))
            if first_gate is None or first_gate > i:
                bad += 1
                say("FAIL: %s job %s publishes at step %d before any device gate (step %s), so the package is "
                    "published without ever being installed" % (path, name, i, first_gate))

    if bad:
        return refusal("%d shape refusal(s) in %s: this lane can publish bytes it never installed, or without "
                       "the install-over proof" % (bad, path))
    say("PASS: %s hands the device the package it publishes, runs the install-over case, and asks this file for "
        "the proof before it publishes" % path)
    return 0


# ---------------------------------------------------------------------------------------------------------
def self_test():
    import contextlib
    import io

    tmp = tempfile.mkdtemp()
    ok = 0
    total = 0

    def case(name, want, fn, *a):
        nonlocal ok, total
        total += 1
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            got = fn(*a)
        good = got == want
        ok += 1 if good else 0
        print(("PASS " if good else "FAIL ") + "case: %s (exit %s, wanted %s)" % (name, got, want))
        if not good:
            for ln in buf.getvalue().splitlines()[-6:]:
                print("    " + ln)

    def log(name, body, crlf=False):
        p = os.path.join(tmp, name)
        with open(p, "w", encoding="utf-8", newline="\r\n" if crlf else "\n") as fh:
            fh.write(body)
        return p

    proof = "PASS: com.datum.tv 1.0.8 (versionCode 10008) installed, started, and is the foreground window\n"
    line = ("UPGRADE PROOF: device sdk_gphone64 api 33 (emulator=1) | previous com.datum.tv 1.0.7 (10007) | "
            "new 1.0.8 (versionCode 10008) | installed over the previous build with nothing removed, opened, "
            "and is the foreground window\n")

    # THE RUNTIME GATE, FIRING AND NOT FIRING.
    case("a proof line from a proof that exited 0 passes", 0, check_log, log("good.log", proof + line), 0)
    case("a log with no proof line refuses", 1, check_log, log("noline.log", proof), 0)
    case("the marker inside a sentence refuses", 1, check_log,
         log("sentence.log", proof + "see the UPGRADE PROOF: section above\n"), 0)
    case("a line with a CRLF ending still counts", 0, check_log, log("crlf.log", proof + line, crlf=True), 0)
    case("an empty log could not measure", 3, check_log, log("empty.log", ""), 0)
    case("a missing log could not measure", 3, check_log, os.path.join(tmp, "absent.log"), 0)
    case("the line with no exit code could not measure", 3, check_log, log("noexit.log", proof + line), None)
    case("the line from a proof that exited 1 refuses", 1, check_log, log("fail.log", proof + line), 1)
    case("the line from a proof that exited 3 could not measure", 3, check_log, log("cnr.log", proof + line), 3)
    case("no log named could not measure", 3, check_log, "", 0)

    # THE SHAPE GATE, FIRING AND NOT FIRING. The good document is the shape this lane is being given; each bad
    # one breaks exactly one of the three rules and nothing else.
    good_script = (
        'set -eu\n'
        'APK="$GITHUB_WORKSPACE/%s"\n'
        '[ -s "$APK" ] || APK="$GITHUB_WORKSPACE/%s"\n'
        'adb install -r "$APK"\n'
        'bash "$GITHUB_WORKSPACE/tools/release/apk-install-proof.sh" --apk "$APK" --upgrade-from "$PREVIOUS_APK"\n'
        % (PUBLISHING_APK, DEBUG_APK)
    )

    def wf(name, gate_script, publish_asks=True, gate_first=True, publish=True, gate=True):
        steps = []
        gate_step = {"name": "device gate", "uses": "./.github/actions/android-emu",
                     "with": {"script": gate_script}}
        ask = {"name": "proof", "run": "python3 tools/ci/%s --log proof.log --proof-exit 0" % GATE}
        pub = {"name": "publish", "run": "gh release create t %s" % PUBLISHING_APK}
        if gate and gate_first:
            steps.append(gate_step)
            if publish_asks:
                steps.append(ask)
            if publish:
                steps.append(pub)
        else:
            if publish_asks:
                steps.append(ask)
            steps.append(pub)
            if gate:
                steps.append(gate_step)
        doc = {"jobs": {"build": {"steps": steps}}}
        p = os.path.join(tmp, name)
        import yaml
        with open(p, "w", encoding="utf-8") as fh:
            yaml.safe_dump(doc, fh)
        return p

    case("a lane shaped like the rule passes", 0, check_workflow, wf("good.yml", good_script))
    case("a gate that installs the debug package refuses", 1, check_workflow, wf(
        "debug.yml", 'adb install -r "$GITHUB_WORKSPACE/%s"\n' % DEBUG_APK))
    case("a gate that never names the publishing package refuses", 1, check_workflow, wf(
        "unnamed.yml", 'bash tools/release/apk-install-proof.sh --apk "$APK"\n'))
    case("a gate without --upgrade-from refuses", 1, check_workflow, wf(
        "noupgrade.yml",
        'APK="%s"\nadb install -r "$APK"\nbash tools/release/apk-install-proof.sh --apk "$APK"\n' % PUBLISHING_APK))
    case("a publish with no proof step before it refuses", 1, check_workflow, wf(
        "noask.yml", good_script, publish_asks=False))
    case("a publish before the device gate refuses", 1, check_workflow, wf(
        "order.yml", good_script, gate_first=False))
    case("a workflow with no device gate refuses", 1, check_workflow, wf(
        "nogate.yml", good_script, gate=False))
    case("a missing workflow could not measure", 3, check_workflow, os.path.join(tmp, "absent.yml"))

    # THE REAL FILE, READ FROM THE TREE. This is the case that makes the others mean something: the three bad
    # documents above are the shapes this lane is not allowed to have, and this is the shape it has.
    case("the lane in this tree passes its own shape", 0, check_workflow, WORKFLOW)

    print("self-test: %d/%d" % (ok, total))
    return 0 if ok == total else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--log")
    ap.add_argument("--proof-exit", type=int)
    ap.add_argument("--proof-exit-file")
    ap.add_argument("--workflow")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if a.workflow:
        return check_workflow(a.workflow)
    exit_code = a.proof_exit
    if a.proof_exit_file:
        try:
            exit_code = int(open(a.proof_exit_file, encoding="utf-8").read().strip())
        except (OSError, ValueError):
            return cannot("the proof's exit code was to be read from %s and it carries no number, so whether the "
                          "proof passed is unknown" % a.proof_exit_file)
    if not a.log and not a.proof_exit_file and exit_code is None:
        return cannot("nothing was asked for: pass --log FILE, --workflow FILE or --self-test")
    return check_log(a.log, exit_code)


if __name__ == "__main__":
    sys.exit(main())
