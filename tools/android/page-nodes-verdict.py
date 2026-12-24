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
    print("\n%d fixtures, %s" % (len(FIXTURES), "all correct" if failures == 0 else "%d failing" % failures))
    return 0 if failures == 0 else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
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
