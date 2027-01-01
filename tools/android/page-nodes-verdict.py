#!/usr/bin/env python3
"""Read a uiautomator dump and answer whether the page exposed anything a screen reader can read.

The defect this exists for, measured 2026-12-23 on CORTEX: `uiautomator dump` returned five or six
nodes, all of them the shell (FrameLayout, WebView, the app's own rows) and not one carrying text from
the page. A text lookup finds nothing in that dump, TalkBack has nothing to read, and a gate that reads
"the dump parsed" as a pass wears a green tick over an empty tree.

Four answers, the same four the fleet's log reader uses:

  PASS          at least one node carries text (or the expected string, when one is given)
  FAILED        the dump parsed and has nodes, but none of them carries text: the page exposed nothing
  COULD-NOT-RUN the dump is missing, empty, or not XML, so nothing was measured
  SKIPPED       (not used here; kept out of the vocabulary on purpose - this reads a dump, it does not
                decide whether a step ran)

Exit codes carry the verdict: 0 PASS, 1 FAILED, 3 COULD-NOT-RUN.

  tools/android/page-nodes-verdict.py --dump ui.xml [--expect "Erase everything"] [--json]
  tools/android/page-nodes-verdict.py --dir ev --require 00-launch.xml --package com.aethon.nur
  tools/android/page-nodes-verdict.py --self-test
"""

import json
import sys
import xml.etree.ElementTree as ET

PASS = "PASS"
FAILED = "FAILED"
COULD_NOT_RUN = "COULD-NOT-RUN"
EXIT = {PASS: 0, FAILED: 1, COULD_NOT_RUN: 3}


def nodes_of(root):
    """Every <node> in the dump, with the fields that can carry readable text."""
    out = []
    for n in root.iter("node"):
        out.append({
            "class": n.get("class") or "",
            "text": (n.get("text") or "").strip(),
            "desc": (n.get("content-desc") or "").strip(),
            "resource": n.get("resource-id") or "",
            "package": n.get("package") or "",
        })
    return out


def page_nodes(root):
    """The nodes the PAGE contributed: descendants of a WebView, not the shell's own chrome.

    The distinction is the whole point. The shell carries readable text too - the WebView's own
    content-desc ("CORTEX by DATUM") and the toolbar's "More options" - so counting any node with text
    answers PASS over exactly the dump this exists to fail. A page node is inside the WebView, and it
    is not an Android resource: a node with an :id/ in its resource-id is the app's own view, not the
    page's DOM.
    """
    out = []
    webviews = 0
    for n in root.iter("node"):
        if "WebView" not in (n.get("class") or ""):
            continue
        webviews += 1
        for d in n.iter("node"):
            if d is n:
                continue
            resource = d.get("resource-id") or ""
            if ":id/" in resource:
                continue
            out.append({
                "class": d.get("class") or "",
                "text": (d.get("text") or "").strip(),
                "desc": (d.get("content-desc") or "").strip(),
                "resource": resource,
            })
    return webviews, out


def verdict(dump_text, expect=None):
    """Return {verdict, reason, counts, sample} for one dump."""
    if dump_text is None:
        return {"verdict": COULD_NOT_RUN, "reason": "the dump could not be read: no file", "nodes": 0, "page_nodes": 0, "with_text": 0}
    if not dump_text.strip():
        return {"verdict": COULD_NOT_RUN, "reason": "the dump is empty, so nothing was measured", "nodes": 0, "page_nodes": 0, "with_text": 0}
    try:
        root = ET.fromstring(dump_text)
    except ET.ParseError as e:
        return {"verdict": COULD_NOT_RUN, "reason": "the dump is not readable XML: %s" % e, "nodes": 0, "page_nodes": 0, "with_text": 0}

    nodes = nodes_of(root)
    if not nodes:
        return {"verdict": COULD_NOT_RUN, "reason": "the dump carries no nodes at all, so whether the page exposes anything was not measured", "nodes": 0, "page_nodes": 0, "with_text": 0}

    webviews, page = page_nodes(root)
    if webviews == 0:
        return {"verdict": COULD_NOT_RUN, "reason": "the dump carries no WebView node, so whether a page exposes nodes here was not measured", "nodes": len(nodes), "page_nodes": 0, "with_text": 0}

    readable = [n for n in page if n["text"] or n["desc"]]
    classes = sorted({n["class"] for n in page})
    result = {
        "nodes": len(nodes),
        "page_nodes": len(page),
        "with_text": len(readable),
        "classes": classes,
        "sample": [{"class": n["class"], "text": n["text"][:60], "desc": n["desc"][:60]} for n in readable[:3]],
    }

    if expect:
        hit = [n for n in readable if expect in n["text"] or expect in n["desc"]]
        if not hit:
            result.update({
                "verdict": FAILED,
                "reason": 'no page node carries the expected text %r: %d node(s) in the dump, %d from the page, %d of those with any text' % (expect, len(nodes), len(page), len(readable)),
            })
            return result
        result.update({"verdict": PASS, "reason": 'a page node carries the expected text %r' % expect})
        return result

    if not readable:
        result.update({
            "verdict": FAILED,
            "reason": "the dump carries %d node(s) and not one from the page with text or a description: the WebView exposed no node a screen reader can read (page node classes seen: %s)" % (len(nodes), ", ".join(classes) if classes else "none"),
        })
        return result

    result.update({"verdict": PASS, "reason": "%d of %d page node(s) carry text or a description" % (len(readable), len(page))})
    return result


def packages_in(dump_text):
    """Every package the dump's nodes say they belong to.

    WHY THIS EXISTS. On run 53181094214 this tool judged ev/00-launch.xml and answered FAILED - "the WebView
    exposed no node a screen reader can read" - about a dump of the LAUNCHER: Phone, Messages, Chrome, Camera,
    Search, package com.google.android.apps.nexuslauncher. The app was not on the glass at that moment (the
    gate's own frame of that instant is the launcher's home screen), and a row that names the app's page must
    first prove the tree it is reading is the app's. Otherwise it accuses the product of a blank page it never
    saw, which is the same fault as a green over a gap, in the other direction.
    """
    try:
        root = ET.fromstring(dump_text)
    except Exception:
        return set()
    return {(n.get("package") or "") for n in root.iter("node") if (n.get("package") or "")}


def verdict_for_dir(directory, required, pre_app=(), package=None):
    """Answer for a gate's evidence directory: the dumps it names are judged, the rest are named and skipped.

    A device gate writes more than one dump: the unlock check, the home check, the page it opened. Judging
    ui-ready.xml - taken before the app is on screen - would fail on a phone that is working, and a check
    that fails on the wrong file teaches everyone to ignore it. So the gate names the dumps that are page
    dumps, and every other file in the directory is printed as out of scope with the reason, by name.
    """
    import os
    present = sorted(f for f in os.listdir(directory) if f.endswith(".xml")) if os.path.isdir(directory) else []
    judged, failed, missing, unmeasured = [], 0, [], []
    for name in required:
        path = os.path.join(directory, name)
        if not os.path.isfile(path):
            missing.append(name)
            continue
        with open(path, encoding="utf-8", errors="replace") as fh:
            text = fh.read()
        seen = packages_in(text)
        if package and package not in seen:
            # Not the app's window, so nothing here is a statement about the app's page.
            r = {
                "verdict": COULD_NOT_RUN,
                "reason": "the dump carries no node from %s - the packages in it are %s - so it is another window's tree and whether the page exposed nodes was not measured" % (package, ", ".join(sorted(seen)) or "none"),
                "nodes": len(nodes_of(ET.fromstring(text))) if text.strip().startswith("<") else 0,
                "page_nodes": 0,
                "with_text": 0,
            }
        else:
            r = verdict(text)
        r["dump"] = name
        judged.append(r)
        if r["verdict"] == FAILED:
            failed += 1
        elif r["verdict"] == COULD_NOT_RUN:
            # A JUDGED DUMP THAT COULD NOT BE JUDGED IS NOT A PASS. Measured 2026-12-24 on the ALHAYAT
            # evidence: six dumps with no WebView in them, every one COULD-NOT-RUN, and this function
            # answered PASS with "every one of the 6 named page dump(s) carries page nodes with text" -
            # a green over six gaps, which is the exact defect the tool exists to catch.
            unmeasured.append(name)
    # A DUMP TAKEN BEFORE THE APP IS ON SCREEN IS OUT OF SCOPE BY ITS NATURE, AND IT SAYS SO. ui-ready.xml in
    # each CORTEX phase carries 5 shell nodes and 31 with no WebView content, because it is taken before the app
    # has drawn anything: judging it would fail a phone that is working. Naming it with its own reason is not
    # the same as leaving it unnamed - the next reader has to be able to tell "this file cannot answer" from
    # "this file was not asked", and a check that cannot tell those apart reds every build for the wrong reason.
    pre = [f for f in pre_app if f in present]
    out_of_scope = [f for f in present if f not in required and f not in pre]
    if not judged:
        return {"verdict": COULD_NOT_RUN, "reason": "none of the dumps this gate names as page dumps is in %s, so whether the page exposed nodes was not measured" % directory, "judged": judged, "out_of_scope": out_of_scope, "pre_app": pre, "missing": missing}
    if failed:
        return {"verdict": FAILED, "reason": "%d of %d page dump(s) carry no node with text" % (failed, len(judged)), "judged": judged, "out_of_scope": out_of_scope, "pre_app": pre, "missing": missing}
    if unmeasured:
        return {"verdict": COULD_NOT_RUN, "reason": "%d of %d page dump(s) could not be judged at all (%s), so whether the page exposed nodes was not measured" % (len(unmeasured), len(judged), ", ".join(unmeasured)), "judged": judged, "out_of_scope": out_of_scope, "pre_app": pre, "missing": missing}
    if missing:
        return {"verdict": COULD_NOT_RUN, "reason": "%d named page dump(s) are not in %s (%s), so the page was not measured in those phases" % (len(missing), directory, ", ".join(missing)), "judged": judged, "out_of_scope": out_of_scope, "pre_app": pre, "missing": missing}
    return {"verdict": PASS, "reason": "every one of the %d named page dump(s) carries page nodes with text" % len(judged), "judged": judged, "out_of_scope": out_of_scope, "pre_app": pre, "missing": missing}


SHELL_ONLY_DUMP = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.aethon.omniverse" content-desc="" bounds="[0,0][1080,2400]">
    <node index="0" text="" resource-id="" class="android.widget.LinearLayout" package="com.aethon.omniverse" content-desc="" bounds="[0,0][1080,2400]">
      <node index="0" text="" resource-id="" class="android.webkit.WebView" package="com.aethon.omniverse" content-desc="CORTEX by DATUM" bounds="[0,0][1080,2400]">
        <node index="0" text="" resource-id="" class="android.view.View" package="com.aethon.omniverse" content-desc="" bounds="[0,0][1080,2400]" />
      </node>
      <node index="1" text="" resource-id="com.aethon.omniverse:id/toolbar" class="android.widget.ImageButton" package="com.aethon.omniverse" content-desc="More options" bounds="[980,40][1060,140]" />
    </node>
  </node>
</hierarchy>
"""

PAGE_DUMP = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.aethon.omniverse" content-desc="" bounds="[0,0][1080,2400]">
    <node index="0" text="" resource-id="" class="android.webkit.WebView" package="com.aethon.omniverse" content-desc="CORTEX by DATUM" bounds="[0,0][1080,2400]">
      <node index="0" text="Erase everything" resource-id="" class="android.view.View" package="com.aethon.omniverse" content-desc="" bounds="[60,1200][1020,1300]" />
      <node index="1" text="Settings" resource-id="" class="android.view.View" package="com.aethon.omniverse" content-desc="" bounds="[60,1320][1020,1420]" />
    </node>
  </node>
</hierarchy>
"""

FIXTURES = [
    # The shape that produced the defect: the shell is there, the page is not.
    ("1. a dump of the shell only, the page exposing nothing", SHELL_ONLY_DUMP, None, FAILED),
    ("2. a dump carrying the page's own text", PAGE_DUMP, None, PASS),
    ("3. the expected text is on the page", PAGE_DUMP, "Erase everything", PASS),
    ("4. the expected text is not in the dump", SHELL_ONLY_DUMP, "Erase everything", FAILED),
    ("5. no dump file at all", None, None, COULD_NOT_RUN),
    ("6. an empty dump", "   \n", None, COULD_NOT_RUN),
    ("7. a dump that is not XML", "uiautomator: could not dump the hierarchy", None, COULD_NOT_RUN),
    ("8. a dump with a hierarchy and no nodes", "<?xml version='1.0'?><hierarchy rotation=\"0\"></hierarchy>", None, COULD_NOT_RUN),
]



# THE EXACT SHAPE THAT FOOLED THIS TOOL, copied from ev/00-launch.xml on run 53181094214: the launcher's home
# screen, five app icons and a search bar, no WebView at all. Judged as a page dump for a product whose package
# is not in it, it must be COULD-NOT-RUN - the app was not on the glass, and the row has nothing to say about
# the app's page.
LAUNCHER_DUMP = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="Fri, Jan 1" resource-id="" class="android.widget.TextView" package="com.google.android.apps.nexuslauncher" content-desc="Fri, Jan 1" bounds="[49,123][1031,177]" />
  <node index="1" text="" resource-id="" class="android.view.View" package="com.google.android.apps.nexuslauncher" content-desc="Home" bounds="[0,63][1080,1857]" />
  <node index="2" text="Phone" resource-id="" class="android.widget.TextView" package="com.google.android.apps.nexuslauncher" content-desc="Phone" bounds="[65,1416][215,1585]" />
  <node index="3" text="Chrome" resource-id="" class="android.widget.TextView" package="com.google.android.apps.nexuslauncher" content-desc="Chrome" bounds="[665,1416][815,1585]" />
  <node index="4" text="" resource-id="" class="android.widget.FrameLayout" package="com.google.android.apps.nexuslauncher" content-desc="Search" bounds="[65,1645][1015,1810]" />
</hierarchy>
"""

def self_test():
    failures = 0
    for name, dump, expect, want in FIXTURES:
        r = verdict(dump, expect)
        ok = r["verdict"] == want
        if ok:
            print("ok    %s -> %s" % (name, r["verdict"]))
        else:
            failures += 1
            print("FAIL  %s\n        expected %s\n        got      %s (%s)" % (name, want, r["verdict"], r["reason"]))
    # The guard on the guard: a reader that always answers PASS has to fail every fixture that is not a pass.
    not_pass = [f for f in FIXTURES if f[3] != PASS]
    if not not_pass:
        failures += 1
        print("FAIL  no fixture expects anything but PASS, so the suite cannot catch a reader that always passes")
    else:
        print("ok    a reader that always answers PASS fails all %d fixtures that must not be a pass" % len(not_pass))
    # The directory mode, on the shape a device gate actually writes: a page dump that is judged, a dump
    # taken before the app was on screen that must be named and skipped, and a named dump that is missing.
    import os as _os, tempfile as _tf
    d = _tf.mkdtemp()
    with open(_os.path.join(d, "ui-open.xml"), "w", encoding="utf-8") as fh:
        fh.write(PAGE_DUMP)
    with open(_os.path.join(d, "ui-ready.xml"), "w", encoding="utf-8") as fh:
        fh.write(SHELL_ONLY_DUMP)
    # The bug this fixture was written for: a named dump with no WebView in it judged COULD-NOT-RUN, and the
    # directory answered PASS because only FAILED was counted. Six such dumps, green.
    with open(_os.path.join(d, "ui-native.xml"), "w", encoding="utf-8") as fh:
        fh.write("<?xml version='1.0'?><hierarchy rotation=\"0\"><node class=\"android.widget.FrameLayout\" text=\"\" content-desc=\"\" /></hierarchy>")
    cases = [
        ("dir: a named dump with no WebView is could-not-run, not a pass", ["ui-native.xml"], COULD_NOT_RUN),
        ("dir: the page dump passes and the pre-app dump is named out of scope", ["ui-open.xml"], PASS),
        ("dir: a page dump with no page nodes fails", ["ui-ready.xml"], FAILED),
        ("dir: a named dump that is not there is could-not-run", ["ui-missing.xml"], COULD_NOT_RUN),
    ]
    for name, req, want in cases:
        r = verdict_for_dir(d, req)
        # The first case also has to name the file it did not judge, or "out of scope" is a comment rather
        # than something the check says out loud.
        named = (want != PASS) or ("ui-ready.xml" in r["out_of_scope"])
        if r["verdict"] == want and named:
            print("ok    %s -> %s" % (name, r["verdict"]))
        else:
            failures += 1
            print("FAIL  %s: expected %s, got %s (%s)" % (name, want, r["verdict"], r["reason"]))
    # THE PACKAGE RULE: a dump that is not the app's window cannot answer for the app's page.
    d2 = _tf.mkdtemp()
    with open(_os.path.join(d2, "00-launch.xml"), "w", encoding="utf-8") as fh:
        fh.write(LAUNCHER_DUMP)
    r = verdict_for_dir(d2, ["00-launch.xml"], (), "com.aethon.nur")
    said = " ".join(j["reason"] for j in r["judged"])
    if r["verdict"] == COULD_NOT_RUN and "com.aethon.nur" in said:
        print("ok    a launcher dump judged for com.aethon.nur is could-not-run, not a failed page")
    else:
        failures += 1
        print("FAIL  a launcher dump was judged as the app's page: %s (%s)" % (r["verdict"], r["reason"]))
    d3 = _tf.mkdtemp()
    with open(_os.path.join(d3, "00-launch.xml"), "w", encoding="utf-8") as fh:
        fh.write(PAGE_DUMP)
    r = verdict_for_dir(d3, ["00-launch.xml"], (), "com.aethon.omniverse")
    if r["verdict"] == PASS:
        print("ok    the same dump judged for the package it belongs to still passes")
    else:
        failures += 1
        print("FAIL  the package rule refused the app's own dump: %s (%s)" % (r["verdict"], r["reason"]))

    print("\n%d fixtures, %s" % (len(FIXTURES) + 5, "all correct" if failures == 0 else "%d failing" % failures))
    return 0 if failures == 0 else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
    if "--dir" in argv:
        d = argv[argv.index("--dir") + 1]
        req = []
        if "--require" in argv:
            req = [x.strip() for x in argv[argv.index("--require") + 1].split(",") if x.strip()]
        pre = []
        if "--pre-app" in argv:
            pre = [x.strip() for x in argv[argv.index("--pre-app") + 1].split(",") if x.strip()]
        pkg = None
        if "--package" in argv:
            pkg = argv[argv.index("--package") + 1].strip() or None
        if not req:
            print("usage: page-nodes-verdict.py --dir EV --require ui-open.xml [--pre-app ui-ready.xml] [--package com.example.app] [--json]", file=sys.stderr)
            return 3
        r = verdict_for_dir(d, req, pre, pkg)
        if "--json" in argv:
            print(json.dumps(r))
        else:
            for j in r["judged"]:
                print("%-8s %s  %s" % (j["verdict"], j["dump"], j["reason"]))
            for f in r.get("pre_app", []):
                print("SKIPPED  %s  taken before the app is on screen, so it cannot show what the page exposes" % f)
            for f in r["out_of_scope"]:
                print("SKIPPED  %s  not named as a page dump by this gate, so it is not judged" % f)
            print("VERDICT: %s" % r["verdict"])
            print("reason: %s" % r["reason"])
        return EXIT[r["verdict"]]
    dump_path = None
    expect = None
    as_json = "--json" in argv
    i = 0
    while i < len(argv):
        if argv[i] == "--dump":
            i += 1
            dump_path = argv[i]
        elif argv[i] == "--expect":
            i += 1
            expect = argv[i]
        i += 1
    if not dump_path:
        print("usage: page-nodes-verdict.py --dump ui.xml [--expect TEXT] [--json] | --self-test", file=sys.stderr)
        return 3
    try:
        with open(dump_path, encoding="utf-8", errors="replace") as fh:
            text = fh.read()
    except OSError as e:
        r = {"verdict": COULD_NOT_RUN, "reason": "the dump could not be read: %s" % e, "nodes": 0, "with_text": 0}
    else:
        r = verdict(text, expect)
    if as_json:
        print(json.dumps(r))
    else:
        print("VERDICT: %s" % r["verdict"])
        print("reason: %s" % r["reason"])
    return EXIT[r["verdict"]]


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
