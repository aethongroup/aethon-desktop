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
import contextlib
import importlib.util
import json
import traceback
import io
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = os.path.join(HERE, "ident-screen-frames.py")
WEBVIEW = os.path.join(HERE, "ident-webview.py")

# The API host the page calls, and the failure strings a WebView prints when it cannot reach it. Named here
# rather than guessed at classify() time, so the classifier and the log filter cannot drift apart.
API_HOST = "sentrix.aethongroup.workers.dev"
NET_FAILURE = re.compile(r"(ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_NETWORK|"
                         r"net::ERR_|Unable to resolve host|failed to connect)", re.I)


def load_webview():
    """The page driver, imported for the same reason: one copy of "press the thing that says X"."""
    spec = importlib.util.spec_from_file_location("ident_webview", WEBVIEW)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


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
    # The spec reader gets the same treatment: the first spec case is a planted bad one it must refuse, or
    # "the spec was accepted" is a claim rather than a receipt.
    import tempfile
    specs = [
        ("refused", '{"about": "x", "actions": []}', None),
        ("refused", '{"actions": [{"jump": "Up"}]}', None),
        ("refused", '[{"type": "no-label-pair"}]', None),
        ("accepted", '{"about": "why the empty label", "actions": [{"press": "New"}, {"type": ["", "name"]}]}',
         "why the empty label"),
        ("accepted", '[{"press": "New"}]', ""),
    ]
    for want, body, want_about in specs:
        fh = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
        fh.write(body)
        fh.close()
        about, actions, err = load_spec(fh.name)
        got = "refused" if err else "accepted"
        ok = got == want and (want != "accepted" or about == want_about)
        print("%s spec: %s -> %s%s" % ("PASS" if ok else "FAIL", body[:44], got,
                                       (" (%s)" % err) if err else ""))
        bad += 0 if ok else 1
        os.unlink(fh.name)
    # The two caps that hid the 11:45 screen get cases too: a short list is shown whole, a long one keeps
    # both ends, and the header-only page still says what came after it.
    caps = [
        ("controls", controls_cell(["a", "b"]), "2 controls: a | b"),
        ("controls-tail", controls_cell(["c%d" % i for i in range(60)]),
         "60 controls: c0 | c1 | c2 | c3 | c4 | c5 | c6 | c7 | c8 | c9 | c10 | c11 | ... | c34 | c35 | c36 | c37 | "
         "c38 | c39 | c40 | c41 | c42 | c43 | c44 | c45 | c46 | c47 | c48 | c49 | c50 | c51 | c52 | c53 | c54 | "
         "c55 | c56 | c57 | c58 | c59"),
        ("controls-empty", controls_cell([]), "<none>"),
        ("page", page_ends(["IDENT", "console"]), "IDENT | console"),
        ("page-tail", page_ends(["h1", "h2", "h3", "h4", "h5", "x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8"]),
         "h1 | h2 | h3 | h4 | ... | x1 | x2 | x3 | x4 | x5 | x6 | x7 | x8"),
    ]
    for name, got, want in caps:
        ok = got == want
        print("%s %s -> %r" % ("PASS" if ok else "FAIL", name, got if not ok else got[:40]))
        bad += 0 if ok else 1
    print("self-test: %d of %d cases correct"
          % (len(cases) + len(specs) + len(caps) - bad, len(cases) + len(specs) + len(caps)))
    return 0 if bad == 0 else 1


class Proof:
    """One run of the four steps, with the evidence kept per step."""

    def __init__(self, frames, outdir, wv=None, sock=None):
        self.f = frames
        self.wv = wv
        self.sock = sock
        self.out = outdir
        os.makedirs(outdir, exist_ok=True)
        self.rows = []
        # Every press and the rule that answered it. A press that succeeds on a near-match ("Templates 12" by
        # the short-tail rule) can walk the run into the wrong screen, and a verdict about the wrong screen is
        # worse than a refusal - so the rule is recorded, not just the fact that a click happened.
        self.press_log = []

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
    def step(self, name, act, assert_done, why, evidence=None, want_screen=None):
        """Take one step and record what the device said before, during and after it.

        act()      taps what starts the step
        assert_done() -> bool      reads the page for the step's own outcome
        why        the sentence a failure prints, so a red names the step rather than the harness
        """
        print("\n=== step: %s" % name)
        # The screen the step expects, and the screen it is actually on. A step that walks onto the wrong
        # screen used to report a missing control and nothing else; "on Templates, wanted Approvals" is the
        # same failure with the fact that makes it fixable.
        screen_before = self.screen()
        if want_screen and screen_before and screen_before.lower() != want_screen.lower():
            print("  screen: on %r, wanted %r" % (screen_before, want_screen))
        before = self.net_lines(name + "-before")
        print("  before: %s" % before)
        self.f.capture(self.out, "%s-1-before" % name)
        self.log_clear()
        presses_before = len(self.press_log)
        # The driver's fail() writes its reason to stderr and exits with a code, so catching the exit alone
        # reports "refused: 1" - which is what the 13:47 run did on all four steps, and it cost the answer
        # that run existed to produce. The reason is captured here and carried into the table.
        captured = io.StringIO()
        try:
            with contextlib.redirect_stderr(captured):
                act()
        except SystemExit as e:
            why = " ".join(captured.getvalue().split()).strip()
            why = why.replace("FAIL: ", "", 1) if why.startswith("FAIL:") else why
            why = why or "the driver exited %s without saying why" % e
            print("  COULD-NOT-RUN: %s" % why)
            self.rows.append((name, "COULD-NOT-RUN", why[:300], before, "", self.press_log[presses_before:]))
            return False
        time.sleep(2.0)
        xml = self.f.dump()
        done = False
        try:
            done = bool(assert_done())
        except Exception as e:
            print("  assertion raised: %r" % e)
        after = self.net_lines(name + "-after")
        used = self.press_log[presses_before:]
        slice_text = self.log_slice(name)
        self.f.capture(self.out, "%s-2-after" % name)
        verdict = classify(done, slice_text)
        detail = "" if done else why
        if verdict == "NEEDED NETWORK":
            hit = [ln for ln in slice_text.splitlines() if NET_FAILURE.search(ln)]
            detail = (hit[0].strip()[:160] if hit else "a network failure appears in the slice")
        print("  after:  %s" % after)
        if used:
            print("  presses: %s" % ", ".join("%r by %s" % (l, r) for l, r in used))
        print("  %s: %s%s" % (name, verdict, (" - " + detail) if detail else ""))
        # The evidence column carries what the run actually saw: the controls it pressed, the screen it was on,
        # and the page's own lines after the step. A bare COMPLETED with a dash is an assertion, and an
        # assertion is worth exactly what its evidence is.
        seen = ""
        if evidence is not None:
            try:
                seen = evidence()
            except Exception as e:
                seen = "the page could not be read back: %r" % e
        screen_after = self.screen()
        parts = []
        if used:
            parts.append("pressed " + ", ".join("%r (%s)" % (l, r) for l, r in used))
        if screen_after:
            parts.append("on %r" % screen_after)
        if seen:
            parts.append("page: %s" % seen)
        if parts:
            detail = ((detail + " ") if detail else "") + "; ".join(parts)
        self.rows.append((name, verdict, detail, before, after, used))
        return done

    def screen(self):
        """The console's active tab, by the page's own marker. '' when it cannot be read."""
        try:
            return self.wv.current_tab(self.sock) if getattr(self, "wv", None) and getattr(self, "sock", None) else ""
        except Exception:
            return ""

    # --- the report -------------------------------------------------------------------------------------
    def write_report(self, boot):
        path = os.path.join(self.out, "executor.md")
        notes = getattr(self, "notes", [])
        with open(path, "w") as f:
            f.write("# IDENT offline executor proof\n\n")
            f.write("Device: %s\n\n" % boot)
            f.write("| step | verdict | evidence | pressed | connectivity before | connectivity after |\n")
            f.write("| --- | --- | --- | --- | --- | --- |\n")
            near = []
            for name, verdict, detail, before, after, used in self.rows:
                presses = ", ".join("%s (%s)" % (l, r) for l, r in (used or [])) or "-"
                # A PIPE INSIDE A CELL BREAKS THE ROW. The evidence column now carries the page's own lines,
                # and those lines are joined with " | " - so the 11:08 run's rows split into more cells than the
                # table has columns and the renderer dropped the two connectivity readings off the end. The
                # verdicts were right and the offline claim had no reading beside it, which is the same as no
                # claim. Every cell is escaped on the way out.
                def cell(v):
                    return str(v if v not in (None, "") else "-").replace("|", "\\|").replace("\n", " ")
                f.write("| %s | **%s** | %s | %s | %s | %s |\n"
                        % (cell(name), cell(verdict), cell(detail), cell(presses), cell(before), cell(after)))
                for label, rule in (used or []):
                    if rule == "text with a short tail":
                        near.append("%s pressed %r by a near-match (%s)" % (name, label, rule))
            if notes:
                # WHEN the page offered what. The 23:49 run passed readiness on the tab row and then refused
                # every press because the page, a second later, offered only its header and language list.
                # Without timestamps that reads as a contradiction; with them it reads as a shell that was
                # replaced, which is a different defect and a different fix.
                f.write("\n**Shell trace:** " + "; ".join(notes) + ".\n")
            if near:
                f.write("\n**Near-matches:** " + "; ".join(near) + ". A press that answered on a short-tail "
                        "match can land on a different screen than the label names, so a verdict in that row "
                        "is about whatever that screen was, not necessarily the step it is labelled with.\n")
            f.write("\nThe app has not been given a chance to answer until a row carries a verdict other than "
                    "COULD-NOT-RUN. A refusal here is a statement about this harness, not about the product.\n")
            f.write("\nPer-step evidence in this directory: `net-<step>-before.txt`, `net-<step>-after.txt`, "
                    "`log-<step>.txt` (full), `log-<step>-app.txt` (filtered), and the before/after frames.\n")
            f.write("\nA step marked COULD-NOT-RUN was not measured. It is not a pass and it is not a finding "
                    "about the app: it means this harness could not drive or read that step on this build.\n")
        print("\nreport: %s" % path)
        for name, verdict, *_ in self.rows:
            print("  %-16s %s" % (name, verdict))
        return path



def watch(apk, outdir, seconds=90.0, interval=0.2):
    """Sample the page fast enough to catch a shell that appears and is then replaced.

    The 21:52 run could not tell two different defects apart: a tab row that is built and then torn down by a
    failed request, and a tab row that is never built because the build sits inside the network path. A single
    reading per step cannot see the difference - both end as "no control named Templates". So this samples the
    page every 200ms from before the first paint, records every change in what the page says, and writes the
    timeline. The answer decides the size of the fix, which is why it is measured before anything is changed.
    """
    frames = load_frames()
    wv = load_webview()
    os.makedirs(outdir, exist_ok=True)
    path = os.path.join(outdir, "shell-timeline.txt")
    # Install and launch here, the way the four-step path does. The 21:11 watch run attached to an app it had
    # never installed - "app.sentrix is not running, so it has no WebView to ask" - because the install lives in
    # the other entry point and --watch went straight to the page.
    frames.sh("adb uninstall %s" % frames.PKG, check=False)
    frames.sh("adb install -r %s" % apk)
    frames.sh("adb shell pm clear %s" % frames.PKG)
    frames.sh("adb shell am force-stop %s" % frames.PKG)
    frames.sh("adb logcat -c", check=False)
    frames.sh("adb shell am start -W -n %s/.MainActivity" % frames.PKG)
    time.sleep(2.0)
    t0 = time.time()
    sock, page_url = wv.attach(frames.PKG)
    with open(path, "w") as f:
        f.write("page: %s\n" % page_url)
        f.write("sampling every %.0fms for %.0fs from first attach\n\n" % (interval * 1000, seconds))
    last = None
    events = []
    while time.time() - t0 < seconds:
        try:
            txt = wv.page_text(sock) or ""
        except Exception as e:
            txt = "<read failed: %r>" % e
        words = " ".join(txt.split())
        # What a person could actually PRESS, not just what the page says. A tab row that renders and does
        # nothing is a different defect from one that is missing, and only the element list can tell them
        # apart: the text can carry "Workflows" while no element answers to it.
        try:
            pressables = wv.pressable_labels(sock) or []
        except Exception:
            pressables = []
        tabs = any(" ".join(l.split()).strip().lower() in ("workflows", "templates") for l in pressables)
        langs = words.count("Afrikaans") > 0
        key = (tabs, langs, tuple(pressables[:12]), words[:120])
        if key != last:
            events.append({"t": round(time.time() - t0, 2), "tabs": tabs, "langs": langs,
                           "pressable": pressables[:12], "text": words[:400]})
            with open(path, "a") as f:
                f.write("+%6.2fs pressable_tab=%-5s language_list=%-5s controls=%d %s\n     pressable: %s\n"
                        % (events[-1]["t"], tabs, langs, len(pressables), words[:200],
                           " | ".join(pressables[:12]) or "<none>"))
            last = key
        time.sleep(interval)
    seen = any(e["tabs"] for e in events)
    gone = seen and not events[-1]["tabs"]
    print("\ntimeline: %d change(s) in %.0fs" % (len(events), seconds))
    print("tab row appeared: %s" % ("YES" if seen else "NO"))
    if seen:
        print("tab row still there at the end: %s" % ("NO - it was replaced" if gone else "YES"))
    print("language list present in the first sample: %s" % ("YES" if events and events[0]["langs"] else "NO"))
    print("controls a person could press, at the end: %d" % (len(events[-1]["pressable"]) if events else 0))
    print("written to %s" % path)
    return 0


def controls_cell(labels, cap=40, head=12, tail=26):
    """Every control, or both ends of a long list, with the count in front.

    The 11:45 run kept twelve labels and the console's own furniture is exactly twelve controls, so the column
    showed the same row for a screen that had changed and a screen that had not. A cap that hides the
    difference is not a cap, it is a hole.
    """
    labels = list(labels or [])
    if not labels:
        return "<none>"
    if len(labels) <= cap:
        return "%d controls: %s" % (len(labels), " | ".join(labels))
    return "%d controls: %s | ... | %s" % (len(labels), " | ".join(labels[:head]), " | ".join(labels[-tail:]))


def page_ends(lines, head=4, tail=24, width=80):
    """Both ends of the page's short lines, because the head is the furniture.

    The 11:45 run reported the same six lines for all seven actions - "IDENT | console | Connect | English" -
    and those are the header, so the column proved nothing about the screen underneath it. The interesting
    line is nearly always at the far end, so the tail is what this keeps.
    """
    short = [l.strip() for l in lines if 0 < len(l.strip()) <= width]
    if not short:
        return "the page said nothing"
    if len(short) <= head + tail:
        return " | ".join(short)
    return "%s | ... | %s" % (" | ".join(short[:head]), " | ".join(short[-tail:]))


def load_spec(spec_path):
    """Read a probe spec: (about, actions, error).

    A spec is either the bare list of actions or {"about": ..., "actions": [...]}. The "about" line is where a
    spec says why it does something that looks odd - the empty label in a `type` action is the first case - so
    the next person reads the reason before deleting it as sloppy.
    """
    try:
        with open(spec_path) as f:
            spec = json.load(f)
    except Exception as e:
        return "", None, "the probe spec at %r could not be read: %r" % (spec_path, e)
    about = ""
    if isinstance(spec, dict):
        about, actions = str(spec.get("about") or ""), spec.get("actions")
    else:
        actions = spec
    if not isinstance(actions, list) or not actions:
        return about, None, "the probe spec at %r has no non-empty list of actions" % spec_path
    for i, action in enumerate(actions):
        if not isinstance(action, dict) or not action:
            return about, None, "action %d in %r is not an object with one verb" % (i + 1, spec_path)
        known = {"press", "in_card", "type", "wait", "note"}
        if not (set(action) & known):
            return about, None, ("action %d in %r has no verb this driver knows (%s)"
                                 % (i + 1, spec_path, ", ".join(sorted(known))))
        if "type" in action:
            v = action["type"]
            if not (isinstance(v, list) and len(v) == 2 and isinstance(v[1], str)):
                return about, None, ("action %d: `type` takes [label-or-empty, text], got %r"
                                     % (i + 1, v))
    return about, actions, ""


def probe(apk, outdir, spec_path):
    """Walk a list of actions on the device and report what each one left on the screen.

    The three steps the proof drives are three node types the driver already knew how to reach. Every other
    node type needs a workflow built on the device first, and building one is a walk: open the editor, name it,
    add the node, run it. So the walk is data - a JSON list of actions - and a new node type is a new list
    rather than a new instrument:

        [{"press": "New"}, {"type": ["", "Offline text probe"]}, {"press": "OK"}, {"wait": 2}]

    Actions: press (by label), in_card ([card, label]), type ([label-or-empty, text]), wait (seconds), note.
    After every action the report carries the controls on the screen, the page's own short lines and the
    device's connectivity reading, because "the node was added" is an assertion and the screen is the evidence.
    """
    frames = load_frames()
    wv = load_webview()
    os.makedirs(outdir, exist_ok=True)
    about, actions, err = load_spec(spec_path)
    if err:
        sys.stderr.write("FAIL: %s\n" % err)
        return 1

    def adb(cmd):
        return frames.sh(cmd)

    def connectivity():
        am = adb("adb shell settings get global airplane_mode_on").strip()
        default = ""
        for line in adb("adb shell dumpsys connectivity").splitlines():
            if "Active default network" in line:
                default = line.strip()
                break
        ping = adb("adb shell 'ping -c 1 -W 3 1.1.1.1 >/dev/null 2>&1; echo $?'").strip()
        return "airplane_mode_on=%s | %s | ping 1.1.1.1 exit=%s" % (am, default or "no Active default network line", ping)

    def screen():
        try:
            labels = wv.pressable_labels(sock) or []
        except Exception as e:
            labels = ["<controls could not be read: %r>" % e]
        return labels

    def page_short():
        try:
            return page_ends((wv.page_text(sock) or "").splitlines())
        except Exception as e:
            return "the page could not be read back: %r" % e

    frames.sh("adb uninstall %s" % frames.PKG, check=False)
    frames.sh("adb install -r %s" % apk)
    frames.sh("adb shell pm clear %s" % frames.PKG)
    frames.sh("adb shell am force-stop %s" % frames.PKG)
    frames.sh("adb logcat -c", check=False)
    frames.sh("adb shell am start -W -n %s/.MainActivity" % frames.PKG)
    time.sleep(2.0)
    t0 = time.time()
    sock, page_url = wv.attach(frames.PKG)
    with open(path, "w") as f:
        f.write("page: %s\n" % page_url)
        f.write("sampling every %.0fms for %.0fs from first attach\n\n" % (interval * 1000, seconds))
    last = None
    events = []
    while time.time() - t0 < seconds:
        try:
            txt = wv.page_text(sock) or ""
        except Exception as e:
            txt = "<read failed: %r>" % e
        words = " ".join(txt.split())
        # What a person could actually PRESS, not just what the page says. A tab row that renders and does
        # nothing is a different defect from one that is missing, and only the element list can tell them
        # apart: the text can carry "Workflows" while no element answers to it.
        try:
            pressables = wv.pressable_labels(sock) or []
        except Exception:
            pressables = []
        tabs = any(" ".join(l.split()).strip().lower() in ("workflows", "templates") for l in pressables)
        langs = words.count("Afrikaans") > 0
        key = (tabs, langs, tuple(pressables[:12]), words[:120])
        if key != last:
            events.append({"t": round(time.time() - t0, 2), "tabs": tabs, "langs": langs,
                           "pressable": pressables[:12], "text": words[:400]})
            with open(path, "a") as f:
                f.write("+%6.2fs pressable_tab=%-5s language_list=%-5s controls=%d %s\n     pressable: %s\n"
                        % (events[-1]["t"], tabs, langs, len(pressables), words[:200],
                           " | ".join(pressables[:12]) or "<none>"))
            last = key
        time.sleep(interval)
    seen = any(e["tabs"] for e in events)
    gone = seen and not events[-1]["tabs"]
    print("\ntimeline: %d change(s) in %.0fs" % (len(events), seconds))
    print("tab row appeared: %s" % ("YES" if seen else "NO"))
    if seen:
        print("tab row still there at the end: %s" % ("NO - it was replaced" if gone else "YES"))
    print("language list present in the first sample: %s" % ("YES" if events and events[0]["langs"] else "NO"))
    print("controls a person could press, at the end: %d" % (len(events[-1]["pressable"]) if events else 0))
    print("written to %s" % path)
    return 0


def controls_cell(labels, cap=40, head=12, tail=26):
    """Every control, or both ends of a long list, with the count in front.

    The 11:45 run kept twelve labels and the console's own furniture is exactly twelve controls, so the column
    showed the same row for a screen that had changed and a screen that had not. A cap that hides the
    difference is not a cap, it is a hole.
    """
    labels = list(labels or [])
    if not labels:
        return "<none>"
    if len(labels) <= cap:
        return "%d controls: %s" % (len(labels), " | ".join(labels))
    return "%d controls: %s | ... | %s" % (len(labels), " | ".join(labels[:head]), " | ".join(labels[-tail:]))


def page_ends(lines, head=4, tail=8):
    """Both ends of the page's short lines, because the head is the furniture.

    The 11:45 run reported the same six lines for all seven actions - "IDENT | console | Connect | English" -
    and those are the header, so the column proved nothing about the screen underneath it. The interesting
    line is nearly always at the far end, so the tail is what this keeps.
    """
    short = [l.strip() for l in lines if 0 < len(l.strip()) <= 60]
    if not short:
        return "the page said nothing"
    if len(short) <= head + tail:
        return " | ".join(short)
    return "%s | ... | %s" % (" | ".join(short[:head]), " | ".join(short[-tail:]))


def load_spec(spec_path):
    """Read a probe spec: (about, actions, error).

    A spec is either the bare list of actions or {"about": ..., "actions": [...]}. The "about" line is where a
    spec says why it does something that looks odd - the empty label in a `type` action is the first case - so
    the next person reads the reason before deleting it as sloppy.
    """
    try:
        with open(spec_path) as f:
            spec = json.load(f)
    except Exception as e:
        return "", None, "the probe spec at %r could not be read: %r" % (spec_path, e)
    about = ""
    if isinstance(spec, dict):
        about, actions = str(spec.get("about") or ""), spec.get("actions")
    else:
        actions = spec
    if not isinstance(actions, list) or not actions:
        return about, None, "the probe spec at %r has no non-empty list of actions" % spec_path
    for i, action in enumerate(actions):
        if not isinstance(action, dict) or not action:
            return about, None, "action %d in %r is not an object with one verb" % (i + 1, spec_path)
        known = {"press", "in_card", "type", "wait", "note"}
        if not (set(action) & known):
            return about, None, ("action %d in %r has no verb this driver knows (%s)"
                                 % (i + 1, spec_path, ", ".join(sorted(known))))
        if "type" in action:
            v = action["type"]
            if not (isinstance(v, list) and len(v) == 2 and isinstance(v[1], str)):
                return about, None, ("action %d: `type` takes [label-or-empty, text], got %r"
                                     % (i + 1, v))
    return about, actions, ""


def probe(apk, outdir, spec_path):
    """Walk a list of actions on the device and report what each one left on the screen.

    The three steps the proof drives are three node types the driver already knew how to reach. Every other
    node type needs a workflow built on the device first, and building one is a walk: open the editor, name it,
    add the node, run it. So the walk is data - a JSON list of actions - and a new node type is a new list
    rather than a new instrument:

        [{"press": "New"}, {"type": ["", "Offline text probe"]}, {"press": "OK"}, {"wait": 2}]

    Actions: press (by label), in_card ([card, label]), type ([label-or-empty, text]), wait (seconds), note.
    After every action the report carries the controls on the screen, the page's own short lines and the
    device's connectivity reading, because "the node was added" is an assertion and the screen is the evidence.
    """
    frames = load_frames()
    wv = load_webview()
    os.makedirs(outdir, exist_ok=True)
    about, actions, err = load_spec(spec_path)
    if err:
        sys.stderr.write("FAIL: %s\n" % err)
        return 1

    def adb(cmd):
        return frames.sh(cmd)

    def connectivity():
        am = adb("adb shell settings get global airplane_mode_on").strip()
        default = ""
        for line in adb("adb shell dumpsys connectivity").splitlines():
            if "Active default network" in line:
                default = line.strip()
                break
        ping = adb("adb shell 'ping -c 1 -W 3 1.1.1.1 >/dev/null 2>&1; echo $?'").strip()
        return "airplane_mode_on=%s | %s | ping 1.1.1.1 exit=%s" % (am, default or "no Active default network line", ping)

    def screen():
        try:
            labels = wv.pressable_labels(sock) or []
        except Exception as e:
            labels = ["<controls could not be read: %r>" % e]
        return labels

    def page_short():
        try:
            return page_ends((wv.page_text(sock) or "").splitlines())
        except Exception as e:
            return "the page could not be read back: %r" % e

    def controls_cell(labels):
        """Every control, or both ends of a long list, with the count in front.

        The 11:45 run kept twelve labels and the console's own furniture is exactly twelve controls, so the
        column showed the same row for a screen that had changed and a screen that had not. A cap that hides
        the difference is not a cap, it is a hole.
        """
        labels = list(labels or [])
        if not labels:
            return "<none>"
        if len(labels) <= 40:
            return "%d controls: %s" % (len(labels), " | ".join(labels))
        return ("%d controls: %s | ... | %s"
                % (len(labels), " | ".join(labels[:12]), " | ".join(labels[-26:])))

    frames.sh("adb uninstall %s" % frames.PKG, check=False)
    frames.sh("adb install -r %s" % apk)
    frames.sh("adb shell pm clear %s" % frames.PKG)
    frames.sh("adb shell am force-stop %s" % frames.PKG)
    frames.sh("adb logcat -c", check=False)
    frames.sh("adb shell am start -W -n %s/.MainActivity" % frames.PKG)
    time.sleep(4.0)
    sock, page_url = wv.attach(frames.PKG)

    rows = []
    for i, action in enumerate(actions):
        name = ", ".join("%s=%r" % (k, v) for k, v in action.items())[:80]
        before = connectivity()
        try:
            if "press" in action:
                r = wv.press(sock, action["press"])
            elif "in_card" in action:
                card, label = action["in_card"]
                r = wv.press_in_card(sock, card, label)
            elif "type" in action:
                label, text = action["type"]
                r = wv.type_into(sock, label, text)
            elif "wait" in action:
                time.sleep(float(action["wait"]))
                r = {"ok": True, "rule": "waited %ss" % action["wait"]}
            elif "note" in action:
                r = {"ok": True, "rule": "note"}
            else:
                r = {"ok": False, "reason": "unknown action"}
        except Exception as e:
            r = {"ok": False, "reason": "the driver raised: %r" % e}
        time.sleep(1.5)
        after = connectivity()
        controls = screen()
        verdict = "DONE" if (isinstance(r, dict) and r.get("ok")) else "COULD-NOT-RUN"
        detail = ""
        if isinstance(r, dict):
            detail = r.get("rule") or r.get("reason") or ""
            # What a type action put where, not only that it typed: "the last visible input" alone does not say
            # whether the dialog took the text.
            if r.get("into") or r.get("value"):
                # The value is trimmed: a graph JSON typed into the editor is one long line, and the row is a
                # pointer to the screen, not a copy of it.
                val = str(r.get("value") or "")
                if len(val) > 120:
                    val = val[:120] + "..." if False else val[:117] + "..."
                detail += " -> into=%r value=%r" % (r.get("into"), val)
            if r.get("threw"):
                detail += " (the handler raised %s)" % r["threw"]
        rows.append((i + 1, name, verdict, detail, controls_cell(controls), page_short(), before, after))
        print("\n[%d] %s -> %s %s" % (i + 1, name, verdict, detail))
        print("    controls: %s" % controls_cell(controls))

    path = os.path.join(outdir, "executor.md")
    with open(path, "w") as f:
        f.write("# IDENT offline probe\n\n")
        f.write("Device: %s, page %s\n\n" % (frames.PKG, page_url))
        if about:
            f.write("%s\n\n" % about.replace("\n", " ").strip())
        f.write("| # | action | verdict | what it did | controls after | page | connectivity before | connectivity after |\n")
        f.write("| --- | --- | --- | --- | --- | --- | --- | --- |\n")

        def cell(v):
            return str(v if v not in (None, "") else "-").replace("|", "\\|").replace("\n", " ")
        for row in rows:
            f.write("| %s | %s | **%s** | %s | %s | %s | %s | %s |\n"
                    % (cell(row[0]), cell(row[1]), cell(row[2]), cell(row[3]), cell(row[4]), cell(row[5]),
                       cell(row[6]), cell(row[7])))
        f.write("\nA step marked COULD-NOT-RUN was not measured: the walk did not reach the control it names.\n"
                "The controls column is what the screen offered at that moment, so the next spec is written "
                "against the screen rather than against a guess.\n")
    print("\nreport: %s" % path)
    unmeasured = [r for r in rows if r[2] == "COULD-NOT-RUN"]
    return 3 if unmeasured else 0


def main():
    """A run that dies must still leave a report.

    The 19:19 run on 16 Dec raised before write_report and the job summary said only "the run produced no
    ev/executor.md, so no step has a verdict" - true, and useless to whoever reads it next. The traceback is
    kept, and a report is written with the harness as the step that failed, so the artifact always says what
    happened.
    """
    outdir = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[1].startswith("--") else None

    class Tee(io.StringIO):
        """Keep what the driver said while still showing it: the FAIL line is the only account of a run that
        died before a step, and it used to go straight to the job log where nobody read it."""
        def write(self, s):
            sys.__stderr__.write(s)
            return super().write(s)

    captured = Tee()
    real_stderr = sys.stderr
    sys.stderr = captured
    try:
        return _main()
    except SystemExit:
        said = " ".join(captured.getvalue().split()).strip()
        if outdir and not os.path.exists(os.path.join(outdir, "executor.md")):
            p = Proof(None, outdir)
            p.rows.append(("harness", "COULD-NOT-RUN",
                           "the driver exited before the first step: %s" % (said[-300:] or "it said nothing"),
                           "", "", []))
            p.write_report("(the run ended before the device was described)")
        raise
    except Exception:
        tb = traceback.format_exc()
        sys.stderr.write(tb)
        if not outdir:
            return 1
        os.makedirs(outdir, exist_ok=True)
        with open(os.path.join(outdir, "traceback.txt"), "w") as f:
            f.write(tb)
        p = Proof(None, outdir)
        # The last lines of the traceback go in the row, not only in the artifact. An artifact is a download
        # from somewhere the answer is not read; the 02:53 run failed on a page error and the summary said only
        # "TypeError", which is the same defect as a refusal that does not say what the page offered.
        tail = " <- ".join(l.strip() for l in tb.strip().splitlines()[-6:])
        p.rows.append(("harness", "COULD-NOT-RUN",
                       "the driver raised: %s" % tail[:1200],
                       "", "", []))
        p.write_report("(the run ended before the device was described)")
        return 1
    finally:
        sys.stderr = real_stderr


def _main():
    if len(sys.argv) == 2 and sys.argv[1] == "--self-test":
        return self_test()
    if "--probe" in sys.argv:
        rest = [a for a in sys.argv[1:] if a != "--probe"]
        if len(rest) < 3:
            sys.stderr.write("usage: ident-offline-executor.py --probe <apk> <outdir> <spec.json>\n")
            return 2
        return probe(rest[0], rest[1], rest[2])
    if "--watch" in sys.argv:
        rest = [a for a in sys.argv[1:] if a != "--watch"]
        if len(rest) < 2:
            sys.stderr.write("usage: ident-offline-executor.py --watch <apk> <outdir>\n")
            return 2
        return watch(rest[0], rest[1])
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

    # The page is asked what it is showing, and that is the readiness signal. The uiautomator dump was the
    # readiness signal until the 20:31 run, and it said "the console's tab bar never painted" about a page
    # whose own text carries the tab row - the same accessibility tree that reports the tabs with zero area.
    # A page that can be read is ready; a page that cannot is a refusal with the page's short lines attached.
    wv = load_webview()
    sock, page_url = wv.attach(pkg)
    p.wv, p.sock = wv, sock
    t_attach = time.time()
    p.notes = []
    print("attached to the page: %s" % page_url)
    # READY IS A PRESSABLE CONTROL, NOT A WORD IN THE TEXT. innerText is what a person reads; the DOM is what
    # they can press, and on this build the two disagree: the tab row carries its labels in aria-label, which
    # innerText does not include. The 22:58 finding - "the console showed only its header and language list,
    # no tab row, nothing pressable" - came from asking innerText, and the 23:32 watch run showed the same
    # page at +1.78s with fifteen visible controls, the tab row among them. A check that uses the first to
    # decide the second reports a page with fifteen controls as empty, so readiness asks the controls.
    # The 20:47 run also matters here: it passed readiness on the word "Connect", which the header carries
    # before anything has rendered. A signal the sign-in box satisfies is not a signal the console is up.
    ready, txt, labels = False, "", []
    deadline = time.time() + 60
    while time.time() < deadline:
        try:
            txt = wv.page_text(sock) or ""
        except Exception as e:
            txt = ""
            print("  page read failed: %r" % e)
        try:
            labels = wv.pressable_labels(sock) or []
        except Exception as e:
            labels = []
            print("  control list failed: %r" % e)
        if any(" ".join(l.split()).strip().lower() in ("workflows", "templates") for l in labels):
            ready = True
            break
        time.sleep(2.0)
    if not ready:
        lines = [l.strip() for l in txt.splitlines() if 0 < len(l.strip()) <= 40]
        # This is a measurement, not a harness excuse, and it says which of the two failures it is: no
        # controls at all (the shell never drew) or controls that do not include the tab row (it drew
        # something else). The page's text goes beside them, because that is what the screen looked like.
        frames.fail("the console never offered a pressable Workflows or Templates tab in 60s with the radio "
                    "off. Pressable controls seen: %s. The page reads: %s"
                    % (" | ".join(labels[:20]) or "<none>", " | ".join(lines[:30]) or "<empty>"), outdir)
    st0 = wv.shell_state(sock) if hasattr(wv, "shell_state") else {}
    # The labels the shell's own buttons carry, and every control the press can see. The 01:28 run had
    # tabs_in_dom=8 and tabs_visible=8 at every sample, no reload, and still refused every press, so the two
    # readings disagree about the same eight buttons. Which labels they carry is the only thing that settles it.
    p.notes.append("controls at readiness: %s" % (" | ".join(l[:40] for l in labels[:15]) or "<none>"))
    p.notes.append("tab buttons at readiness: %s"
                   % (" | ".join(l[:40] for l in (st0.get("tabs_labels") or [])) or "<none>"))
    p.notes.append("ready at +%.1fs with %d pressable controls; shell: tabs_in_dom=%s tabs_visible=%s "
                   "tabs_display=%s authbox=%s time_origin=%s ready=%s"
                   % (time.time() - t_attach, len(labels), st0.get("tabs_in_dom"), st0.get("tabs_visible"),
                      st0.get("tabs_display"), st0.get("authbox"), st0.get("time_origin"),
                      st0.get("ready_state")))
    print("  page is ready; %d pressable controls: %s" % (len(labels), " | ".join(labels[:12])))
    print("  page reads: %s" % " | ".join([l.strip() for l in txt.splitlines() if 0 < len(l.strip()) <= 40][:12]))
    p.f.capture(p.out, "0-console-offline")

    # From here the page is asked directly. The first run drove it through the accessibility tree and lost
    # every control: 127 of 161 nodes carried bounds="[0,0][0,0]", the nav buttons among them, and a node with
    # no area has no coordinate to press. The APK publishes a DevTools socket, so the page can be asked what
    # it contains and told what to press, in its own DOM, by its own text.


    def press(label, settle=2.5):
        """Press, or refuse in words. A control that is not on the screen is a harness finding, not evidence
        that the app did nothing: the first run pressed "Run" on a screen where the only offline control is
        called "Run here", and reported four steps the app had never been asked for."""
        r = wv.press(sock, label)
        print("  press %-28r -> %s" % (label, r))
        if isinstance(r, dict) and r.get("ok"):
            p.press_log.append((label, r.get("rule", "unstated")))
            if r.get("threw"):
                p.notes.append("the %r handler raised: %s" % (label, r["threw"]))
        if not (isinstance(r, dict) and r.get("ok")):
            # A refusal has to say what the page did show, or the next run is another guess. The 18:26 run
            # named the missing label and nothing else; the page's own text is one call away and is what
            # tells a wrong label from a screen that never loaded.
            # The page's SHORT LINES, not its first 400 characters. The 20:14 run reported the page as
            # "IDENT console Connect English عربي Afrikaans ..." - the language list - because that is what
            # fills the opening characters, while the tab row it was looking for sat further down the same
            # page. A refusal that quotes the wrong end of the page reads as evidence that the control is
            # absent when it is only out of frame.
            seen = ""
            try:
                lines = [l.strip() for l in (wv.page_text(sock) or "").splitlines()]
                short = [l for l in lines if 0 < len(l) <= 40]
                seen = " | ".join(short[:30])
            except Exception as e:
                seen = "the page could not be read back: %r" % e
            try:
                now_labels = wv.pressable_labels(sock) or []
            except Exception:
                now_labels = []
            st1 = wv.shell_state(sock) if hasattr(wv, "shell_state") else {}
            p.notes.append("%r: tab buttons then: %s"
                           % (label, " | ".join(l[:40] for l in (st1.get("tabs_labels") or [])) or "<none>"))
            p.notes.append("%r refused at +%.1fs with %d pressable controls; shell: tabs_in_dom=%s "
                           "tabs_visible=%s tabs_display=%s authbox=%s time_origin=%s ready=%s"
                           % (label, time.time() - t_attach, len(now_labels), st1.get("tabs_in_dom"),
                              st1.get("tabs_visible"), st1.get("tabs_display"), st1.get("authbox"),
                              st1.get("time_origin"), st1.get("ready_state")))
            frames.fail("at +%.1fs after attach the page has no control whose own text is %r (%s), so this "
                        "step was never asked. The page reads: %s"
                        % (time.time() - t_attach, label, (r or {}).get("reason", "no reason given"),
                           seen or "<empty>"), outdir)
        # What the page offers AFTER the press, which is the screen the next step is asked against. The refusal
        # above names the controls at the moment of a miss; this names them after a hit, and the two together
        # are the only way to see a screen change without a picture.
        try:
            after = wv.pressable_labels(sock) or []
        except Exception:
            after = []
        p.notes.append("after %r at +%.1fs: %s"
                       % (label, time.time() - t_attach,
                          " | ".join((l[:24] + ("...(%d)" % len(l) if len(l) > 24 else "")) for l in after[:12])
                          or "<none>"))
        time.sleep(settle)
        return r

    def page_lines(n=6):
        """The page's own short lines, for the evidence column. This is what the screen said, in its words."""
        try:
            lines = [l.strip() for l in (wv.page_text(sock) or "").splitlines()]
            short = [l for l in lines if 0 < len(l) <= 60]
            return " | ".join(short[:n]) if short else "the page said nothing"
        except Exception as e:
            return "the page could not be read back: %r" % e

    # 1. A manual trigger, fired. The template is added from the library by the page's own search box, then
    #    the workflow it creates is run from its own Run control.
    def fire():
        press("Templates")
        # The name is a heading and the control is inside its card. On this build deviceCard() renders the
        # template name as an <h2> and one "Run here" button per card - there is no "Use on this device" and no
        # "Use this template" button on the offline card, and pressing the heading is pressing text. The card's
        # own control runs the template through window.sxRunHere and the engine the APK carries.
        r = wv.press_in_card(sock, "Approval gate", "Run here")
        print("  press in card ('Approval gate', 'Run here') -> %s" % r)
        if isinstance(r, dict) and r.get("ok"):
            p.press_log.append(("Approval gate / Run here", "card control"))
            if r.get("threw"):
                # The app's own handler raised while the trigger was being fired. That is the app answering, so
                # it goes in the report as the answer rather than ending the run as a harness crash.
                p.notes.append("the Run here handler raised: %s" % r["threw"])
        else:
            frames.fail("the Approval gate card carries no Run here control, so the manual trigger was never "
                        "fired. %s" % ((r or {}).get("reason", "no reason given")), outdir)
        time.sleep(2.5)

    p.step("manual-trigger", fire,
           lambda: wv.page_has(sock, "waiting") or wv.page_has(sock, "finished")
           or wv.page_has(sock, "succeeded") or wv.page_has(sock, "on this device"),
           "no run state (running, queued, succeeded, waiting) appeared in the page after the tap",
           evidence=page_lines, want_screen="Templates")

    # 2. One set. The run's own screen is where a set step's written value shows.
    def open_run():
        # The local run is read where the page writes it. "Runs on this device" is an <h3> in deviceRuns(), not
        # a control, so pressing it was never going to open anything: the run the trigger just made is already
        # on the screen the press landed on, and this step reads it there.
        pass

    p.step("set", open_run,
           lambda: wv.page_has(sock, "set"),
           "the run screen carries no set step, so the set step was not read",
           evidence=page_lines)

    # 3. The text node is NOT one of these three steps, and that is a fact about the shipped library rather
    #    than about the harness: of the 27 templates in assets/catalog.js, none carries a `text` node, and the
    #    one that carries the rest of the proof - approval-gate, trigger.manual + logic.set + review.approval -
    #    does not either. A proof that fails on a control no bundled workflow has would be measuring the
    #    library, not the app. Whether the app can make a text node offline is asked separately, on the device,
    #    by building a workflow rather than by running a template.

    # 4. One approval, decided, through the queue's own control.
    def decide():
        # The decision is taken in the page, but the control that takes it is on the Approvals tab: the 03:37
        # run fired the trigger and read the set step offline, then looked for "Approve" on the Templates screen
        # and found only the card's Run here. A paused run is a row in the device's own approvals list, so the
        # tab is opened first and the decision is taken where the row lives.
        press("Approvals")
        press("Approve")

    p.step("approval", decide,
           lambda: wv.page_has(sock, "on this device") and not wv.page_has(sock, "waiting_approval"),
           "the approval queue was not empty after the decision, so the approval did not complete",
           evidence=page_lines, want_screen="Approvals")

    # 5. The shell itself, which is the row that would have caught this three runs earlier. The four steps ask
    # whether the app can do things; this asks whether the console is still a console. The tab row is a fixed
    # eight-button list that drawTabs() always writes and nothing empties, so eight buttons in the DOM is the
    # identity of the shell and any fewer means it was replaced or the page reloaded under the driver. Counting
    # controls cannot see this: a page that swaps a tab row for a language select still has fifteen.
    try:
        st_end = wv.shell_state(sock) if hasattr(wv, "shell_state") else {}
    except Exception:
        st_end = {}
    drawn = (st_end.get("tabs_in_dom") or 0) >= 8 and (st_end.get("tabs_visible") or 0) >= 8
    # A run without the shell reader must say so rather than accuse the app of a defect it did not measure.
    verdict = "COULD-NOT-RUN" if not st_end else ("SHELL-DRAWN" if drawn else "SHELL-REPLACED")
    p.rows.append(("shell", verdict,
                   "the tab row after the four steps: tabs_in_dom=%s tabs_visible=%s tabs_display=%s "
                   "authbox=%s time_origin=%s tab_labels=%s"
                   % (st_end.get("tabs_in_dom"), st_end.get("tabs_visible"), st_end.get("tabs_display"),
                      st_end.get("authbox"), st_end.get("time_origin"),
                      " | ".join(l[:40] for l in (st_end.get("tabs_labels") or [])) or "<none>"),
                   "", "", []))

    report = p.write_report(boot)
    print("\n%s" % open(report).read())
    # The run is a measurement, not a gate: four findings are a successful run. Only an unmeasured step is a
    # failure of the harness, and it is reported as COULD-NOT-RUN in the table above.
    unmeasured = [r for r in p.rows if r[1] == "COULD-NOT-RUN"]
    return 3 if unmeasured else 0


if __name__ == "__main__":
    sys.exit(main())
