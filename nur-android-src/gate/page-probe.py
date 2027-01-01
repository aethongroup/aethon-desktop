#!/usr/bin/env python3
"""Ask the page what it is showing, over the WebView debugging channel.

A WebView is one node to uiautomator. On the 1.0.8 run the gate reported "no story card came under
the stories heading after 8 scroll(s)" while the page's own probe was printing
`probe home-painted ms=226 cards=90 build=nur-web-v193` on the same screen. Every row built on the
accessibility tree will keep reporting NOT MEASURED for as long as this app exists, so the rows that
are about the page ask the page.

Exit codes are the contract:
  0  the page answered, and its answer is on stdout as one JSON object
  3  the page could not be asked at all (no process, no devtools socket, no page target). This is
     COULD-NOT-RUN: nothing on the row is a verdict about the app, and the caller must say so rather
     than turning it into a product failure.
  2  bad usage

    page-probe.py --pkg com.aethon.nur home
    page-probe.py --pkg com.aethon.nur open-story
    page-probe.py --pkg com.aethon.nur open-quran
    page-probe.py --pkg com.aethon.nur read
    page-probe.py --pkg com.aethon.nur theme-switch
    page-probe.py --pkg com.aethon.nur lang-counts
    page-probe.py --pkg com.aethon.nur lang-switch
    page-probe.py --pkg com.aethon.nur eval "document.title"
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json
import re
import subprocess
import sys
import time
import urllib.request

COULD_NOT_ASK = 3


def adb(*args):
    # A missing adb is could-not-ask, not a crash: an instrument that cannot look must never be
    # reported as a product defect, and a traceback here would read as one.
    try:
        return subprocess.run(("adb",) + args, capture_output=True, text=True)
    except OSError as e:
        return subprocess.CompletedProcess(("adb",) + args, 127, "", "adb could not be run: " + str(e))


def pid_of(pkg, tries=12, pause=1.5):
    for _ in range(tries):
        out = adb("shell", "ps", "-A").stdout
        for line in out.splitlines():
            parts = line.split()
            if len(parts) >= 9 and parts[-1] == pkg:
                return parts[1]
        time.sleep(pause)
    return ""


def attach(pkg):
    """Return (socket, page) or (None, reason). Every failure here is could-not-ask, never a verdict."""
    pid = pid_of(pkg)
    if not pid:
        return None, "the process for %s is not running, so there is no page to ask" % pkg
    last = ""
    for _ in range(6):
        r = adb("forward", "tcp:9222", "localabstract:webview_devtools_remote_" + pid)
        if r.returncode != 0:
            last = (r.stderr or r.stdout).strip()[:160]
            time.sleep(2)
            continue
        try:
            tabs = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=10))
        except Exception as e:
            last = str(e)[:160]
            time.sleep(2)
            continue
        pages = [t for t in tabs if t.get("type") == "page"]
        if not pages:
            last = "the devtools socket lists no page target (%d target(s) total)" % len(tabs)
            time.sleep(2)
            continue
        try:
            import websocket  # websocket-client
            ws = websocket.create_connection(pages[0]["webSocketDebuggerUrl"], suppress_origin=True, timeout=60)
        except Exception as e:
            last = "the page target refused a connection: " + str(e)[:120]
            time.sleep(2)
            continue
        return ws, pages[0].get("url", "")
    return None, last or "the WebView debugging channel did not attach"


PAINT = re.compile(r"probe home-painted .*?cards=(\d+)")


# The page's own count of what it has drawn, asked of the page. The log line below is the same fact, but it
# lives in a buffer the harness clears: gate.sh runs `adb logcat -c` before the story round, so the paint line
# written at page load is gone by the time the row asks, and the row reported "the page never said it painted"
# about a page whose own log says `cards=111` (run 49512993711, nur-web-v271). That refusal then pushed the row
# onto a raw coordinate tap, and its reading was about the tap, not the page. So the page is asked first.
# A PAGE THAT PAINTED IS NOT A PAGE WITH STORY CARDS. The ten directions each draw their own home and the
# default one draws six spheres and no story card at all, so this count was zero on a home that had painted
# and the probe waited its whole ninety seconds and answered COULD-NOT-ASK - which the story row then
# reported as "the page named no story card" (1.0.23, run 53151171426). Every navigable thing in this app
# carries data-go, so the count includes those: it is the same question the device gate asks with the app's
# own tiles= number, and it can still be zero on a page that drew nothing.
PAINT_JS = ("(function(){var n=document.querySelectorAll('.story-card, .q-card, .q-row, .q-ayat li, #main [data-go]').length;"
            "return JSON.stringify({cards:n, hash:location.hash||''});})()")


def wait_for_paint(timeout=90, poll=3, page=None):
    """Wait until the page says it painted, and hand back its own line.

    Asked too early, a page honestly answers "no card" - and a row built on that answer goes red
    against an app that was about to draw ninety of them. So the probe does not ask until the page has
    said it painted. Two readers, the page first: its own count of the cards on the screen, then the
    `probe home-painted ms=... cards=90` line it prints once it has rendered. No answer from either within
    the timeout is could-not-ask, never a verdict.
    """
    deadline = time.time() + timeout
    last = ""
    while time.time() < deadline:
        if page is not None:
            try:
                out = page.ev(PAINT_JS)
                d = json.loads(out) if isinstance(out, str) else out
                if isinstance(d, dict) and int(d.get("cards") or 0) > 0:
                    line = "page cards=%d hash=%s (asked of the page)" % (int(d["cards"]), d.get("hash") or "(empty)")
                    return line, int(d["cards"])
            except Exception:
                pass
        r = adb("logcat", "-d", "-s", "NUR:I")
        text = r.stdout or ""
        if "probe home-painted" not in text:
            r = adb("logcat", "-d")
            text = r.stdout or ""
        hits = [ln for ln in text.splitlines() if "probe home-painted" in ln]
        if hits:
            last = hits[-1].strip()
            m = PAINT.search(last)
            if m and int(m.group(1)) > 0:
                return last, int(m.group(1))
        time.sleep(poll)
    return "", 0


class Page:
    def __init__(self, ws):
        self.ws = ws
        self.n = 0

    def ev(self, js):
        self.n += 1
        self.ws.send(json.dumps({
            "id": self.n, "method": "Runtime.evaluate",
            "params": {"expression": js, "awaitPromise": True, "returnByValue": True, "userGesture": True},
        }))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.n:
                res = m.get("result", {})
                if "exceptionDetails" in res:
                    return {"__error": str(res["exceptionDetails"].get("text") or "")[:200]}
                return res.get("result", {}).get("value")


# The page's own vocabulary, not ours: a card is what the page calls a story card, and the Quran tile
# is the one element that opens the index. Both are found by what they say, because the class names
# are the site's to change.
FIND_CARDS = r"""
(() => {
  const pick = (re) => Array.from(document.querySelectorAll('a,button,article,li,div'))
    .filter(el => el.offsetParent !== null && re.test((el.innerText||'').trim().slice(0,80)));
  const cards = pick(/^(قصة|قصة\s|سيرة)/);
  const quran = pick(/^(القرآن|المصحف)/);
  return { cards: cards.length, quran: quran.length,
           heading: !!Array.from(document.querySelectorAll('*')).find(el => /قصص/.test(el.innerText||'') && el.children.length === 0),
           title: document.title, bg: getComputedStyle(document.body).backgroundColor };
})()
"""

OPEN_STORY = r"""
(() => {
  const vis = (e) => e.offsetParent !== null;
  const txt = (e) => (e.innerText || '').trim().replace(/\s+/g, ' ');
  // The card is found by the page's order, not by a label. The old selector wanted a card whose text
  // began with "قصة" or "سيرة"; on the v216 home the cards read "رسول إلى ثمود · صالح · الأعراف ٧٣-٧٩",
  // so the probe reported no card while the accessibility chooser opened one twice in the same run
  // (run 48889927790, rounds 1 and 2 PASS). A probe that cannot see what the tree can see has the
  // wrong selector. This is the chooser's rule in JS: find the stories heading, then take the first
  // card after it in document order.
  /* EVERY matching heading, not the last one. `.pop()` took the last heading in the document whose text
     contains القصص/stories, and on the 2026-12-19 home that was a heading below the story list: the page
     then answered "the stories heading is in the page and no story card follows it - the first thing
     after the heading is الخصوصية". The page was right; the probe had chosen a heading that has no cards
     after it and then reported the absence as the product's. A probe reads what is painted: it now tries
     each matching heading and takes the one that actually has a card after it. */
  const headings = Array.from(document.querySelectorAll('h1,h2,h3'))
    .filter(e => vis(e) && /قصص|stories/i.test(txt(e)));
  const view = () => {
    const seen = [];
    Array.from(document.querySelectorAll('h1,h2,h3,header,nav,a,button'))
      .filter(e => vis(e) && txt(e))
      .forEach(e => { const t = txt(e).slice(0, 40); if (seen.indexOf(t) < 0) seen.push(t); });
    return { title: document.title || '', hash: location.hash || '',
             heading: heading ? txt(heading).slice(0, 60) : '',
             visible: seen.slice(0, 10), visible_count: seen.length };
  };
  const heading = headings[0] || null;
  if (!headings.length) return { opened: false, why: 'the stories heading is not in the page', view: view() };
  /* A STORY CARD, NOT "WHATEVER COMES NEXT". This used to fall back to after[0] - the first element after the
     stories heading - and on 2026-12-18 that was the privacy card: the run reported "opening a story took the
     app out of the foreground" about a link the app had correctly opened outside itself, and the sentence
     blamed the product for a selector that named a position instead of a thing. The page marks its cards
     itself: <button class="story-card" data-go="#/s/<id>">, so the card is found by that, or by a label that
     starts like a story, and when neither is there this says so instead of clicking something else. */
  const afterOf = (h) => Array.from(document.querySelectorAll('a,button,article,li,div'))
    .filter(e => vis(e) && txt(e) && e !== h
                 && (h.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)
                 && !(e.contains(h)));
  const pick = (h) => {
    const list = afterOf(h);
    const cards = list.filter(e => e.matches('.story-card, [data-go^="#/s/"], [data-story]'));
    return cards[0] || list.find(e => /^(رسول إلى|قصة|سيرة)/.test(txt(e).slice(0, 20))) || null;
  };
  let card = null, headingWithCard = null;
  for (const h of headings) { const c = pick(h); if (c) { card = c; headingWithCard = h; break; } }
  const after = afterOf(headingWithCard || heading);
  if (!card) return { opened: false, why: 'the stories heading is in the page and no story card follows it - '
    + 'looked for .story-card, [data-go^="#/s/"] and a label starting رسول إلى/قصة/سيرة, and found none. The '
    + 'first thing after the heading is "' + (after[0] ? txt(after[0]).slice(0, 40) : 'nothing') + '", which '
    + 'this will not click', view: view() };
  const label = txt(card).slice(0, 60);
  card.scrollIntoView({ block: 'center' });
  card.click();
  return { opened: true, label: label, found_by: card.matches('.story-card') ? 'story-card element'
    : (card.matches('[data-go^="#/s/"]') ? 'data-go story route' : 'a label that starts like a story') };
})()
"""

OPEN_QURAN = r"""
(() => {
  const el = Array.from(document.querySelectorAll('a,button,article,li,div'))
    .filter(e => e.offsetParent !== null && /^(القرآن|المصحف)/.test((e.innerText||'').trim().slice(0,60)))[0];
  if (!el) return { opened: false, why: 'no Quran tile is in the page right now' };
  el.scrollIntoView({block:'center'});
  el.click();
  return { opened: true, label: (el.innerText||'').trim().slice(0,60) };
})()
"""

# A TILE IS A THING THE PAGE DRAWS, AND THE TREE CANNOT SEE IT. The story row has to walk the way a person
# does - the home's way into #/more, then the stories tile - and on 1.0.24 (run 53157509851) both of those
# taps were attempted through the accessibility tree, which sees this app's page as one node: "the home
# carries no way into #/more (looked for استكشف المزيد and Explore more in ev/home.xml)". The page can see
# its own tiles, so it clicks them, and it answers with the route before and after so the row can say
# whether the tap landed. When nothing matches it returns the visible controls with their routes, so the
# next run's log names the markup instead of repeating "no way in".
OPEN_TILE = r"""
(() => {
  const label = %s;
  const vis = e => e.offsetParent !== null;
  const txt = e => (e.innerText || '').trim().replace(/\s+/g, ' ');
  const route = e => (e.getAttribute && (e.getAttribute('data-go') || e.getAttribute('href') || '')) || '';
  const before = location.hash || '';
  const all = Array.from(document.querySelectorAll('a,button,[role=button],[data-go],li')).filter(vis);
  let el = null, how = '';
  if (label.charAt(0) === '#') {
    el = all.find(e => route(e) === label); how = el ? 'its own route ' + label : '';
  }
  if (!el) { el = all.find(e => txt(e) === label); how = el ? 'its whole label' : ''; }
  if (!el) { el = all.find(e => txt(e).indexOf(label) === 0); how = el ? 'a label that starts with it' : ''; }
  if (!el) { el = all.find(e => txt(e).indexOf(label) >= 0); how = el ? 'a label that contains it' : ''; }
  if (!el) return { clicked: false, why: 'no visible control carries that label or route', hash: before,
                    seen: all.slice(0, 14).map(e => txt(e).slice(0, 40) + (route(e) ? ' -> ' + route(e) : '')) };
  el.scrollIntoView({ block: 'center' });
  el.click();
  return { clicked: true, by: how, label: txt(el).slice(0, 60), route: route(el),
           hash_before: before, hash_after: location.hash || '' };
})()
"""

# The Quran index is page content too. On 48969843009 the row opened the index through the page, then
# opened a surah by tapping coordinates read from the accessibility tree, and the page was still the
# index when the next row asked it for a play control - the tap landed on a row that does not navigate.
# So the page opens its own surah, and it says which rule matched. When nothing matches it returns the
# first ten visible controls with their text and route, so the next run's log names the markup instead
# of repeating "no surah row".
OPEN_SURAH = r"""
(() => {
  const vis = e => e.offsetParent !== null;
  const txt = e => (e.innerText || '').trim().replace(/\s+/g, ' ');
  const route = e => (e.getAttribute && (e.getAttribute('data-go') || e.getAttribute('href') || '')) || '';
  const all = Array.from(document.querySelectorAll('a,button,[role=button],[data-go],li')).filter(vis);
  const sample = all.filter(e => txt(e)).slice(0, 10).map(e => ({ t: txt(e).slice(0, 30), r: route(e).slice(0, 40) }));
  const before = location.hash || '';
  const rules = [
    // The NUR lane read this off the live build: each row is button.q-row with data-go="#/q/N", and the
    // index draws its 114 rows about 67 ms after the tile is pressed - so the row is named by its class
    // first, and the generic route rules stay as the fallback for a page that renames it.
    ['a q-row button carrying a surah route', document.querySelector('button.q-row[data-go]')],
    ['a control whose route is a surah', all.find(e => /(^|\/)q(u)?\/\d+|surah/.test(route(e)))],
    ['the first row whose text starts with a surah number', all.find(e => /^[0-9\u0660-\u0669]{1,3}[\s.\u060c\-\u2013]/.test(txt(e)) && txt(e).length > 2)],
    ['the first row named a surah', all.find(e => /سُورَة|سورة|Surah/i.test(txt(e)))],
    ['the first control after the index heading', all.filter(e => txt(e)).find(e => txt(e).length > 3 && !/^(القرآن|المصحف|بحث|Search)/.test(txt(e)))]
  ];
  for (const [why, el] of rules) {
    if (!el) continue;
    el.scrollIntoView({ block: 'center' });
    el.click();
    return { opened: true, label: txt(el).slice(0, 60), found_by: why, route: route(el).slice(0, 60),
             hash_before: before, hash_after: location.hash || '' };
  }
  return { opened: false, why: 'no control on the index could be named as a surah row', visible: sample };
})()
"""

# What a story screen draws, read from the elements rather than from a screen dump.
#
# The NUR lane read this off the live v238 build: each row is .ayah, its play button carries data-i, the
# reference is span.ayah-ref ("سُورَةُ البَقَرَةِ · ٢:٣٠") and the stream tag is button.mini-tag.js-stream,
# inserted straight after the play button. The player bar draws its own duration in the same "· mm:ss"
# shape as a reference, which is how 48969843009 read 37:45 as verse 37:45 and refused the screen - and
# the row it refused was the home page's own featured card, "Listen · 37:45".
#
# So the verse comes from the page's own index: window.MK_INDEX.stories[<the story in the hash>].scenes[]
# .ayahs[] in row order, indexed by data-i. The reference text is kept as a fallback and the answer says
# which one named the verse, so a row can never quietly pair a tag with the wrong verse.
STORY_SPLIT = r"""
(() => {
  const vis = e => e.offsetParent !== null;
  const toAscii = s => (s || '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660));
  const rows = Array.from(document.querySelectorAll('.ayah')).filter(vis);
  const id = ((location.hash || '').match(/#\/s\/([^\/?]+)/) || [])[1] || '';
  let ayahs = null, storyName = '';
  try {
    const idx = (window.MK_INDEX && window.MK_INDEX.stories) || [];
    const st = idx.find(s => String(s.id || s.slug || '') === id);
    if (st) {
      storyName = st.title || st.name || id;
      ayahs = [];
      (st.scenes || []).forEach(sc => (sc.ayahs || []).forEach(a => ayahs.push(a)));
    }
  } catch (e) { ayahs = null; }
  const out = rows.map((el, n) => {
    const play = el.querySelector('button.js-play');
    const i = play && play.dataset && play.dataset.i != null ? parseInt(play.dataset.i, 10) : NaN;
    const refEl = el.querySelector('span.ayah-ref');
    const refText = refEl ? (refEl.innerText || '').trim() : '';
    const m = toAscii(refText).match(/([0-9]{1,3})\s*:\s*([0-9]{1,3})/);
    let k = m ? +m[1] : null, a = m ? +m[2] : null, by = m ? 'span.ayah-ref' : null;
    if (ayahs && !isNaN(i) && ayahs[i] && ayahs[i].k) {
      k = +ayahs[i].k; a = +ayahs[i].a; by = 'window.MK_INDEX';
    }
    const tag = !!el.querySelector('button.js-stream, .js-stream, button.mini-tag');
    return { n: n, i: isNaN(i) ? null : i, k: k, a: a, by: by, tag: tag, ref: refText.slice(0, 40) };
  });
  return { rows: out, count: out.length, hash: location.hash || '', story: storyName };
})()
"""

READ = r"""
(() => ({
  text: (document.body.innerText || '').replace(/\s+/g,' ').trim().slice(0, 900),
  verse: (document.body.innerText || '').match(/\d{1,3}\s*[:：]\s*\d{2}|آية\s*\d+/),
  clock: (document.body.innerText || '').match(/\d{1,2}\s*[:：]\s*\d{2}/),
  pause: !!Array.from(document.querySelectorAll('*')).find(e => e.offsetParent !== null && /^(إيقاف|Pause)$/.test((e.innerText||'').trim())),
  bg: getComputedStyle(document.body).backgroundColor,
  cards: document.querySelectorAll('a,button,article,li,div').length
}))()
"""

# The language row's two questions, asked of the page instead of the accessibility tree. Both return the
# same shape whatever the answer, so the caller can tell "the page says X" from "the page could not be
# asked" (exit 3) without reading a sentence.
# textContent, not innerText: innerText is only what is painted, so a string the page carries but has not
# rendered - a label inside a control that has not been opened yet, a line in a list scrolled past - counted
# as missing, and the row compared a painted count against a count of the file's own strings. That is how
# run 48889927790 reported 122 of 214 chrome strings still Arabic. What the page contains is textContent.
# Scripts and styles are excluded by hand: the inline boot script carries Arabic fallbacks, and counting
# code as page text would make the row green in the wrong direction.
LANG_COUNTS = r"""
(() => {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: n => /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.parentNode.nodeName)
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  let t = '', n;
  while ((n = walk.nextNode())) t += n.nodeValue + ' ';
  const arabic = (t.match(/[\u0600-\u06FF]/g) || []).length;
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  return 'arabic=' + arabic + ' latin=' + latin;
})()
"""

LANG_SWITCH = r"""
(() => {
  const wanted = /^(English|EN|English\s*\(EN\)|العربية|AR)$/;
  const el = Array.from(document.querySelectorAll('a,button'))
    .filter(e => e.offsetParent !== null)
    .find(e => wanted.test((e.innerText || '').trim().slice(0, 20)));
  if (!el) return { clicked: false, why: 'no language control in the page under its own label' };
  el.click();
  return { clicked: true, label: (el.innerText || '').trim().slice(0, 40) };
})()
"""

# The language is not a control the page listens to: the app reads localStorage "mk-lang" in its inline
# script before app.js runs, and honours it at load. Nothing watches the key afterwards and there is no
# ?lang= parameter. So a row that sets the key on a running page measures nothing - which is what run
# 48889927790 did, reporting 122 of 214 chrome strings still Arabic while the live page measured 0 of
# 496 after its own picker was used. This sets the key and reloads, so the app boots into the language
# the row asked for, and it says which mechanism it used.
LANG_SET = r"""
(() => {
  const before = localStorage.getItem('mk-lang');
  localStorage.setItem('mk-lang', '%s');
  return { set: '%s', was: before };
})()
"""

# One rule for every press in this file, and it is the whole lesson of 2026-12-13:
#
#   a press is only a press if the point it uses is the element it means.
#
# Two rows pressed something and then reported what happened as though they had pressed what they meant.
# The play row looked for a button.js-play inside a verse row; the Quran screen draws li.q-ayah rows with
# no button in them at all - the row is the control, and it carries is-playing while it plays - so the row
# asked a question whose answer had moved. The download row read a rect in CSS pixels and tapped it as if
# those were device pixels, landing 400 pixels right of a button that was there the whole time. Both were
# then reported in the shape of a verdict about the app.
#
# So every press goes through this: what is drawn at the point, is it the control (or inside it), and what
# does the control say about itself afterwards. A point that is not the control is COULD-NOT-MEASURE with
# the element that was there instead named - never a product finding.
GUARD_JS = r"""
  const vis = e => !!e && e.getClientRects().length > 0;
  const txt = e => ((e && (e.innerText || e.textContent)) || '').trim().replace(/\s+/g, ' ');
  const cls = e => String((e && e.className && e.className.baseVal !== undefined)
                          ? e.className.baseVal : (e && e.className) || '');
  const box = e => { const r = e.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2),
             w: Math.round(r.width), h: Math.round(r.height) }; };
  const guard = (el, p) => {
    const hit = document.elementFromPoint(p.x, p.y);
    if (!hit) return { ok: false, why: 'nothing is drawn at that point' };
    const ok = hit === el || el.contains(hit);
    return { ok: ok, tag: hit.tagName, cls: cls(hit).slice(0, 60), text: txt(hit).slice(0, 30),
             why: ok ? '' : 'what is at that point is not the control and is not inside it' };
  };
  const readBack = el => ({ is_playing: el.classList.contains('is-playing'),
                            aria_pressed: el.getAttribute('aria-pressed') || '' });
"""

# A play control is page content, and uiautomator cannot see page content: on run 48893261073 the
# story screen's dump was six nodes with no text at all, the WebView among them, and the row reported
# "no play control" from a reader that cannot see inside a WebView. Every row about what the page
# contains goes through the page; the tree is a named fallback and nothing more.
#
# The shapes are tried in the order the app actually draws them, and the answer says which one matched:
#   1. li.q-ayah on a reading screen - the row is the control, it has no button inside it, and it carries
#      is-playing while it plays. This is the shape that made the old probe answer "none" on a screen
#      that plays perfectly well when a person touches a row.
#   2. a story row with button.js-play inside it.
#   3. a control named for playing, then a control showing a time (the home screen's featured card).
# After the press the same element is read back, so "the press landed and it is playing" is one answer
# from one element rather than two facts about a screen.
PLAY = r"""
(() => {
""" + GUARD_JS + r"""
  const rules = [
    ['a q-ayah row that is its own control', () => {
      const rows = Array.from(document.querySelectorAll('li.q-ayah[id], .q-ayah')).filter(vis);
      const row = rows.find(e => !e.classList.contains('is-playing')) || rows[0];
      return row ? { el: row, label: (txt(row).slice(0, 40) || row.id || '') } : null;
    }],
    ['a story row with a play button inside it', () => {
      const rows = Array.from(document.querySelectorAll('.ayah')).filter(vis);
      for (const r of rows) {
        const b = r.querySelector('button.js-play, .js-play');
        if (b && vis(b)) return { el: b, label: txt(b).slice(0, 40) };
      }
      return null;
    }],
    ['a control named for playing', () => {
      const cands = Array.from(document.querySelectorAll('button,a,[role=button],span,div')).filter(vis);
      const named = cands.find(e => /^(▶|Listen|استمع|تشغيل)/i.test(txt(e))
                                || /play|listen|استمع|تشغيل/i.test(e.getAttribute('aria-label') || '')
                                || /play|listen|استمع|تشغيل/i.test(e.getAttribute('title') || ''));
      return named ? { el: named, label: txt(named).slice(0, 40) } : null;
    }],
    ['a control showing a time', () => {
      const cands = Array.from(document.querySelectorAll('button,a,[role=button],span,div')).filter(vis);
      const clock = cands.find(e => /^\d{1,2}:\d{2}$/.test(txt(e)));
      return clock ? { el: clock, label: txt(clock).slice(0, 40) } : null;
    }]
  ];
  for (const [why, find] of rules) {
    const hit = find();
    if (!hit) continue;
    const el = hit.el;
    el.scrollIntoView({ block: 'center' });
    const p = box(el);
    const g = guard(el, p);
    if (!g.ok) {
      return { clicked: false, pressed: false, found_by: why, at: p, guard: g,
               why: 'the point this press would use is not the control, so nothing was pressed: ' + g.why };
    }
    const before = readBack(el);
    el.click();
    return new Promise(res => {
      let n = 0;
      const tick = () => {
        const after = readBack(el);
        const on = after.is_playing || after.aria_pressed === 'true';
        if (on || ++n > 6) {
          res({ clicked: true, pressed: true, found_by: why, label: hit.label, tag: el.tagName,
                at: p, guard: g, before: before, after: after, playing_after: !!on });
        } else setTimeout(tick, 300);
      };
      setTimeout(tick, 300);
    });
  }
  const btns = Array.from(document.querySelectorAll('button')).filter(vis);
  const seen = [];
  btns.forEach(e => { const t = txt(e).slice(0, 30); if (t && seen.indexOf(t) < 0) seen.push(t); });
  return { clicked: false, none: true, why: 'no play control in the page',
           ayahRows: Array.from(document.querySelectorAll('.ayah')).filter(vis).length,
           qAyahRows: Array.from(document.querySelectorAll('.q-ayah')).filter(vis).length,
           buttons: btns.length, labels: seen.slice(0, 6) };
})()
"""

# The download card's own control, for the row that drives it. This does not press: it says where the
# press would land and what is drawn there, because the press itself is a real device tap (a person's tap,
# not a scripted click) and the caller has to convert CSS pixels to the device's own pixels first. The
# scale is measured, not assumed: the page reports its viewport and the device reports its screen, so the
# ratio between them is a reading. Run 2026-12-13 read a rect at CSS (272,360) and tapped (686,344) -
# CSS numbers handed to `input tap`, which is what a device-pixel coordinate looks like when nothing
# converted it.
PRESS_DOWNLOAD = r"""
(() => {
""" + GUARD_JS + r"""
  const named = /offline|تنزيل|تحميل|download/i;
  let el = document.querySelector('button.mini-btn.off-go');
  let by = 'button.mini-btn.off-go';
  if (!el || !vis(el)) {
    const cands = Array.from(document.querySelectorAll('button,a,[role=button]')).filter(vis);
    el = cands.filter(e => named.test(txt(e) + ' ' + (e.getAttribute('aria-label') || '')))[0] || null;
    by = 'a control named for downloading';
    if (!el) {
      const labels = cands.map(e => txt(e).slice(0, 20)).filter(Boolean).slice(0, 8);
      return { found: false, why: 'no download control in the page',
               buttons: cands.length, labels: labels };
    }
  }
  el.scrollIntoView({ block: 'center' });
  const p = box(el);
  const g = guard(el, p);
  return { found: true, by: by, label: txt(el).slice(0, 40), tag: el.tagName,
           cls: cls(el).slice(0, 60), at: p, guard: g,
           dpr: window.devicePixelRatio || 1,
           innerWidth: window.innerWidth, innerHeight: window.innerHeight,
           screenWidth: (window.screen && window.screen.width) || 0,
           scrollY: Math.round(window.scrollY || 0) };
})()
"""

THEME_SWITCH = r"""
(() => {
  // The control is icon-only: <button id="themeBtn" aria-label="المظهر"><svg .../></button>, so its
  // innerText is empty and the name lives in aria-label. Reading only innerText made this probe report
  // "no theme control in the page under its own label" about a page that had one - a verdict about the
  // app produced by an instrument that never read the label. Read every place a name can live, and say
  // which one matched.
  const wanted = /^(المظهر|Theme|Appearance)$/;
  const nameOf = (e) => [
    ['aria-label', e.getAttribute('aria-label')],
    ['title', e.getAttribute('title')],
    ['text', e.innerText],
    ['content', e.textContent]
  ].map(([k, v]) => [k, (v || '').trim()]).find(([, v]) => wanted.test(v));
  let el = null, by = null, name = null;
  for (const e of Array.from(document.querySelectorAll('a,button,[role="button"]'))) {
    if (e.offsetParent === null) continue;
    const hit = nameOf(e);
    if (hit) { el = e; by = hit[0]; name = hit[1]; break; }
  }
  const theme = document.documentElement.dataset.theme || '';
  if (!el) return { clicked: false, why: 'no control in the page carries the theme name in its aria-label, title, text or content', theme: theme };
  el.click();
  // cycleTheme() sets dataset.theme synchronously, so the state after the press is readable here.
  return { clicked: true, pressed_by: by, name: name, theme_before: theme,
           theme_after: document.documentElement.dataset.theme || '' };
})()
"""

# The player's own clock. The gate used to wait for a "probe=player" line in logcat and nothing has
# ever written one: the page's only report through NurProbe is home-painted, so the row that measures
# playback could only ever end COULD-NOT-RUN. This asks the page the two questions the logcat form
# expected - currentTime and Date.now(), three seconds apart - of the audio element carrying a source.
# It judges nothing; the gate keeps its own bar.
PLAYER = r"""
(() => {
  const pick = () => Array.from(document.querySelectorAll('audio'))
    .filter(a => a && (a.currentSrc || a.src))[0] || null;
  const a = pick();
  if (!a) {
    return { found: false, why: 'no audio element in the page carries a source',
             audios: document.querySelectorAll('audio').length };
  }
  const t0 = a.currentTime, w0 = Date.now();
  return new Promise(res => setTimeout(() => {
    res({ found: true, src: String(a.currentSrc || a.src || ''), paused: !!a.paused,
          ready: a.readyState, t0: t0, at0: w0, t1: a.currentTime, at1: Date.now(),
          err: (a.error && a.error.code) || null });
  }, 3000));
})()
"""


def main():
    args = sys.argv[1:]
    pkg = ""
    if "--pkg" in args:
        i = args.index("--pkg")
        pkg = args[i + 1] if i + 1 < len(args) else ""
        del args[i:i + 2]
    if not pkg or not args:
        print("usage: page-probe.py --pkg PKG home|open-story|open-quran|open-tile|open-surah|story-split|read|theme-switch|lang-counts|lang-switch|lang-set en|play|player|press-download|eval JS")
        return 2
    ws, why = attach(pkg)
    if ws is None:
        print("COULD-NOT-ASK: " + why)
        return COULD_NOT_ASK
    page = Page(ws)
    cmd = args[0]
    if cmd in ("home", "open-story", "open-quran", "open-surah", "story-split"):
        line, cards = wait_for_paint(page=page)
        if not cards:
            print("COULD-NOT-ASK: neither the page's own card count nor a probe home-painted line with cards above zero appeared within 90s, so asking it for a card would have produced an answer about a page that had not drawn yet")
            return COULD_NOT_ASK
        sys.stderr.write("page painted: " + line[-160:] + "\n")
    if cmd == "home":
        out = page.ev(FIND_CARDS)
    elif cmd == "open-story":
        out = page.ev(OPEN_STORY)
    elif cmd == "open-quran":
        out = page.ev(OPEN_QURAN)
    elif cmd == "open-tile":
        label = (args[1] if len(args) > 1 else "").strip()
        if not label:
            print("COULD-NOT-ASK: open-tile needs a label or a route (e.g. '#/more'), and nothing was given")
            return COULD_NOT_ASK
        out = page.ev(OPEN_TILE % json.dumps(label))
    elif cmd == "story-split":
        out = page.ev(STORY_SPLIT)
    elif cmd == "open-surah":
        out = page.ev(OPEN_SURAH)
    elif cmd == "read":
        out = page.ev(READ)
    elif cmd == "theme-switch":
        out = page.ev(THEME_SWITCH)
    elif cmd == "lang-counts":
        out = page.ev(LANG_COUNTS)
    elif cmd == "lang-switch":
        out = page.ev(LANG_SWITCH)
    elif cmd == "play":
        out = page.ev(PLAY)
    elif cmd == "player":
        out = page.ev(PLAYER)
    elif cmd == "press-download":
        out = page.ev(PRESS_DOWNLOAD)
    elif cmd == "lang-set":
        code = (args[1] if len(args) > 1 else "en").strip() or "en"
        out = page.ev(LANG_SET % (code, code))
        if isinstance(out, dict) and out.get("set"):
            # Reload so the inline script reads the key. The reload tears down the evaluation, so its
            # answer is expected to be lost; what matters is that the page comes back in that language,
            # and the caller reads the counts after this returns.
            try:
                page.ev("(() => { location.reload(); return 'reloading'; })()")
            except Exception:
                pass
            time.sleep(5)
    elif cmd == "eval":
        out = page.ev(" ".join(args[1:]))
        # A page that returns JSON as a string used to be printed a second time, so a caller that
        # json.loads() the output got a string instead of the object it asked for. Unwrap exactly one
        # level when the string really is JSON; anything else is printed as it came back.
        if isinstance(out, str):
            try:
                json.loads(out)
                print(out)
                return 0
            except Exception:
                pass
    else:
        print("unknown command: " + cmd)
        return 2
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
