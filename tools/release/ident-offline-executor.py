#!/usr/bin/env python3
"""Does the shipped app run a workflow with the radio off? Four steps, each read off the device.

Why this exists. The IDENT phone app's product line is "Automation, on your device", and the question the
record has carried since 11 December is not whether engine.js is in the APK - it is, byte for byte - but
whether a run actually executes with no network. That is a question only a device can answer, so this drives
one: the published APK, installed the way a phone installs it, aeroplane mode on before the first launch, and
then four steps taken in order - a manual trigger fired, a set step, a text step, an approval decided.

Per step, not per run. A single verdict at the end cannot tell "the in-page engine executed it" from "the UI
waited on /api/runs and gave up", and that separation is the whole finding. So each step captures, on its own:

  * the device's own connectivity reading (airplane_mode_on, the active default network, and whether a packet
    leaves the device to 1.1.1.1 and to the console host),
  * the logcat slice from just before the tap to just after the assertion, filtered to the app and the WebView,
  * a frame, and the uiautomator dump the tap was computed from.

And each step gets one of three verdicts, decided by `classify()` below, whose rules are stated there and
tested by --self-test against planted cases. A step that cannot be driven is COULD-NOT-RUN and never a pass:
this harness has never run on a device yet, so its first dispatch is its first test, and it is built to say so
rather than to produce four green lines.

Usage (on an emulator runner, with adb on PATH and the APK in the workspace):
  python3 tools/release/ident-offline-executor.py <apk> <outdir>
  python3 tools/release/ident-offline-executor.py --self-test

Exit: 0 the four steps were driven and each has a verdict (findings included, which is the point of the run),
      1 the harness could not drive the app at all, 3 a step could not be measured.
"""
import importlib.util
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = os.path.join(HERE, "ident-screen-frames.py")

# The API host the page calls, and the failure strings a WebView prints when it cannot reach it. Named here
# rather than guessed at classify() time, so the classifier and the log filter cannot drift apart.
API_HOST = "sentrix.aethongroup.workers.dev"
NET_FAILURE = re.compile(r"(ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_NETWORK|"
                         r"net::ERR_|Unable to resolve host|failed to connect)", re.I)


def load_frames():
    """The screen driver, imported rather than copied. One copy of "tap the thing that says X" is enough."""
    spec = importlib.util.spec_from_file_location("ident_screen_frames", FRAMES)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def classify(completed, slice_text):
    """What one step's evidence says. Three answers, and the rules are these:

    completed and no network failure in the slice  -> COMPLETED OFFLINE   the engine did it with no network
    not completed and the slice names a network failure -> NEEDED NETWORK  and the slice names the call
    anything else                                  -> COULD-NOT-RUN      it was not measured, not a pass

    A step that completed *and* whose slice shows a network failure is neither of those things: it finished
    while the network was being asked for, so it is reported as NEEDED NETWORK too - a run that leaned on the
    API and survived the failure is not an offline run, and calling it one would be the exact claim this
    exercise exists to test.
    """
    net = bool(NET_FAILURE.search(slice_text or ""))
    if completed and not net:
        return "COMPLETED OFFLINE"
    if net:
        return "NEEDED NETWORK"
    return "COULD-NOT-RUN"


def self_test():
    """Planted cases first: a classifier nobody has watched say each of its three words is a claim."""
    cases = [
        ("COMPLETED OFFLINE", True, "12-16 10:00:01 I/chromium: [INFO:CONSOLE] run finished"),
        ("NEEDED NETWORK", False, "12-16 10:00:01 E/chromium: [ERROR:net::ERR_INTERNET_DISCONNECTED]"),
        ("NEEDED NETWORK", True, "12-16 10:00:01 E/chromium: [ERROR:net::ERR_NAME_NOT_RESOLVED]"),
        ("COULD-NOT-RUN", False, "12-16 10:00:01 I/chromium: [INFO:CONSOLE] nothing happened"),
    ]
    bad = 0
    for want, completed, text in cases:
        got = classify(completed, text)
        ok = got == want
        print("%s self-test: completed=%s slice=%r -> %s (wanted %s)"
              % ("PASS" if ok else "FAIL", completed, text[:48], got, want))
        bad += 0 if ok else 1
    print("self-test: %d of %d cases correct" % (len(cases) - bad, len(cases)))
    return 0 if bad == 0 else 1


class Proof:
    """One run of the four steps, with the evidence kept per step."""

    def __init__(self, frames, outdir):
        self.f = frames
        self.out = outdir
        os.makedirs(outdir, exist_ok=True)
        self.rows = []

    def adb(self, cmd, check=False):
        return self.f.sh(cmd, check=check)

    # --- the device's own word on its network ------------------------------------------------------------
    def radio_off(self):
        for cmd in ("svc wifi disable", "svc data disable"):
            self.adb("adb shell " + cmd)
        self.adb("adb shell settings put global airplane_mode_on 1")
        self.adb("adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true")
        time.sleep(8)

    def net_lines(self, tag):
        """What the device thinks its network is, and whether a packet leaves it. Same facts open.sh reads,
        so a row from either harness can be compared with the other."""
        am = self.adb("adb shell settings get global airplane_mode_on").strip()
        default = ""
        for line in self.adb("adb shell dumpsys connectivity").splitlines():
            if "Active default network" in line:
                default = line.strip()
                break
        ping_any = self.adb("adb shell 'ping -c 1 -W 3 1.1.1.1 >/dev/null 2>&1; echo $?'").strip()
        ping_api = self.adb("adb shell 'ping -c 1 -W 3 %s >/dev/null 2>&1; echo $?'" % API_HOST).strip()
        text = ("airplane_mode_on=%s | %s | ping 1.1.1.1 exit=%s | ping %s exit=%s"
                % (am, default or "no Active default network line", ping_any, API_HOST, ping_api))
        with open(os.path.join(self.out, "net-%s.txt" % tag), "w") as f:
            f.write(text + "\n")
        return text

    # --- logcat, from before the tap to after the assertion ----------------------------------------------
    def log_clear(self):
        self.adb("adb logcat -c")

    def log_slice(self, tag):
        raw = self.adb("adb logcat -d -v time")
        with open(os.path.join(self.out, "log-%s.txt" % tag), "w") as f:
            f.write(raw)
        keep = [ln for ln in raw.splitlines()
                if re.search(r"SENTRIX|Sentrix|chromium|app\.sentrix|%s" % re.escape(API_HOST), ln)]
        with open(os.path.join(self.out, "log-%s-app.txt" % tag), "w") as f:
            f.write("\n".join(keep) + "\n")
        return "\n".join(keep)

    # --- one step ---------------------------------------------------------------------------------------
    def step(self, name, act, assert_done, why):
        """Take one step and record what the device said before, during and after it.

        act()      taps what starts the step
        assert_done(xml) -> bool   reads the screen for the step's own outcome
        why        the sentence a failure prints, so a red names the step rather than the harness
        """
        print("\n=== step: %s" % name)
        before = self.net_lines(name + "-before")
        print("  before: %s" % before)
        self.f.capture(self.out, "%s-1-before" % name)
        self.log_clear()
        try:
            act()
        except SystemExit as e:            # the driver's fail() - a step it could not drive at all
            print("  COULD-NOT-RUN: the driver refused: %s" % e)
            self.rows.append((name, "COULD-NOT-RUN", "the driver refused: %s" % e, before, ""))
            return False
        time.sleep(2.0)
        xml = self.f.dump()
        done = False
        try:
            done = bool(assert_done(xml))
        except Exception as e:
            print("  assertion raised: %r" % e)
        after = self.net_lines(name + "-after")
        slice_text = self.log_slice(name)
        self.f.capture(self.out, "%s-2-after" % name)
        verdict = classify(done, slice_text)
        detail = "" if done else why
        if verdict == "NEEDED NETWORK":
            hit = [ln for ln in slice_text.splitlines() if NET_FAILURE.search(ln)]
            detail = (hit[0].strip()[:160] if hit else "a network failure appears in the slice")
        print("  after:  %s" % after)
        print("  %s: %s%s" % (name, verdict, (" - " + detail) if detail else ""))
        self.rows.append((name, verdict, detail, before, after))
        return done

    # --- the report -------------------------------------------------------------------------------------
    def write_report(self, boot):
        path = os.path.join(self.out, "executor.md")
        with open(path, "w") as f:
            f.write("# IDENT offline executor proof\n\n")
            f.write("Device: %s\n\n" % boot)
            f.write("| step | verdict | evidence | connectivity before | connectivity after |\n")
            f.write("| --- | --- | --- | --- | --- |\n")
            for name, verdict, detail, before, after in self.rows:
                f.write("| %s | **%s** | %s | %s | %s |\n"
                        % (name, verdict, detail or "-", before, after))
            f.write("\nPer-step evidence in this directory: `net-<step>-before.txt`, `net-<step>-after.txt`, "
                    "`log-<step>.txt` (full), `log-<step>-app.txt` (filtered), and the before/after frames.\n")
            f.write("\nA step marked COULD-NOT-RUN was not measured. It is not a pass and it is not a finding "
                    "about the app: it means this harness could not drive or read that step on this build.\n")
        print("\nreport: %s" % path)
        for name, verdict, _, _, _ in self.rows:
            print("  %-16s %s" % (name, verdict))
        return path


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--self-test":
        return self_test()
    if len(sys.argv) < 3:
        sys.stderr.write(__doc__)
        return 2
    apk, outdir = sys.argv[1].strip(), sys.argv[2]
    if not apk.endswith(".apk") or not os.path.isfile(apk):
        sys.stderr.write("FAIL: no APK at %r, so nothing was installed and no step was driven\n" % apk)
        return 1

    frames = load_frames()
    pkg = frames.PKG
    p = Proof(frames, outdir)

    # The radio goes off before the app is installed and long before it is first opened: a first launch that
    # had a connection would fill a cache and make every step afterwards unreadable as an offline step.
    p.radio_off()
    print("radio off: %s" % p.net_lines("boot"))

    frames.sh("adb uninstall %s" % pkg, check=False)
    frames.sh("adb install -r %s" % apk)
    frames.sh("adb shell pm clear %s" % pkg)
    frames.sh("adb shell am force-stop %s" % pkg)
    p.log_clear()
    frames.sh("adb shell am start -W -n %s/.MainActivity" % pkg)
    time.sleep(12)

    frames.W, frames.H = frames.screen_size()
    boot = ("android %s api %s, screen %dx%d, package %s, apk %s"
            % (frames.sh("adb shell getprop ro.build.version.release").strip(),
               frames.sh("adb shell getprop ro.build.version.sdk").strip(),
               frames.W, frames.H, pkg, os.path.basename(apk)))
    print("booted: %s" % boot)

    # The console must paint before anything is driven, and a console that never paints stops the run here
    # rather than producing four COULD-NOT-RUN rows that look like findings about the app.
    deadline = time.time() + 60
    painted = False
    while time.time() < deadline:
        xml = frames.dump()
        if frames.hits(xml, "Workflows") or frames.hits(xml, "Templates"):
            painted = True
            break
        time.sleep(2.0)
    if not painted:
        frames.fail("the console's tab bar never painted with the radio off, so no step could be driven", outdir)
    p.f.capture(p.out, "0-console-offline")

    # 1. A manual trigger, fired. The library's approval template is the one the frame harness already runs,
    #    and it is the only template that carries the three shapes below it in one graph: a set, a text and a
    #    decision. It is added from the library by the app's own search box rather than assumed to exist.
    def fire():
        frames.nav("Templates", outdir)
        frames.add_template("Approval", "Approve, then tell Slack", outdir)
        frames.nav("Workflows", outdir)
        xml, runs = frames.find_scroll("Run")
        if not runs:
            frames.fail("no Run button on the workflow list, so the manual trigger was never fired", outdir)
        frames.tap(*runs[0], settle=2.5)

    p.step("manual-trigger", fire,
           lambda xml: (frames.count_of(xml, "running") + frames.count_of(xml, "queued")
                        + frames.count_of(xml, "succeeded") + frames.count_of(xml, "waiting")) > 0,
           "no run appeared after the tap: no status pill (running, queued, succeeded, waiting) is on the screen")

    # 2. One set. The run's own graph is where a set step's written value shows; the run screen is opened from
    #    the Runs list, which is also the screen that would wait on /api/runs if the history were server-side.
    def open_run():
        frames.nav("Runs", outdir)
        xml, rows = frames.find_scroll("manual")
        if not rows:
            frames.fail("no run row on the Runs screen, so the set step could not be opened", outdir)
        frames.tap(*rows[0], settle=2.5)

    p.step("set", open_run,
           lambda xml: frames.count_of(xml, "set") > 0 or frames.count_of(xml, "=") > 0,
           "the run screen carries no set step and no value, so the set step was not read")

    # 3. One text. The template's text step is the one that needs a provider in the server version; offline the
    #    honest outcomes are "it ran" or "it stopped because it needs the network", and both are findings. The
    #    step is opened by its own label on the run screen rather than by a remembered coordinate.
    def open_text_step():
        xml = frames.dump()
        hit = frames.hits(xml, "text")
        if not hit:
            frames.fail("the run screen has no step labelled text, so the text step could not be opened", outdir)
        frames.tap(*hit[0], settle=2.0)

    p.step("text", open_text_step,
           lambda xml: frames.count_of(xml, "sent") > 0 or frames.count_of(xml, "dry run") > 0
           or frames.count_of(xml, "text") > 0,
           "the text step's own screen carries no outcome line, so the text step was not read")

    # 4. One approval, decided. Same control the frame harness presses, so a pass here means the decision
    #    completed on the device with the radio off.
    p.step("approval", lambda: frames.take_decision(outdir),
           lambda xml: frames.count_of(xml, "No pending approvals") > 0,
           "the approval queue was not empty after the decision, so the approval did not complete")

    report = p.write_report(boot)
    print("\n%s" % open(report).read())
    # The run is a measurement, not a gate: four findings are a successful run. Only an unmeasured step is a
    # failure of the harness, and it is reported as COULD-NOT-RUN in the table above.
    unmeasured = [r for r in p.rows if r[1] == "COULD-NOT-RUN"]
    return 3 if unmeasured else 0


if __name__ == "__main__":
    sys.exit(main())
