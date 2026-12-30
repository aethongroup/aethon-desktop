#!/usr/bin/env python3
"""Capture IDENT's own screens from the installed package, on the emulator.

Why this exists: the build gate proves the app opens. It does not prove what the screens look
like, and "it opens" has already been true of a package whose screens were missing. So this
drives the real package - the published APK, installed as a user installs it - taps the app's
own navigation by the text it renders, and captures each screen.

Two sets, in this order:

  at-rest/  the app as it arrives: every screen with nothing in it. True, and kept for the
            record, but a dashboard of zeros shows an app that has not been used rather than one
            that works.
  frames/   the app in use. The harness adds two templates from the built-in library and runs the
            approval one twice: the first run is taken to a decision, the second is left waiting so
            the queue is photographed with a real decision in it and the dashboard is photographed
            with a real count against Waiting for approval. Then it takes that decision and
            photographs what it left behind - real counts on the dashboard, real rows in the audit
            log, real numbers in Data.

  Only "Approval gate" is driven to a run, because in this package it is the only template the
  device engine can carry to the end: "Filter, sort and total a list" stops at its first node
  (data.filter is not implemented on device) and "Lead router (hot or cold)" starts on a webhook,
  which needs the server. All three are labelled "Runs on this device" on the Templates screen.

It taps by accessibility text first and falls back to geometry only when the text is not in the
tree, and it says which one it used, because a frame taken at the wrong place is worse than no
frame.

When this harness fails, the app was right and the instrument was wrong six times in a row on
2026-12-13: a stale dump read as a screen that did not change, a language list read as missing because
the wanted entry was above the visible part, an Arabic tab searched for by its English name, a language
control tapped where it had been before the page mirrored, a tap computed while the keyboard was still
up, and a screen whose control was in front of the camera. On 2026-12-14 three more runs paid for three
more sentences about one list: a card title reported "on screen at y=0" when the node had no area and was
nowhere (49330236848), the card's button looked for under a name this build does not use - it renders
"Run here", not "Use this template" (49333126694), and the card found and then not findable because the
Templates list re-renders when the search box's filter clears (49337017736). Each of those is fixed
where it happened; the sentence that covers all three is that this list moves, so nothing is pressed
from a reading that was not taken immediately before the press. Suspect this file first. Every failure now
prints what the screen actually said, so the next reader does not have to take a screenshot by hand to
find out. Every step that must have happened is read back off the screen before the next one runs:
a frame of the wrong screen is worse than a red run.
"""

import os
import re
import subprocess
import sys
import time

PKG = "app.sentrix"

# The emulator's own screen size, filled in by main().
W = 0
H = 0
# How each nav button was reached, for the closing line of the log.
USED = {}
TEMPLATE_TITLES = []


def sh(cmd, check=True, binary=False):
    r = subprocess.run(cmd, shell=True, capture_output=True)
    if check and r.returncode != 0:
        sys.stderr.write("FAIL: %s\n%s\n" % (cmd, r.stderr.decode("utf-8", "replace")[-800:]))
        raise SystemExit(1)
    return r.stdout if binary else r.stdout.decode("utf-8", "replace")


NODE = re.compile(r"<node\b[^>]*>")
ATTR = re.compile(r'([\w-]+)="([^"]*)"')
BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")


def nodes(xml):
    """Every node in a uiautomator dump, with its centre."""
    out = []
    for m in NODE.finditer(xml):
        d = dict(ATTR.findall(m.group(0)))
        b = BOUNDS.search(d.get("bounds", ""))
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        # A node the WebView reports without laying it out. It has no area, no position and no tap, and
        # its centre came out as (0,0) - which is how run 49330236848 reported a card title "on screen at
        # y=0" while the screen showed another card, then found no button under a title that was not
        # anywhere. Zero-area is not "present and near the top"; it is not present.
        if x2 <= x1 or y2 <= y1:
            continue
        d["cx"], d["cy"] = (x1 + x2) // 2, (y1 + y2) // 2
        out.append(d)
    return out


def editables(xml):
    """Centres of every node the dump reports as an editable text field.

    THE SEARCH BOX IS FOUND BY WHAT IT IS, NOT BY WHAT IT SAYS. Until 2026-12-30 add_template looked for a
    node whose text read "Search templates" - a translated label, in a fleet that ships 98 languages, so the
    day that string was translated the lookup would find nothing and the frame would photograph whatever
    screen the search never filtered. A field is an android.widget.EditText; that is a property of the node,
    and a dump carries it whatever language the placeholder is in.

    Why a class and not an id: this app's page is not in this repository - there is no search input in
    ident-web, and the string "Search templates" appears nowhere in the tree but this harness - so there is
    no id here to name with evidence, and a guessed id would be worse than a class.
    """
    return [(d["cx"], d["cy"]) for d in nodes(xml)
            if (d.get("class") or "").endswith("EditText") and d.get("enabled", "true") != "false"]


def hits(xml, want):
    """Centres of every node whose visible text or accessibility label reads as `want`.

    Compared after norm(), so what a dump carries and nobody sees - bidi marks inside an Arabic label, a
    non-breaking space, a full-width form - cannot make a control look absent. Every label comparison in
    this harness goes through here, so the rule is one line rather than one per call site.
    """
    w = norm(want)
    out = []
    for d in nodes(xml):
        if norm(d.get("text")) == w or norm(d.get("content-desc")) == w:
            out.append((d["cx"], d["cy"]))
    return out


def norm(s):
    """A label as a person reads it: what a dump may carry that nobody sees taken out.

    A dump of a native list can carry bidi marks and other format characters inside an Arabic label, and
    an exact string compare then says the entry is not there while it sits in front of the camera. The
    Arabic pass failed on every run today for want of this, and it was reported as a red about the app.
    """
    import unicodedata
    s = unicodedata.normalize("NFKC", s or "")
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Cf")
    return " ".join(s.split()).strip().casefold()


def hits_norm(xml, want):
    """Centres of every node whose text or accessibility label reads as `want`.

    Two forms are accepted for the same reason: a right-to-left label can come out of the accessibility
    tree in visual order, which is the logical string reversed. العربية read that way is ةيبرعلا, and an
    exact compare then says the entry is not on a screen where it is the second row. Run 49317589744 is
    the case: the language list opened, the harness counted its rows, walked it to the top, and still
    reported no العربية.
    """
    w = norm(want)
    wr = w[::-1]
    out = []
    for d in nodes(xml):
        for key in ("text", "content-desc"):
            v = norm(d.get(key))
            if v and (v == w or v == wr):
                out.append((d["cx"], d["cy"]))
                break
    return out


def by_role(xml, role_words):
    """Every node whose class names a role, with its own text, in screen order.

    A control is found by what it is, never by the word it happens to show. This app speaks 98 languages:
    a locator that looks for the text "English" works in exactly one of them, and the first Arabic pass
    proves it. The role does not change with the language; the label does, and the label is asserted
    separately below.
    """
    out = []
    for d in nodes(xml):
        cls = (d.get("class") or "").lower()
        if any(w in cls for w in role_words):
            out.append(d)
    return out


def labels(xml):
    """Everything on the screen a person could read, one string, for substring checks."""
    out = []
    for d in nodes(xml):
        for key in ("text", "content-desc"):
            v = (d.get(key) or "").strip()
            if v:
                out.append(v)
    return out


def nearest_text(xml, point):
    """What the screen says at the place a control was expected.

    A failure that names only what was on the screen still leaves the reader guessing what the control
    they wanted is called now. This names the thing at that place, which is one line and ends it.
    """
    best = None
    for d in nodes(xml):
        t = (d.get("text") or "").strip()
        if not t:
            continue
        dist = (d["cx"] - point[0]) ** 2 + (d["cy"] - point[1]) ** 2
        if best is None or dist < best[0]:
            best = (dist, t)
    return best[1] if best else None


def screen_size():
    out = sh("adb shell wm size")
    m = re.search(r"(\d+)x(\d+)", out)
    return int(m.group(1)), int(m.group(2))


def dump(attempts=3):
    """Read the screen, and never hand back the previous screen.

    uiautomator refuses to dump while a window is animating or a native list is opening, and when it
    refuses it leaves the old file on the device - so reading the file anyway returns the screen from
    before the tap, which reads as "the tap did nothing". The old file is removed first, the dump's own
    words are checked, and a screen that could not be read comes back empty instead of stale.
    """
    for _ in range(attempts):
        sh("adb shell rm -f /sdcard/ui.xml", check=False)
        out = sh("adb shell uiautomator dump /sdcard/ui.xml", check=False)
        xml = sh("adb shell cat /sdcard/ui.xml", check=False)
        if "dumped to" in out and "<hierarchy" in xml:
            return xml
        time.sleep(0.8)
    return ""


def tap(x, y, settle=1.3):
    sh("adb shell input tap %d %d" % (x, y))
    time.sleep(settle)


def shot(path):
    with open(path, "wb") as f:
        f.write(sh("adb exec-out screencap -p", binary=True))
    size = os.path.getsize(path)
    if size < 20000:
        fail("frame %s is only %d bytes - a blank frame is not a frame" % (path, size))
    return size


def fail(msg, outdir=None):
    """Stop with this program's own words, and leave the evidence that shows why."""
    sys.stderr.write("FAIL: %s\n" % msg)
    if outdir:
        try:
            sh("adb exec-out screencap -p > %s/_fail.png" % outdir, check=False)
            with open(os.path.join(outdir, "_fail.xml"), "w") as f:
                f.write(dump())
        except Exception:
            pass
    raise SystemExit(1)


def expect(xml, needle, why, outdir):
    if not any(needle in v for v in labels(xml)):
        fail("%s (looked for %r on the screen)" % (why, needle), outdir)


def count_of(xml, needle):
    return sum(1 for v in labels(xml) if needle in v)


def button_texts(xml):
    """Every button's own text on this screen, in reading order. A failure names these."""
    out = []
    for m in re.finditer(r'<node[^>]*class="[^"]*Button[^"]*"[^>]*>', xml or ""):
        t = re.search(r'text="([^"]*)"', m.group(0))
        if t and t.group(1).strip():
            out.append(t.group(1).strip())
    return out

def find_scroll(want, tries=8):
    """Find a label that may be below the fold, instead of calling it absent because it is not on screen.

    The language list taught this the hard way: "not on the visible part of a scrollable list" and "not
    in the list" are two different facts, and a harness that reads the first as the second reports the
    app missing something it has. This scrolls the page down and then back up, and only returns nothing
    after the whole page has been passed.
    """
    xml = dump()
    if hits(xml, want):
        return xml, hits(xml, want)
    for direction in (0.72, 0.30), (0.30, 0.72):
        for _ in range(tries):
            sh("adb shell input swipe %d %d %d %d 300" % (W // 2, int(H * direction[0]),
                                                          W // 2, int(H * direction[1])))
            time.sleep(0.8)
            xml = dump()
            if hits(xml, want):
                return xml, hits(xml, want)
    return xml, []


def nav(name, outdir):
    """Tap a nav button by its own text. A tab that is not on the screen is a finding, not a coordinate.

    This used to fall back to the button's place in a remembered row. On 2026-12-13 the console page
    became the app's page, the app signed out renders eight tabs with no Settings, and the fallback
    tapped the ninth place - Data - and saved the Data screen as settings.png. A guess dressed as a
    measurement is worse than a refusal: it produces a frame that is labelled with something it is not.
    """
    xml = dump()
    h = hits(xml, name)
    if h:
        USED[name] = "text"
        tap(*h[0])
        return dump()
    where = nearest_text(xml, (W // 2, int(H * 0.10)))
    onscreen = [n for n in ("Workflows", "Templates", "Nodes", "Runs", "Approvals", "Dashboard",
                            "Audit", "Data", "Settings", "Sync", "Backup") if hits(xml, n)]
    fail("there is no %r tab on this screen, so nothing was tapped. The tabs that are here: %s. "
         "Nearest text to where a tab row would be: %r"
         % (name, ", ".join(onscreen) or "none", where), outdir)


def add_template(query, name, outdir):
    """Add one template from the library, through the library's own search box and button."""
    xml = nav("Templates", outdir)
    box = editables(xml)
    if not box:
        # THE LABEL IS THE FALLBACK, NOT THE RULE, and a screen with neither is a refusal rather than a
        # typed frame. Nothing is typed when the box cannot be identified.
        box = hits(xml, "Search templates")
        if box:
            sys.stderr.write("note: no editable node on the Templates screen, so the search box was found "
                             "by its English label - the weaker instrument, and it breaks when translated\n")
    if not box:
        fail("there is no editable field on the Templates screen, so nothing was searched for and no "
             "template was added. A search box resolved from a label alone is one translation from silent.",
             outdir)
    if box:
        tap(*box[0], settle=0.9)
        sh('adb shell input text "%s"' % query.replace(" ", "%s"))
        time.sleep(1.4)
        # The IME is up; ESC closes it on this WebView without navigating back out of the app. The list
        # moves up when the keyboard goes away, so the dump that the tap is computed from is taken after
        # the layout has settled - a tap computed from the keyboard-up layout landed on the card above
        # the one it meant, and run 49146484986 added Webhook to Slack while asking for Lead router.
        sh("adb shell input keyevent 111", check=False)
        time.sleep(1.6)
        xml = dump()
    # The list re-renders under this harness when the search box's filter clears, and three runs each paid
    # one sentence to learn that: 49330236848 found no button under a card that was not on the screen,
    # 49333126694 found the card and then reported it had left, and 49337017736 could not find it again.
    # So the card is waited for in two readings a second apart - a list that still carries it a second
    # later has settled - and the tap is resolved from the reading taken immediately before it, never from
    # the one that settled, because a settled list can still re-render between a dump and a tap.
    def settled(timeout=25.0):
        deadline = time.time() + timeout
        prev = False
        while time.time() < deadline:
            x = dump()
            here = bool(hits(x, name))
            if here and prev:
                return x
            prev = here
            time.sleep(1.0)
        return None

    if settled(timeout=6.0) is None:
        # The list is walked from its own top rather than scrolled in one direction until the card appears.
        # Run 49341213182's own dump shows why: the card's title sat just above the viewport - its category
        # row "Sales" was the first laid-out node at y=128 - and the search box this harness looked for is
        # not in this build's Templates tab at all, so nothing had filtered the list. A loop that only
        # scrolls down walks away from a card that is one small scroll up, and fourteen attempts end in
        # "not in the library" about a card that is there.
        found = None
        for direction, tries in (((0.30, 0.72), 8), ((0.72, 0.30), 16)):
            for _ in range(tries):
                sh("adb shell input swipe %d %d %d %d 400" % (W // 2, int(H * direction[0]),
                                                              W // 2, int(H * direction[1])))
                time.sleep(0.9)
                if settled(timeout=4.0) is not None:
                    found = True
                    break
            if found:
                break
        if not found:
            # Two different findings used to share one sentence here, and the sentence picked the wrong
            # one: on 2.2.55 "Lead router (hot or cold)" is in the catalogue and renders on the screen,
            # and the run still reported the library as missing it. The catalogue is the thing to ask
            # about the catalogue, and the screen is the thing to ask about the screen.
            if name in TEMPLATE_TITLES:
                fail("the template %r is in this package's catalogue and was not on the screen after "
                     "walking the list from its top to its end in two consecutive readings, so nothing "
                     "was pressed. A catalogue name that never appears is a render finding; a card that "
                     "appears with no action under it is a different one and is reported where the press "
                     "is computed." % name, outdir)
            fail("the template %r is not in this package's catalogue: the library was read out of the "
                 "package and does not carry that name, so nothing was pressed. The names it does carry: "
                 "%s" % (name, ", ".join(sorted(TEMPLATE_TITLES)[:14])), outdir)
    # The coordinates are read fresh, immediately before the press, and read again if the card's own
    # button is not on screen: the earlier readings came from a list that was still settling, and one
    # of them tapped the neighbouring card (run 49146484986 added "Webhook to Slack" while asking for
    # "Lead router"). find_scroll below only guarantees the button exists somewhere in the list.
    # The card's own action, by the words this page carries. The Templates tab renders "Run here" for a
    # template this device can run - measured on 2.2.47, where every card in that list carried Run here
    # and the harness looked for a button called "Use this template" that this list does not have, so
    # six attempts ended in "no 'Use this template' button under it could be read" with the buttons
    # sitting in the dump. The page's own source carries all three of these; which one it renders is the
    # page's decision, so the set is read here rather than one of them being assumed.
    CARD_ACTIONS = ("Use this template", "Run here", "Use on this device")
    xml_now = dump()
    action = next((l for l in CARD_ACTIONS if hits(xml_now, l)), None)
    if not action:
        for label in CARD_ACTIONS:
            _xml, found = find_scroll(label)
            if found:
                action = label
                break
    if not action:
        fail("this package's template cards carry none of %s, so the way into a template could not be "
             "named. The buttons on the screen read: %s"
             % (", ".join(repr(l) for l in CARD_ACTIONS), ", ".join(button_texts(xml_now)) or "none"),
             outdir)

    def pressable(reading=None):
        """The target card's own button, from one reading, or nothing if it is not pressable yet.

        The reading can be given: the dump that found the card is the one the button is computed from
        first, because a fresh dump taken a moment later can land after the list has moved again.
        """
        x = reading if reading is not None else dump()
        here = hits(x, name)
        if not here:
            return x, None, None
        ty = here[0][1]
        below = [p for p in hits(x, action) if p[1] > ty]
        if not below:
            return x, ty, None
        b = below[0]
        # The button has to sit inside this card: another card's title between the two would mean it
        # belongs to that card, and more than a card's height away is not this card either.
        between = [h[0][1] for h in (hits(x, n) for n in TEMPLATE_TITLES) if h and ty < h[0][1] < b[1]]
        if between or b[1] - ty > 700:
            return x, ty, None
        return x, ty, b

    xml, title_y, btn = None, None, None
    for _ in range(6):
        time.sleep(0.5)
        # One reading, immediately before the tap. The button's coordinates are only good while the list
        # is not moving, so the reading that produced them is the last thing that happens before the tap.
        xml, title_y, btn = pressable()
        if btn:
            break
        if title_y is not None and title_y < 40:
            # The title is at the very top edge: the card is half scrolled off and its button may belong
            # to the layout above. Move the list a little and read again rather than pressing a guess.
            sh("adb shell input swipe %d %d %d %d 400" % (W // 2, int(H * 0.55), W // 2, int(H * 0.62)))
            time.sleep(0.8)
            continue
        if title_y is None:
            _x = settled(timeout=8.0)
            if _x is None:
                fail("the %r card could not be found in two consecutive readings after it left the screen, "
                     "so nothing was pressed" % name, outdir)
            continue
        # The card is on screen and its button is not: move the list by half a screen and look again.
        sh("adb shell input swipe %d %d %d %d 400" % (W // 2, int(H * 0.66), W // 2, int(H * 0.46)))
        time.sleep(0.8)
    if not btn:
        if title_y is None:
            fail("the %r card left the screen between finding it and pressing it, so nothing was "
                 "pressed" % name, outdir)
        # The card is there and this build gives it no action. That is the template's own answer, not a
        # missing card: index.html renders "Run here" only when every step of the template has a branch
        # in the device engine, and says what the card needs instead when one does not. Lead router
        # (hot or cold) is exactly that on 2.2.55: it starts on a webhook and one more step needs the
        # server, so its card carries no button at all.
        fail("the %r card is on screen at y=%d and this build offers no action under it: %r was not read "
             "in six attempts, so nothing was pressed. A card with no action is a template the device "
             "engine cannot run, not a card that is missing. The buttons on the screen read: %s"
             % (name, title_y, action, ", ".join(button_texts(xml)) or "none"), outdir)
    tap(*btn)
    xml = dump()
    if not hits(xml, "Your workflows"):
        # The Templates tab has two lives. Signed in, a card's action adds the template and the app
        # lands on the workflow list. Signed out, the same tab renders the built-in library, and the
        # only action a card carries there is "Run here", which runs the template on the device and
        # adds nothing. So a signed-out build cannot add a template at all, and saying the tap was lost
        # would send the next person looking for a press that never had anywhere to land.
        if action == "Run here" or hits(xml, "Log in first."):
            fail("the %r card was pressed on a signed-out screen, where its only action is %r: that runs "
                 "the template here and adds nothing to a workflow list. Adding a template needs a "
                 "signed-in console. Nothing was added and the driving below did not run."
                 % (name, action), outdir)
        fail("using %r did not land on the workflow list" % name, outdir)
    # The app says which template it added. Reading that back is the only way to know the tap landed on
    # the card it meant, and a name that differs is a fact about this harness, not about the app.
    added = None
    for v in labels(xml):
        if v.startswith("Added from the template library: "):
            added = v.split(": ", 1)[1].strip()
            break
    if added and added != name:
        fail("the tap meant %r and the app added %r, so the press landed on another card. That is this "
             "harness, not the app: the list was read before it settled." % (name, added), outdir)
    # Read back what was actually added. On 2026-12-13 this step added "Webhook to Slack" while it
    # was asked for "Approval gate" - the tap landed on the neighbouring card - and the run only
    # found out three steps later, when a template that needs the server came back 'status: failed'.
    # The added workflow carries the template's own name, so the list says which one it got.
    if not any(name in v for v in labels(xml)):
        seen = [v for v in labels(xml) if len(v) > 3][:12]
        fail("the workflow list does not carry %r after using it, so the tap added something else. What the "
             "list does carry: %s" % (name, "; ".join(seen)), outdir)
    return xml


def run_first_workflow(outdir, what, expected, known):
    """Tap Run on the first workflow card, after checking that card is the one meant.

    The newest workflow is listed first, and the first Run button belongs to the title nearest above
    it. Reading that title back is the difference between running the workflow this harness asked
    for and running whichever card the tap happened to land in.
    """
    xml, runs = find_scroll("Run")
    if not runs:
        fail("no Run button anywhere on the workflow list, so %s could not be started" % what, outdir)
    first_y = runs[0][1]
    above = [(n, hits(xml, n)[0][1]) for n in known if hits(xml, n) and hits(xml, n)[0][1] < first_y]
    if not above:
        fail("the first Run button has no workflow title above it, so %s cannot be named" % what, outdir)
    top = max(above, key=lambda t: t[1])[0]
    if top != expected:
        fail("the first Run button belongs to %r, not %r, so %s would have run the wrong workflow" % (top, expected, what), outdir)
    tap(*runs[0], settle=2.2)
    return dump()


def take_decision(outdir):
    """Press Approve and continue, and read back that the queue is empty."""
    xml = nav("Approvals", outdir)
    xml, buttons = find_scroll("Approve and continue")
    if not buttons:
        fail("no waiting decision to take anywhere on the page, so nothing was approved", outdir)
    tap(*buttons[0], settle=2.6)
    xml = dump()
    expect(xml, "No pending approvals", "the decision was not taken: the queue still has an item", outdir)
    return xml


def capture(outdir, name, sub=""):
    path = os.path.join(outdir, sub, name.lower() + ".png") if sub else os.path.join(outdir, name.lower() + ".png")
    size = shot(path)
    print("frame %-28s %7d bytes" % (os.path.relpath(path, outdir), size))
    return path


def catalog_templates(apk):
    """The template names this package carries, read out of its own assets/catalog.js.

    A name written down in this file is not a fact about the package. On 2026-12-13 this harness failed
    with "the workflow list does not carry 'Lead router (hot or cold)'" and could not say whether the
    template had been renamed, removed, or never existed - three different findings in one sentence, and
    none of them measured. The catalogue ships inside the APK, so the package is asked instead.
    """
    import json as _json
    import tempfile
    import zipfile
    try:
        with zipfile.ZipFile(apk) as z:
            src = z.read("assets/catalog.js").decode("utf-8", "replace")
    except Exception as e:
        return None, "assets/catalog.js could not be read out of the APK: %s" % e
    path = os.path.join(tempfile.mkdtemp(), "catalog.js")
    with open(path, "w") as f:
        f.write(src)
    js = ("global.window = global; require(process.argv[1]);"
          "var c = global.SXCATALOG || {};"
          "console.log(JSON.stringify((c.templates || []).map(function (t) { return t.name; })));")
    r = subprocess.run(["node", "-e", js, path], capture_output=True, text=True)
    if r.returncode == 0:
        try:
            names = _json.loads(r.stdout.strip().splitlines()[-1])
            if names:
                return names, ""
        except Exception:
            pass
    # node may be absent or the file may not be CommonJS-shaped; the catalogue is still the source.
    names = [n.replace('\\"', '"') for n in re.findall(r'name\s*:\s*"((?:[^"\\]|\\.){1,80})"', src)]
    if not names:
        return None, "the catalogue was read but carried no template names"
    return names, "read by pattern, not by running the file"


def read_i18n(apk, code):
    """The words this package uses in one language, read out of its own assets.

    The Arabic pass navigated by English names and photographed whatever was left on the screen: nine
    frames of one screen, because a tab called "Workflows" does not exist in an Arabic page. The
    translations ship inside the APK, so the package is asked what it calls its own tabs.

    It has to be asked in the right place. This package keeps two tables and the page wins where it has
    a line: assets/i18n.js says "Workflows" is سير العمل, while the page's own table in assets/index.html
    says الأتمتة, and the tab row renders الأتمتة. Run 49328292096 asked i18n.js, tapped for a tab called
    سير العمل on a screen that reads الأتمتة, and reported "there is no 'سير العمل' tab on this screen...
    the tabs that are here: none" - with all eight tabs in front of the camera. So both tables are read
    out of the same APK and the page's lines are laid over the dictionary.
    """
    import json as _json
    import re as _re
    import zipfile
    try:
        with zipfile.ZipFile(apk) as z:
            src = z.read("assets/i18n.js").decode("utf-8", "replace")
            try:
                page = z.read("assets/index.html").decode("utf-8", "replace")
            except Exception:
                page = ""
    except Exception as e:
        return None, "assets/i18n.js could not be read out of the APK: %s" % e
    i = src.find("DICT")
    if i < 0:
        return None, "assets/i18n.js carries no DICT"
    j = src.find("{", i)
    try:
        d, _ = _json.JSONDecoder().raw_decode(src, j)
    except Exception as e:
        return None, "the DICT in assets/i18n.js could not be parsed: %s" % e
    if code not in d:
        return None, "the DICT carries no %r (it carries %d languages)" % (code, len(d))
    words = dict(d[code])
    if page:
        # The page's own phrase table, as it writes it: 'English phrase':'translation'. Only lines whose
        # value is in this language's own script are taken, so a run in Arabic picks up the Arabic table
        # and a run in any other language is left with the dictionary it already had.
        def _script(ch):
            return "\u0600" <= ch <= "\u06ff" if code == "ar" else False
        for k, v in _re.findall(r"'([A-Za-z][A-Za-z0-9 ,.()/&+:-]{0,60})':\s*'([^']{1,200})'", page):
            if any(_script(c) for c in v):
                words[k] = v
    return words, ""


def runnable_templates(xml, names):
    """The cards on this screen that carry their own action, in screen order, as (name, title y).

    The Templates tab renders "Run here" under a card only when every step of that template has a
    branch in the device engine, and renders what the card needs instead when one does not
    (index.html, sxDeviceLabel). So the page is the authority on what can be added here, and the
    catalogue is only the authority on what exists. The two are not the same list, and treating them
    as one is what made a run report a card it was looking at as missing.
    """
    titles = []
    for n in names:
        for (x, y) in hits(xml, n):
            titles.append((y, n))
    titles.sort()
    buttons = sorted(hits(xml, "Run here"))
    out = []
    for i, (y, n) in enumerate(titles):
        below = titles[i + 1][0] if i + 1 < len(titles) else y + 100000
        if any(y < b[1] < below for b in buttons):
            out.append((n, y))
    return out


def pick_template(names, needle, outdir):
    """The package's own name for the template this run means, or a failure that names the library."""
    for n in names:
        if needle.lower() in n.lower():
            return n
    fail("nothing this device can add matches %r, so no template was added. What it can add: %s"
         % (needle, ", ".join(sorted(names)[:14])), outdir)

def set_language(current_label, wanted_labels, outdir, why, anchor=None, settings_label="Settings"):
    """Pick a language in the app's own control on Settings, the way a person does.

    The app reads localStorage 'sx-app-lang' at boot and offers the choice in Settings, so this taps the
    select in the Language card - the lower of the two on the screen, because the header carries one too -
    then picks the wanted entry from the list that opens. It reads the page back afterwards: a tap that
    landed on the header picker and changed nothing must not be reported as a language change, and a
    language list that never opened is the harness, not the app.
    """
    # The screen is reached by the word the app uses for it now. Switching language reloads the page, so
    # the return trip starts from wherever the reload left the app, and it has to find Settings again
    # before the control it remembers can be tapped - run 49144035522 tapped the remembered point on a
    # screen that was no longer Settings and reported the language list as absent.
    # The control is found where this build keeps it, not where the last build kept it. The old app
    # offered the language in a Settings card; the console page keeps one in the header, on every screen,
    # and has no Settings tab at all when signed out. So the screen is read first and the control is
    # looked for where the person is; Settings is only visited when the control is not here and this
    # build has such a tab.
    xml = dump()
    if not anchor:
        # The combobox is the control, in every language; the word on it is the label, checked after.
        boxes = by_role(xml, ("spinner", "combobox", "dropdown"))
        if not boxes and hits(xml, settings_label):
            xml = nav(settings_label, outdir)
            boxes = by_role(xml, ("spinner", "combobox", "dropdown"))
    if not xml:
        sys.stderr.write("COULD NOT MEASURE: the screen could not be read - uiautomator could not dump the "
                         "window - so the language control was never looked for. That is this harness, not "
                         "the app.\n")
        raise SystemExit(3)
    if anchor:
        # The same control, at the same place. Once the app is in another language the control carries
        # another word, and matching on the word is what broke the return trip on run 49143375277:
        # "no control on Settings carries 'العربية'" on a screen where that control was sitting in front
        # of the camera. A control is identified by what it is, not by the word on it.
        target = anchor
    else:
        # Prefer the combobox found by role; fall back to the label only as a second reading, and say
        # which one was used so a run in another language cannot pass by accident.
        opts = [(b["cx"], b["cy"]) for b in by_role(xml, ("spinner", "combobox", "dropdown"))]
        if opts:
            USED["language-control"] = "role"
        else:
            # The console page's select carries aria-label="Language", which does not change with the
            # language and is what a screen reader announces. That is a stable attribute, so it is a
            # better locator than the class name the WebView may not expose.
            named = hits(xml, "Language")
            if named:
                opts = named
                USED["language-control"] = "aria-label"
            else:
                opts = hits(xml, current_label)
                if opts:
                    USED["language-control"] = "label"
        if not opts:
            where = nearest_text(xml, (W // 2, int(H * 0.55)))
            fail("no combobox on this screen and nothing carrying %r, so the language could not be changed. "
                 "The text nearest the top of the page reads %r" % (current_label, where), outdir)
        target = sorted(opts, key=lambda p: p[1])[0]
        # The label is the second check, not the locator: the control is the same combobox in every
        # language and the word on it is expected to differ, so a label that is neither of the two this
        # app uses is reported as a finding about the screen rather than used to find the control.
        seen_label = ""
        for d in nodes(xml):
            if (d.get("class") or "").lower().find("spinner") >= 0 or (d.get("class") or "").lower().find("combobox") >= 0:
                seen_label = (d.get("text") or d.get("content-desc") or "").strip()
                break
        print("language control: found by role, label reads %r (wanted one of %r)" % (seen_label, [current_label] + list(wanted_labels)))
    tap(*target, settle=1.5)
    xml = dump()
    # Did a chooser open at all? "No list appeared" and "the list is open without العربية in it" are two
    # different findings, and this harness reported the second for screens where the first was true. The
    # rows are counted by what they are - a list of language rows is a CheckedTextView per language - not
    # by any word on them, so the count reads the same in every language. FERRY met the same shape today:
    # a language list that never opened because the control's target had moved.
    # The first dump after the tap is kept unconditionally. Three runs went into guessing what the list
    # shows when it opens - whether العربية is there, and in which order - and each guess cost a boot.
    # The list opens at the selected entry, so the answer is in this dump and nowhere else.
    try:
        with open(os.path.join(outdir, "chooser-first.xml"), "w") as f:
            f.write(xml)
    except Exception:
        pass
    rows = len(by_role(xml, ("checkedtextview", "radiobutton")))
    if rows < 3:
        try:
            sh("adb exec-out screencap -p > %s/chooser-did-not-open.png" % outdir, check=False)
            with open(os.path.join(outdir, "chooser-did-not-open.xml"), "w") as f:
                f.write(xml)
        except Exception:
            pass
        sys.stderr.write("COULD NOT MEASURE: the language control was tapped and no chooser opened - %d row(s) "
                         "of a list on the screen. What was there: %s. Kept as chooser-did-not-open.png and "
                         ".xml. That is this harness, not the app.\n"
                         % (rows, ", ".join(sorted(set(labels(xml)))[:20])))
        raise SystemExit(3)
    found = None
    for label in wanted_labels:
        h = hits_norm(xml, label)
        if h:
            found = h[0]
            break
    if not found:
        # a native chooser can take a moment to paint after the select is tapped
        time.sleep(2.0)
        xml = dump()
        for label in wanted_labels:
            h = hits_norm(xml, label)
            if h:
                found = h[0]
                break
    if not found:
        # The list opens scrolled to the language the app is in, and this page's own list starts
        # [['en','English'],['ar','العربية'], ...] - so العربية is the row above the top of a list opened on
        # English. Go to the top first, with the finger moving down (which reveals what is above) until the
        # screen stops changing: a loop that only alternated directions walked past the top on every run.
        for _ in range(12):
            before = labels(xml)
            sh("adb shell input swipe %d %d %d %d 900" % (W // 2, int(H * 0.35), W // 2, int(H * 0.75)))
            time.sleep(0.6)
            xml = dump()
            for label in wanted_labels:
                h = hits_norm(xml, label)
                if h:
                    found = h[0]
                    break
            if found or labels(xml) == before:
                break
    if not found:
        # Then down through the list, once, in case the entry sorts below the one the app is in.
        for _ in range(14):
            sh("adb shell input swipe %d %d %d %d 900" % (W // 2, int(H * 0.70), W // 2, int(H * 0.30)))
            time.sleep(0.6)
            xml = dump()
            for label in wanted_labels:
                h = hits_norm(xml, label)
                if h:
                    found = h[0]
                    break
            if found:
                break
    if not found:
        seen = ", ".join(sorted(set(labels(xml)))[:24]) if xml else "(the screen could not be read at all)"
        try:
            sh("adb exec-out screencap -p > %s/language-not-opened.png" % outdir, check=False)
            with open(os.path.join(outdir, "language-not-opened.xml"), "w") as f:
                f.write(xml)
        except Exception:
            pass
        sys.stderr.write("COULD NOT MEASURE: after tapping the language control the list carried none of %s, "
                         "so the language was never changed. What was on the screen instead: %s. The screen "
                         "and the dump are kept as language-not-opened.png and language-not-opened.xml. "
                         "That is this harness, not the app.\n" % (wanted_labels, seen))
        raise SystemExit(3)
    tap(*found, settle=3.0)
    xml = dump()
    arabic = sum(1 for v in labels(xml) if re.search(r"[\u0600-\u06FF]", v))
    if why == "ar" and arabic < 3:
        fail("the app was asked for Arabic through its own control and the screen came back with %d Arabic "
             "label(s) on it, so the language did not change" % arabic, outdir)
    if why == "en" and arabic > 3:
        fail("the app was asked for English through its own control and %d Arabic label(s) are still on the "
             "screen, so the language did not change back" % arabic, outdir)
    print("language now %s (%d Arabic label(s) on the screen)" % (why, arabic))
    return target

def main():
    global W, H
    if len(sys.argv) < 3:
        sys.stderr.write(__doc__)
        return 2
    apk, outdir = sys.argv[1].strip(), sys.argv[2]
    # Refuse an empty or missing path here, in this program's own words. Left to adb, an empty
    # argument makes the install line read "adb install -r -g " and adb answers
    # "filename doesn't end .apk or .apex: -g", which names the wrong problem and sends whoever
    # reads the log looking for a bad APK instead of a bad argument.
    if not apk:
        sys.stderr.write("FAIL: no APK path was given (argument 1 is empty). Nothing was installed and no frame was taken.\n")
        return 1
    if not apk.endswith(".apk"):
        sys.stderr.write("FAIL: the APK path does not end .apk: %r\n" % apk)
        return 1
    if not os.path.isfile(apk):
        sys.stderr.write("FAIL: the APK path does not exist on this runner: %r (cwd %s)\n" % (apk, os.getcwd()))
        return 1
    at_rest = os.path.join(outdir, "at-rest")
    os.makedirs(at_rest, exist_ok=True)
    print("installing %s (%d bytes) from %s" % (apk, os.path.getsize(apk), os.getcwd()))

    # No -g: this platform-tools' adb treats -g as the filename and refuses with "filename doesn't end
    # .apk". IDENT asks for no runtime permission it needs granted ahead of time.
    sh("adb install -r %s" % apk)
    sh("adb shell am force-stop %s" % PKG, check=False)
    sh("adb shell am start -n %s/.MainActivity" % PKG)
    time.sleep(8)

    W, H = screen_size()
    print("screen %dx%d" % (W, H))

    # 1. The app as it arrives, for the record - the tabs this build actually renders. The console page
    #    keeps Settings, Billing and Company login back until a person is signed in, so a signed-out run
    #    photographs eight and says so by name rather than failing on the three it cannot reach.
    #
    #    The tab bar is waited for, not assumed. On run 49306081060 the first read landed before the page
    #    had painted, so the loop called "Workflows" absent from a build that renders it - and the same
    #    sentence listed Workflows among the tabs that were there. A missing name is read twice, two
    #    seconds apart, before it is called missing, and a tab bar that never paints stops the run
    #    instead of producing a set of frames that quietly lacks a screen.
    def tab_bar(timeout=45.0):
        deadline = time.time() + timeout
        while True:
            xml = dump()
            if hits(xml, "Workflows") or hits(xml, "Templates"):
                return xml
            if time.time() >= deadline:
                fail("the console's tab bar never painted in %.0f s, so no screen could be named" % timeout, outdir)
            time.sleep(1.5)

    tab_bar()
    for name in ["Workflows", "Templates", "Nodes", "Runs", "Approvals", "Dashboard", "Audit",
                 "Data", "Settings"]:
        xml = dump()
        if not hits(xml, name):
            time.sleep(2.0)
            xml = dump()
        if not hits(xml, name):
            print("not in this build signed out: %s (the tabs here are %s)"
                  % (name, ", ".join(n for n in ["Workflows", "Templates", "Nodes", "Runs", "Approvals",
                                                 "Dashboard", "Audit", "Data", "Settings", "Billing",
                                                 "Company login"] if hits(xml, n))))
            continue
        nav(name, at_rest)
        capture(at_rest, name)

    # 1b. The same screens in Arabic, because Arabic is how he uses the app and a screen that only works
    #     in English is the defect he has caught before. Switched through the app's own control, read back
    #     from the page, then switched back so the driving below still matches its English labels.
    at_rest_ar = os.path.join(outdir, "at-rest-ar")
    os.makedirs(at_rest_ar, exist_ok=True)
    arabic, why_ar = read_i18n(apk, "ar")
    if not arabic:
        sys.stderr.write("COULD NOT MEASURE: the Arabic labels this package uses could not be read (%s), so "
                         "the Arabic screens were not photographed. That is this harness, not the app.\n"
                         % why_ar)
        raise SystemExit(3)
    # The chooser's own label for Arabic, read out of chooser-first.xml on run 49325286658: the list it
    # opens with reads English, عربي, Afrikaans, Azərbaycan ... - so the entry is "عربي" there, not the
    # "العربية" the page's own option list carries. Four runs went looking for the page's spelling inside a
    # list that never shows it; the dump settled it, and all three spellings are accepted now.
    lang_anchor = set_language("English", ["عربي", "العربية", "Arabic"], at_rest_ar, "ar")
    print("the package's own Arabic words for the tabs: %s"
          % ", ".join("%s=%s" % (n, arabic.get(n, n)) for n in
                      ["Workflows", "Templates", "Nodes", "Runs", "Approvals", "Dashboard", "Audit",
                       "Data", "Settings"]))
    # A screen this build does not render signed out is named and skipped, exactly as in English: the
    # Arabic loop used to tap every name it had and would have failed on Settings, which a signed-out
    # console page does not carry in either language.
    for name in ["Workflows", "Templates", "Nodes", "Runs", "Approvals", "Dashboard", "Audit",
                 "Data", "Settings"]:
        want = arabic.get(name, name)
        xml = dump()
        if not hits(xml, want):
            time.sleep(2.0)
            xml = dump()
        if not hits(xml, want):
            print("not in this build signed out, in Arabic: %s (%r is not on the screen)" % (name, want))
            continue
        nav(want, at_rest_ar)
        capture(at_rest_ar, name)
    # The return trip finds the control by what it is: the language selector, which in an Arabic page
    # reads العربية - the language's own name for itself. The remembered point cannot be used here,
    # because the page mirrors in Arabic and the control moves to the other side of the screen; run
    # 49145176127 tapped that old point on a Settings screen that was reading العربية all along.
    set_language("العربية", ["English", "الإنجليزية"], at_rest_ar, "en",
                 settings_label=arabic.get("Settings", "Settings"))

    # A signed-out build has nothing to drive. Adding a template, running a workflow and taking a
    # decision all need an account, and the Templates tab a signed-out console shows is the built-in
    # library, where the only action a card carries is "Run here": that runs the template on the device
    # and adds nothing to a workflow list. So the at-rest frames above are the whole of what this build
    # can be asked for, and the driving below is skipped with a line that says so. Asking it anyway is
    # what stopped the run on 2.2.55, and the sentence it stopped with named the library instead of the
    # screen. A signed-in set needs a session, not a harness change.
    _probe = dump()
    if hits(_probe, "Log in first.") or hits(_probe, "Log in first, then pick a workflow."):
        print("SIGNED OUT: no account on this build, so no workflow, run or decision can be driven and "
              "the driving steps were not attempted. The at-rest frames are the whole of what a "
              "signed-out console offers.")
        return 0

    # 2. Drive it. A second workflow is saved and left unrun so the list is not one row, then the
    #    approval template is run, taken to a decision, and run again so that a decision is really
    #    waiting when the queue and the dashboard are photographed.
    # The library's own names, out of the package, rather than names written down in this file.
    names, how = catalog_templates(apk)
    if not names:
        sys.stderr.write("COULD NOT MEASURE: %s. No template was added and the driving below did not run.\n" % how)
        raise SystemExit(3)
    TEMPLATE_TITLES[:] = list(names)  # the band check below needs every card title, not just the two used
    print("the package carries %d template(s)%s" % (len(names), (" (%s)" % how) if how else ""))
    # Which of those names this device can add is the page's answer, not the catalogue's. A card
    # carries "Run here" only when the engine has a branch for every step, so a name matched out of the
    # catalogue can land on a card with no action under it - which is what Lead router is on 2.2.55, and
    # what made this harness report a card that was on the screen as missing from the library.
    xml = nav("Templates", outdir)
    runnable = runnable_templates(xml, names)
    for _ in range(6):
        if len(runnable) >= 2:
            break
        sh("adb shell input swipe %d %d %d %d 400" % (W // 2, int(H * 0.72), W // 2, int(H * 0.32)))
        time.sleep(0.9)
        xml = dump()
        runnable = runnable_templates(xml, names)
    runnable_names = [n for n, _ in runnable]
    if len(runnable_names) < 2:
        fail("this build offers an action on %d template card(s), so two templates could not be added "
             "and the driving below did not run. The cards that do carry one: %s"
             % (len(runnable_names), ", ".join(runnable_names) or "none"), outdir)
    print("this device can add %d of the %d template(s): %s"
          % (len(runnable_names), len(names), ", ".join(runnable_names)))
    gate = pick_template(runnable_names, "Approval gate", outdir)
    lead = next(n for n in runnable_names if n != gate)
    add_template(lead, lead, outdir)
    add_template(gate, gate, outdir)
    known = [gate, lead]
    xml = run_first_workflow(outdir, "the approval workflow", gate, known)
    expect(xml, "status: waiting_approval", "the approval workflow did not stop at its approval", outdir)
    take_decision(outdir)
    xml = nav("Runs", outdir)
    if count_of(xml, "status: success") != 1:
        fail("the approved run did not finish: expected one finished run, saw %d" % count_of(xml, "status: success"), outdir)

    xml = nav("Workflows", outdir)
    xml = run_first_workflow(outdir, "the second approval run", gate, known)
    expect(xml, "status: waiting_approval", "the second approval run did not stop at its approval", outdir)

    # 3. The app in use, with that second decision still waiting.
    xml = nav("Approvals", outdir)
    expect(xml, "Approve and continue", "the approval queue is not showing the waiting decision", outdir)
    capture(outdir, "Approvals")
    xml = nav("Dashboard", outdir)
    capture(outdir, "Dashboard")

    # Take the decision, then photograph what it left behind.
    take_decision(outdir)

    xml = nav("Runs", outdir)
    if count_of(xml, "status: success") != 2:
        fail("expected two finished runs on the Runs screen, saw %d" % count_of(xml, "status: success"), outdir)
    capture(outdir, "Runs")
    xml = nav("Audit", outdir)
    expect(xml, "Run finished", "the audit log has no finished run in it", outdir)
    capture(outdir, "Audit")
    xml = nav("Data", outdir)
    if count_of(xml, "2 stored on this device") < 2:
        fail("Data does not show two workflows and two runs stored on the device", outdir)
    capture(outdir, "Data")
    xml = nav("Workflows", outdir)
    expect(xml, "Approval gate", "the workflow list does not carry the added template", outdir)
    expect(xml, "Filter, sort and total a list", "the workflow list does not carry the added template", outdir)
    capture(outdir, "Workflows")
    # Navigating away and back rebuilds the screen, so the library is whole again, not filtered.
    xml = nav("Templates", outdir)
    expect(xml, "Webhook to Slack", "the template library came back filtered", outdir)
    capture(outdir, "Templates")
    nav("Nodes", outdir)
    capture(outdir, "Nodes")
    nav("Settings", outdir)
    capture(outdir, "Settings")

    # 4. The same screens in the other theme. The emulator's phone theme is dark, so the frames
    #    above are dark; these are the light ones. The theme is set from Settings, which is the
    #    control that exists in this package.
    xml = nav("Settings", outdir)
    xml, light = find_scroll("Light")
    if not light:
        fail("the Settings screen has no Light button anywhere on the page, so the light frames were "
             "not taken", outdir)
    tap(*light[0], settle=1.6)
    nav("Dashboard", outdir)
    capture(outdir, "Dashboard-light")
    nav("Templates", outdir)
    capture(outdir, "Templates-light")
    xml = nav("Settings", outdir)
    dark = hits(xml, "Dark")
    if dark:
        tap(*dark[0], settle=1.6)

    print("tapped by: %s" % ", ".join("%s=%s" % (k, v) for k, v in USED.items()))
    frames = sorted(os.listdir(at_rest)) + sorted(f for f in os.listdir(outdir) if f.endswith(".png"))
    print("captured %d frames" % len(frames))
    return 0


if __name__ == "__main__":
    sys.exit(main())
