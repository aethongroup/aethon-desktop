#!/usr/bin/env python3
"""Does the installed app come up in the phone's language, and does a saved choice win?

The page decides its language in one place: a URL parameter, then localStorage "prism-lang", then the
device language matched by base tag (ar-EG finds ar). applyI18n() then sets <html lang> and dir=rtl for
Arabic. The Android shell adds nothing, so this check reads those facts from the page inside the APK,
not from a screenshot.

Four assertions:
  1. cold start with the device set to Arabic, nothing saved -> lang ar and dir rtl
  2. the painted language, judged only on a settled page: every visible line still in English is listed
     and the run fails on them. The first run of this gate sampled the page while it was still loading -
     "Preparing..." was in the sample - and a half-built page reads as a translation defect. Settling
     first is what separates the two.
  3. the app's own switch, driven by calling its setLang function (the same function its select calls),
     must move the page to fr/ltr and leave no Arabic on screen
  4. force-stop and relaunch -> still fr, so the saved choice beats the device

The package is not guessed: PKG comes from the caller, read from the APK's own binary manifest.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

# Imported, not exited on: the text filter below has to be testable on a machine with no device and no
# websocket library, and a module that exits at import time cannot be tested at all.
try:
    import websocket
except Exception:
    websocket = None

PKG = os.environ.get('PKG', '').strip()
# The language this run expects to be shown, from the device locale's base tag (he-IL -> he).
EXPECT_LANG = (os.environ.get('EXPECT_LANG', '') or 'ar').strip().lower()
RTL_LANGS = ('ar', 'he', 'ur', 'fa')
# The script a language is written in, so "was anything translated" is measured in the script the run asked
# for. A count of Arabic lines is zero by construction for ja, ru and hi, which let those runs pass on the
# absence of English with no positive evidence at all - the same shape as a gate that certifies a blank page.
SCRIPTS = (
    ('arabic', ('ar', 'ur', 'fa', 'ps', 'sd'),
     re.compile(u'[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]')),
    ('hebrew', ('he', 'yi'), re.compile(u'[\u0590-\u05FF]')),
    ('cyrillic', ('ru', 'uk', 'bg', 'sr', 'mk', 'be'), re.compile(u'[\u0400-\u04FF]')),
    ('devanagari', ('hi', 'mr', 'ne'), re.compile(u'[\u0900-\u097F]')),
    ('japanese', ('ja',), re.compile(u'[\u3040-\u30FF\u4E00-\u9FFF]')),
    ('korean', ('ko',), re.compile(u'[\uAC00-\uD7AF]')),
    ('chinese', ('zh',), re.compile(u'[\u4E00-\u9FFF]')),
    ('latin', ('en', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'tr', 'id', 'vi', 'pl', 'ro', 'sv', 'da', 'fi',
               'cs', 'hu'), re.compile(u'[A-Za-z]')),
)
# Evidence, not a guess: every passing Arabic run carried 29 in-script lines out of 89 visible. A page read
# half-rendered carried 20 visible lines in total, so this floor is what separates a translation from a
# blank or half-built page.
SCRIPT_MIN = 20
# A script floor alone can still certify a quarter-painted page: the half-rendered hi-IN read carried 20
# visible lines in total, and if those 20 had all been Devanagari the script floor would have passed them.
# Every whole page read carried 89 visible lines (ar, ur, ja, ru); the two partial reads carried 20 and 34.
# Below this floor the page was not fully painted, so the run is NOT MEASURED rather than a verdict.
VISIBLE_MIN = 60
ACT = (PKG + '/.MainActivity') if PKG else ''
PORT = 9224
ARABIC = re.compile(u'[\u0600-\u06FF]')
LATIN_TOKEN = re.compile(u'[A-Za-z]+')
# Product names stay Latin in every language, so a line made only of these is not an untranslated string.
BRANDS = ('PRISM', 'DATUM', 'AETHON', 'LUCID', 'SENTRIX', 'FORGE', 'OMNIVERSE')
# Short words that are real copy. V1 and T1 are not English because of the digit and AA+ because of the
# '+', never because of their length - which is why these two-letter words are listed rather than skipped.
SHORT_ENGLISH = ('OK', 'NO', 'ON', 'OFF')
SETTLE_TIMEOUT_S = 30

# The surface is seeded, not inherited. addSampleClip() is the app's own way of making the sample
# project - the same call its button makes - so the page a verdict is taken from is the same page in
# every run. Before this, leftover state decided the verdict: one run measured 97 visible lines with the
# sample project present and another measured 89 without it, and the shorter one passed on strings it had
# never painted. A pass may not be reachable by measuring less.
SEED_JS = ("(()=>{try{if(typeof addSampleClip!=='function')return 'no addSampleClip in this page';"
           "addSampleClip();return 'started'}catch(e){return 'error: '+e.message}})()")
SURFACE_JS = ("JSON.stringify({media:Object.keys((typeof S==='object'&&S&&S.media)||{}).length,"
              "clips:((typeof S==='object'&&S&&S.tracks)||[]).reduce((n,t)=>n+((t.clips||[]).length),0),"
              "pid:(typeof S==='object'&&S)?(S.pid||null):null,"
              "names:Object.values((typeof S==='object'&&S&&S.media)||{}).map(m=>(m&&m.name)||'')})")

# The first-run intro is a screen of its own, shown once per device. Counting a fresh install with it up
# and a second launch without it compares two different screens, which is why the pair read 97 against 94.
# It is dismissed with the app's own button before anything is counted, so both launches are measured on
# the page underneath.
INTRO_JS = ("(function(){var b=document.getElementById('introGo');if(!b)return 'no intro on this page';"
            "b.click();return 'dismissed';})()")

STATE_JS = ("JSON.stringify({lang:document.documentElement.lang,dir:document.documentElement.dir,"
            "saved:(function(){try{return localStorage.getItem('prism-lang');}catch(e){return null;}})(),"
            "navLangs:navigator.languages||[navigator.language||''],"
            "ready:document.readyState,"
            "hasSetLang:typeof setLang==='function',"
            "text:(document.body&&document.body.innerText)||''})")

SET_LANG_JS = ("(function(){if(typeof setLang!=='function')return 'no-setlang';"
               "setLang('%s',true);return 'ok';})()")


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout


def pid_of():
    for _ in range(40):
        for ln in sh('adb shell ps -A').splitlines():
            p = ln.split()
            if len(p) >= 9 and p[-1] == PKG:
                return p[1]
        time.sleep(0.5)
    return ''


def connect(p):
    sh('adb forward --remove-all')
    sh('adb forward tcp:%d localabstract:webview_devtools_remote_%s' % (PORT, p))
    for _ in range(20):
        try:
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=5))
            pages = [t for t in tabs if t.get('type') == 'page']
            if pages:
                return websocket.create_connection(pages[0]['webSocketDebuggerUrl'],
                                                   suppress_origin=True, timeout=30)
        except Exception:
            pass
        time.sleep(0.6)
    return None


def ev(ws, js, ident=[0], why=None):
    """Evaluate one expression in the page, or return None if the socket will not answer.

    A devtools socket that dies mid-read used to raise out of here and take a whole frames run with it
    (run 48429394468 took no captures at all). Every caller already treats an empty answer as "could not
    read", so a dead socket belongs there: a lost measurement, never a crash.

    `why`, when given a list, receives the reason the answer was empty. Swallowing the exception made
    "the socket died" and "the page carries no text" print the same NOT MEASURED, and run 48495216100
    ended with a half-measured surface nobody could explain.
    """
    ident[0] += 1
    try:
        ws.send(json.dumps({'id': ident[0], 'method': 'Runtime.evaluate',
                            'params': {'expression': js, 'returnByValue': True,
                                       'awaitPromise': True, 'userGesture': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == ident[0]:
                res = m.get('result') or {}
                if res.get('exceptionDetails') and why is not None:
                    why.append('the page raised: %s' % (res['exceptionDetails'].get('text') or 'no text'))
                return res.get('result', {}).get('value')
    except Exception as e:
        if why is not None:
            why.append('%s: %s' % (type(e).__name__, e))
        return None


def read_once(ws):
    v = ev(ws, STATE_JS)
    try:
        return json.loads(v) if v else {}
    except Exception:
        return {}


def still_loading(st):
    """The page says it is done and nothing on it says it is still preparing."""
    if not st.get('lang'):
        return True
    if st.get('ready') not in ('complete', 'interactive'):
        return True
    t = st.get('text') or ''
    return ('Preparing' in t) or (u'\u062c\u0627\u0631\u064a \u0627\u0644\u062a\u062c\u0647\u064a\u0632' in t)


def settled(ws, timeout=SETTLE_TIMEOUT_S, min_lines=VISIBLE_MIN):
    """Two identical reads a second apart, nothing saying the page is still preparing, and a page that
    has actually painted.

    Two identical reads prove the page is quiet, not that it is finished. Seven reads this morning came
    back at 20 visible lines while a whole page carries 89, and every one of them held still: a partial
    paint satisfies "quiet" exactly as a finished page does, so the check accepted it, measured it, and
    reported NOT MEASURED with no way to tell the cause. Quiet only counts once it also carries the
    visible-line floor. A quiet-but-short read starts the pair again, because a partial paint can hold
    still and then finish, and if it never reaches the floor the last state is returned so the caller can
    report the count and print what did paint.
    """
    prev = None
    last = None
    ready = False
    end = time.time() + timeout
    while time.time() < end:
        st = read_once(ws)
        if st:
            last = st
        if st and not still_loading(st):
            ready = True
            if prev is not None and st.get('text') == prev:
                if len(lines_of(st)) >= min_lines:
                    return st
                prev = None
                time.sleep(1.0)
                continue
            prev = st.get('text')
        else:
            prev = None
        time.sleep(1.0)
    return last if ready else None


def expected_dir(lang):
    """Which direction the page must be in for a language. Hebrew and Urdu are RTL and are not
    Arabic, which is exactly where a hardcoded 'is it Arabic' check passes Arabic and fails them."""
    return 'rtl' if (lang or '').lower() in RTL_LANGS else 'ltr'


def script_of(lang):
    """(script name, regex) for a language. Unknown languages fall back to any non-ASCII character."""
    for name, langs, rx in SCRIPTS:
        if (lang or '').lower() in langs:
            return name, rx
    return 'non-ascii', re.compile(u'[^\x00-\x7F]')


def in_script_lines(lines, lang):
    """Visible lines written in the script of that language - the positive evidence that it was translated."""
    name, rx = script_of(lang)
    return [s for s in lines if rx.search(s)]


def lines_of(st):
    out = []
    for ln in (st.get('text') or '').splitlines():
        s = ' '.join(ln.split())
        if s:
            out.append(s)
    return out


LINES_JS = ("JSON.stringify((function(){"
           "function path(el){var p=[];while(el&&el.nodeType===1&&el!==document.body){var i=1,s=el;"
           "while((s=s.previousElementSibling)){if(s.tagName===el.tagName)i++;}"
           "p.unshift(el.tagName.toLowerCase()+':nth-of-type('+i+')'+(el.id?'#'+el.id:''));"
           "el=el.parentElement;}return p.join('>');}"
           "var out=[],w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{"
           "acceptNode:function(n){var el=n.parentElement;if(!el)return NodeFilter.FILTER_REJECT;"
           "var st=getComputedStyle(el);if(st.display==='none'||st.visibility==='hidden')"
           "return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT;}}),n;"
           "while((n=w.nextNode())){var t=(n.textContent||'').replace(/\\s+/g,' ').trim();if(!t)continue;"
           "var el=n.parentElement;out.push({t:t,sel:path(el),tag:el.tagName.toLowerCase()});}"
           "return out;})())")

# An element a person presses is chrome: a button carrying the same words as a sample's name is a label
# to translate, not the person's data.
INTERACTIVE = ('button', 'a', 'input', 'select', 'textarea', 'label', 'summary')


def lines_prov(ws, tries=3, pause=1.0):
    """Every visible line with the element it came from: [{t, sel, tag}], or [] when the page cannot say.

    A count answers "how many"; this answers "which", which is what a reader needs when two counts of the
    same page disagree or one line is left where none should be.

    Read more than once, and say why when it stays empty. Run 48495216100 read the post-switch page's
    lines fine (94 of them) and got nothing back from this call in the same breath, so the surface pair
    printed NOT MEASURED with no cause: a page mid-reload and a socket that died both looked like "the
    page painted no readable text nodes". Each attempt's reason is printed, so the next run says which.
    """
    if not ws:
        print('lines_prov: no page to read, so no line was read')
        return []
    why = []
    for attempt in range(1, tries + 1):
        raw = ev(ws, LINES_JS, why=why)
        if raw:
            try:
                got = json.loads(raw)
            except Exception as e:
                why.append('attempt %d: the answer was not JSON (%s: %s)' % (attempt, type(e).__name__, e))
                got = []
            out = [x for x in got if isinstance(x, dict) and x.get('t')]
            if out:
                return out
            why.append('attempt %d: %d node(s) came back and none of them carried text'
                       % (attempt, len(got) if isinstance(got, list) else 0))
        else:
            why.append('attempt %d: nothing came back from the read' % attempt)
        if attempt < tries:
            time.sleep(pause)
    print('lines_prov: no readable line after %d attempt(s) - %s' % (tries, '; '.join(why)))
    return []


def name_elements(prov, names):
    """The selectors of the elements that carry a stored name: identity, not string equality.

    Subtracting by text would drop a UI label that happened to read the same words as a sample's name, so
    the chrome row would lose a line it was supposed to judge. The element is the thing that says which
    of the two it is.
    """
    out = set()
    for x in prov:
        if x['t'] in names and x.get('tag') not in INTERACTIVE:
            out.add(x['sel'])
    return out


PICKER_SELS = re.compile(r'#lsel>option:nth-of-type\((\d+)\)$')


def data_elements(prov):
    """[(selector, text, reason)] for elements whose text is not UI we translate - decided by element.

    Excluded by the element that carries it, never by the words: a label that happens to read the same as
    one of these is a label, and dropping it by text would hide a string we failed to translate. Three
    kinds, each with its reason, and each printed in the run so a reader sees what was left out:

      - a toast still on screen: the app telling the person what just happened, in the language it was
        set to when it fired, so it is not evidence about the page's current language
      - a language picker option (#lsel option 2 onwards, every one of them): a picker names each
        language in its own script - Francais, Deutsch, Olelo Hawai'i - and that is the correct UI, not an
        untranslated string. Excluded by element, never by script: excluding the Arabic-script ones while
        counting the Latin-script ones is the same element treated two ways because of which script it
        happens to be written in, and run 48495216100 counted 34 of the picker's Latin-script names as
        untranslated UI that way. Option 1 is the picker's own label ("follow the phone's language") and is
        NOT excluded - that one is UI, and untranslated UI is a defect.
      - a key cap (any <kbd>): Space, Del, Ctrl, Alt are physical key labels, the same word on every
        keyboard in every language, so they are not UI we translate. Excluded with the reason written down
        rather than silently, and by element: the label next to a key cap ("Play / Pause") is UI and is
        still counted.

    A template button inside #tpl is NOT excluded, and that was decided by reading the app rather than by
    how the names look: the ten text templates are built in at prism/desk-src/app/index.html, the TP array
    at line 5224, the two keyless entries at 5233, and each label is resolved through tpLabel (line 5237) - T(key) for the eight that carry
    a key, and the literal name for the two that do not (the comment above the array says so). They are
    the app's own gallery, so they are UI: in Arabic they must be Arabic, and the two with no key are
    Arabic whatever the page's language is, which is a defect for the row to report, not to exclude.
    """
    out = []
    for x in prov:
        sel = x['sel']
        if sel.endswith('#toast'):
            out.append((sel, x['t'], 'a toast still on screen, written when it fired'))
            continue
        m = PICKER_SELS.search(sel)
        if m and int(m.group(1)) >= 2:
            out.append((sel, x['t'], 'a language named by the picker, by element and not by script'))
            continue
        if x.get('tag') == 'kbd':
            out.append((sel, x['t'], 'a key cap: a physical key label, the same word on every keyboard'))
    return out


def chrome_of(prov, name_sels, fallback):
    """The visible lines that are ours to translate: everything not carried by a stored-name element."""
    if not prov:
        return fallback
    return [x['t'] for x in prov if x['sel'] not in name_sels]


def only_in(a, b):
    """[(line, element, painted)] painted more times in a than in b, counted by text.

    Counted, not set-matched. The same line can be painted twice on one side and once on the other, and a
    set difference calls that nothing at all: the run of this gate on ba037d34 printed 97 visible lines
    against 94 and then no differing line, because the three extra lines repeated a text the other state
    also painted. A difference row that can print nothing while the counts disagree is the same defect as
    subtracting a stored name by string equality.

    The element is the one that paints the line on the side it is being reported for, taken from its first
    painting there: element selectors carry nth-of-type positions, so one inserted line shifts every
    selector after it, and keying the comparison on the element would report the whole page as moved.
    """
    ca = {}
    first = {}
    for x in a:
        ca[x['t']] = ca.get(x['t'], 0) + 1
        first.setdefault(x['t'], x['sel'])
    cb = {}
    for x in b:
        cb[x['t']] = cb.get(x['t'], 0) + 1
    out = []
    for t, n in ca.items():
        for _ in range(n - cb.get(t, 0)):
            out.append((t, first[t], n))
    return out


def nodes_field(prov, chrome):
    """The node count a row prints, or NOT MEASURED when the provenance could not be read.

    chrome falls back to the innerText lines when the provenance is empty, so len(chrome) is not a node
    count in that case. Run 48492842822 printed "nodes=92" for a page whose text nodes had not been read
    at all: 92 was its line count wearing the word nodes, which is the same lie as an unreadable read
    reported as a number.
    """
    return str(len(prov)) if prov else 'NOT MEASURED'


def pair_difference(prov1, prov3, n_lines, n_lines3):
    """What the pair row prints under two counts that disagree: the lines, or why it cannot name them.

    Two measures of the same page can disagree without a single text node differing: innerText groups the
    same nodes into a different number of lines when an element wraps or a block boundary moves. So the
    row reports the node counts beside the line counts, and when the node multisets are identical it says
    so, because "the states are not the same surface" and "the same text is grouped differently" are
    different findings and the next reader cannot tell them apart from two numbers.

    When a side's provenance could not be read at all, the row says that instead of printing nothing: run
    48490769731 printed 97 against 94 and then no differing line, and an empty result with no reason is
    the row being silent about whether it looked.
    """
    if not prov1 or not prov3:
        return ['the difference could not be read: %s painted no readable text nodes, so which lines differ '
                'is NOT MEASURED' % ('the fresh install' if not prov1 else 'the post-switch page')]
    out = []
    for t, sel, n in only_in(prov1, prov3):
        out.append('only on the fresh install: %r from %s%s'
                   % (t, sel, '' if n < 2 else ' (painted %d times there)' % n))
    for t, sel, n in only_in(prov3, prov1):
        out.append('only after the language switch: %r from %s%s'
                   % (t, sel, '' if n < 2 else ' (painted %d times there)' % n))
    if not out:
        out.append('the two states paint the same %d text node(s) in the same counts, so the %d-line '
                   'difference is in how those nodes group into lines, not in what is painted'
                   % (len(prov1), n_lines - n_lines3))
    return out


def has_english_word(s):
    """Is there a real English word on this line?

    A run of three or more Latin letters counts, and so do the short words in SHORT_ENGLISH. A token that
    touches a digit or a '+' does not: V1 and T1 are track labels and AA+ is a text size control, and none
    of them is a sentence. Product names never count.
    """
    for m in LATIN_TOKEN.finditer(s):
        tok = m.group(0)
        if tok.upper() in BRANDS:
            continue
        before = s[m.start() - 1] if m.start() > 0 else ''
        after = s[m.end()] if m.end() < len(s) else ''
        if before.isdigit() or after.isdigit() or before == '+' or after == '+':
            continue
        if len(tok) >= 3 or tok.upper() in SHORT_ENGLISH:
            return True
    return False


def english_lines(lines):
    """Visible lines still painted in English - no Arabic on them, and a real English word on them."""
    return [s for s in lines if not ARABIC.search(s) and has_english_word(s)]


def mixed_lines(lines):
    """Lines carrying Arabic AND a real English word - a half-translated string.

    "Arabic anywhere on the line means the line is not English" is right for the English-painted count and
    wrong as a total statement: a line reading Arabic-then-English passes that rule silently, and a
    half-translated string is the defect this gate exists to catch. Reported as a count and a list, and
    deliberately not a failure yet: the first version of a new counter is usually wrong somewhere, and a
    list is easier to judge than a red run.
    """
    return [s for s in lines if ARABIC.search(s) and has_english_word(s)]


def arabic_lines(lines):
    return [s for s in lines if ARABIC.search(s)]


def surface_settled(ws, tries=8, wait=2.0):
    """The app's own sample project appears a moment after the page settles, so the surface is read until
    it reports one before anything decides to seed.

    A single read taken too early came back empty on a page that was about to carry the app's sample, so
    the gate seeded a second one on top of it: 104 visible lines on one run and 97 on the next, on the same
    APK. The larger number was the defect, and it would have been a pass on a page the user never sees.
    """
    last = {}
    for _ in range(tries):
        try:
            last = json.loads((ev(ws, SURFACE_JS) or '') or '{}')
        except Exception:
            last = {}
        if last.get('media'):
            return last
        time.sleep(wait)
    return last


def stored_names(surface):
    """The media names the project carries, as they are stored.

    A name written into a project at seed time is the person's data from then on: it is not repainted when
    the interface language changes, so an Arabic name on the French page is correct, not an untranslated
    string. The gate reports how many there are and in which script; it does not fail on them, and it does
    not count them as UI we own.
    """
    out = set()
    for n in (surface.get('names') or []):
        n = ' '.join(str(n).split())
        if n:
            out.add(n)
    return out


def launch_in_lang(lang):
    """Start the app, put its saved choice in `lang` with the app's own setter, then cold-start it.

    The switch test leaves the app's saved choice on fr. Clearing the key from the socket did not move it,
    and setting it back only if the app happened to be running failed twice: launch 2 came back unsettled,
    nothing was running for launch 3, and the second starting state came up fr with saved='fr' again. This
    starts the app first, so there is always a page to set the language on, and the cold start after it is
    the state that gets measured.
    """
    sh('adb shell am start -n %s' % ACT)
    time.sleep(3)
    p = pid_of()
    if not p:
        print('launch in %s: the app did not come up, so its saved language was not set' % lang)
        return None, None
    ws = connect(p)
    if not ws:
        print('launch in %s: no devtools socket answered, so its saved language was not set' % lang)
        return launch()
    print('launch in %s: the app was set to %s -> %s' % (lang, lang, ev(ws, SET_LANG_JS % lang)))
    time.sleep(1.5)
    ws.close()
    return launch()


def launch(clear_saved=False):
    """Cold start, then read the page once it has settled."""
    if clear_saved:
        # A saved choice would hide what the device alone does, so it is cleared before the cold start.
        # The app has to be RUNNING for the key to be reachable. Clearing after the force-stop found no pid,
        # skipped the removal without saying so, and the second starting state came up in the language the
        # switch test had left saved: it measured the French page against the Arabic one, and the 3-line
        # difference was reported as a surface that moves with the starting state.
        p = pid_of()
        if not p:
            print('launch: nothing was running, so there was no saved choice to clear')
        else:
            ws = connect(p)
            if not ws:
                print('launch: the saved choice could not be cleared (no devtools socket answered), so this '
                      'launch may still be in the language the previous one left saved')
            else:
                ev(ws, "try{localStorage.removeItem('prism-lang')}catch(e){}")
                ws.close()
    sh('adb shell am force-stop %s' % PKG)
    time.sleep(1)
    sh('adb shell am start -n %s' % ACT)
    p = pid_of()
    if not p:
        return None, None
    ws = connect(p)
    if not ws:
        return None, None
    st = settled(ws)
    if not st:
        # The socket answered when it was opened and then went quiet, which is what the webview does while
        # it is still coming up. One reconnect, then the empty state the caller already handles.
        try:
            ws.close()
        except Exception:
            pass
        time.sleep(1.5)
        p2 = pid_of()
        if p2:
            ws2 = connect(p2)
            if ws2:
                st2 = settled(ws2)
                if st2:
                    return st2, ws2
    return st, ws


def write_painted(st, lines):
    """Write what the phone actually painted, for the pack checker to treat as asked.

    The device gate and the pack checker were measuring two different surfaces: the gate read what the
    page painted, the checker read the inline dictionary, and hi's "Studio" sat outside the dictionary
    and was never asked, so the phone showed STUDIO and every pack check was green. This file is the
    bridge between them - locale, language, direction and the visible lines, written from the same read
    the verdict comes from, so nothing here is maintained by hand.
    """
    out = os.environ.get('PAINTED_OUT') or ('painted-%s.json' % (EXPECT_LANG or 'unknown'))
    body = {'locale': st.get('locale') or '', 'lang': st.get('lang') or EXPECT_LANG,
            'dir': st.get('dir') or '', 'lines': lines}
    try:
        with open(out, 'w', encoding='utf-8') as f:
            json.dump(body, f, ensure_ascii=False, indent=1)
        print('painted page written to %s (%d visible lines)' % (out, len(lines)))
    except Exception as e:
        print('could not write the painted-page file %s: %s' % (out, e))
    return out


def report_list(title, items, limit=40):
    print('%s: %d line(s)' % (title, len(items)))
    for s in (items if limit is None else items[:limit]):
        print('    %s' % s)
    if limit is not None and len(items) > limit:
        print('    ... and %d more' % (len(items) - limit))


def report_lines_by_element(title, items, prov):
    """Every line, with the element that carries it.

    A list that stops at forty and says "and 22 more" is a count with an unread tail: run 48495216100
    printed 40 of 62 and the 22 nobody read were exactly the ones that would have said what the number was
    made of.
    """
    where = {}
    for x in prov or []:
        where.setdefault(x['t'], x['sel'])
    print('%s: %d line(s)' % (title, len(items)))
    for s in items:
        sel = where.get(s)
        print('    %s' % s if sel is None else '    %s  <- %s' % (s, sel))


def main():
    if websocket is None:
        print('VERDICT NOT MEASURED [arabic]: websocket-client is not installed, so the app state cannot be read')
        return 1
    if not PKG:
        print('VERDICT NOT MEASURED [arabic]: arabic_check.py needs PKG - the package id the APK declares '
              '(read it with cortex-android-src/gate-port/apk-package.py). A guessed id would read the '
              'language state of an app this run did not install.')
        return 1
    api = sh('adb shell getprop ro.build.version.sdk').strip()
    device = sh('adb shell getprop persist.sys.locale').strip() or sh('adb shell getprop ro.product.locale').strip()
    print('device: api %s, locale %s, package %s, expecting lang %s dir %s'
          % (api, device, PKG, EXPECT_LANG, expected_dir(EXPECT_LANG)))
    fails = []

    st, ws = launch(clear_saved=True)
    if not st:
        print('VERDICT NOT MEASURED [%s] (api %s, locale %s): the page never settled, so nothing about '
              'the painted language was measured' % (EXPECT_LANG, api, device))
        return 1
    print('launch 1 settled: lang=%s dir=%s saved=%r navLangs=%s'
          % (st.get('lang'), st.get('dir'), st.get('saved'), st.get('navLangs')))
    def read_surface():
        try:
            return json.loads((ev(ws, SURFACE_JS) if ws else '') or '{}')
        except Exception:
            return {}

    # Idempotent: seed only when the surface is empty. Seeding unconditionally added a second sample to
    # a page that already had one, which made the surface 104 lines on one run and 97 on another - the
    # same non-determinism, arriving from the fix for it.
    surface = surface_settled(ws) if ws else {}
    if not surface.get('media'):
        seeded = ev(ws, SEED_JS) if ws else None
        print('surface: seeding the sample project -> %s' % (seeded or 'the page did not answer'))
        time.sleep(4)
        surface = read_surface()
    else:
        print('surface: the page already carried %s media item(s); nothing was seeded' % surface.get('media'))
    print('surface: media=%s clips=%s project=%s' % (surface.get('media'), surface.get('clips'), surface.get('pid')))
    if not surface.get('media') or not surface.get('clips'):
        print('VERDICT COULD-NOT-RUN [%s] (api %s, locale %s): the sample project could not be seeded '
              '(media=%s clips=%s), so the page under this verdict is not the page this gate measures'
              % (EXPECT_LANG, api, device, surface.get('media'), surface.get('clips')))
        return 1
    # The first-run intro is dismissed with the app's own button before a line is counted: it is shown
    # once per device, so counting a fresh install with it up and a second launch without it compares two
    # different screens - that is exactly why the pair read 97 against 94.
    if ws:
        print('launch 1 intro: %s' % (ev(ws, INTRO_JS) or 'the page answered nothing'))
        time.sleep(1.5)
        st = read_once(ws) or st
    lines = lines_of(st)
    prov1 = lines_prov(ws)
    if len(lines) < VISIBLE_MIN:
        # A quiet page is not a painted page, so a short first launch is retried once before this run is
        # called unmeasured. Every short read so far has been a partial paint; a second launch costs about
        # a minute and buys a locale's whole verdict. What did paint on the first attempt is printed first,
        # because that is the evidence for why the retry exists.
        print('launch 1: %d visible lines, under the %d floor - the page held still without painting it, '
              'so this launch is retried once before the run is called unmeasured' % (len(lines), VISIBLE_MIN))
        report_list('launch 1 what did paint', lines, limit=60)
        if ws:
            try:
                ws.close()
            except Exception:
                pass
        st, ws = launch(clear_saved=True)
        if not st:
            print('launch 1 (second attempt): the page never settled')
            print('VERDICT NOT MEASURED [%s] (api %s, locale %s): neither launch painted a page, so nothing '
                  'about the painted language was measured' % (EXPECT_LANG, api, device))
            return 1
        print('launch 1 (second attempt) settled: lang=%s dir=%s saved=%r navLangs=%s'
              % (st.get('lang'), st.get('dir'), st.get('saved'), st.get('navLangs')))
        lines = lines_of(st)
    script_name, _ = script_of(EXPECT_LANG)
    names = stored_names(surface)
    name_sels = name_elements(prov1, names)
    data_rows = data_elements(prov1)
    excluded = set(name_sels) | set(r[0] for r in data_rows)
    chrome = chrome_of(prov1, excluded, [s for s in lines if s not in names])
    if name_sels:
        print('stored names: carried by %d element(s) - %s' % (len(name_sels), ', '.join(sorted(name_sels))))
    if names:
        outside = [n for n in names if script_name != 'latin' and not ARABIC.search(n)] if EXPECT_LANG == 'ar' else []
        print('stored names: %d in this project, %d not in %s script - reported, not failed: a name written '
              'into a project at seed time is the person\'s data, not UI we translate'
              % (len(names), len(outside), script_name))
    if data_rows:
        print('not counted, by element (app data and the picker\'s own language names): %d element(s)'
              % len(data_rows))
        for sel, t, why in data_rows:
            print('    %r from %s - %s' % (t, sel, why))
    eng = english_lines(chrome)
    in_script = in_script_lines(chrome, EXPECT_LANG)
    mixed = mixed_lines(chrome)
    if len(lines) < VISIBLE_MIN:
        # A short read used to report a number and nothing else, so nobody could tell which lines painted or
        # whether the ones that did were translated. Print the whole reading before the verdict, so a NOT
        # MEASURED run is evidence rather than a shrug.
        print('launch 1: %d visible lines, %d in %s script, %d still English, %d mixed (short read, floor %d)'
              % (len(lines), len(in_script), script_name, len(eng), len(mixed), VISIBLE_MIN))
        report_list('visible lines on the short read', lines, limit=60)
        write_painted(st, lines)
        report_list('short read still painted in English', eng)
        ws.close()
        print('VERDICT NOT MEASURED [%s] (api %s, locale %s, %d visible lines, floor %d): a whole page carries '
              'about 89 visible lines, so this read did not paint the page and its language was not measured'
              % (EXPECT_LANG, api, device, len(lines), VISIBLE_MIN))
        return 1
    write_painted(st, lines)
    # The two numbers are not the same surface, and printing them side by side invited a reader to add
    # them up: 97 innerText lines is the page's shape, and the script rows count visible text nodes, of
    # which a page carries about twice as many. Run 48489790962 read "97 visible lines, 107 in arabic
    # script, 62 still English", which cannot be added up because it never was one surface.
    surface1 = ('%d counted text node(s)' % len(chrome) if prov1 else
                'NOT MEASURED (the text nodes could not be read, so these count innerText lines)')
    print('launch 1: %d visible lines (innerText) | over their %s: %d in %s script, %d still English, %d mixed '
          '(%s and English on the same line)'
          % (len(lines), surface1, len(in_script), script_name, len(eng), len(mixed), script_name))
    if prov1 and len(prov1) != len(chrome):
        # Two node numbers on one page and no word saying why they differ is the same trap as 278 against
        # 91 + 62 + 2: the painted count is every visible text node, the counted one leaves out the
        # elements named above, and the row says which is which rather than printing both as "nodes".
        print('launch 1: %d text node(s) painted, %d counted; the %d left out are the elements named above'
              % (len(prov1), len(chrome), len(prov1) - len(chrome)))
    # The three counts are not a partition and a reader will try to make them one: a mixed line is in both
    # of the first two, and a node that is neither the script nor an English word is in none of them.
    print('launch 1: a mixed line is counted in both of the first two and a line that is neither is in '
          'neither, so the three do not add up to the surface')
    print('launch 1: the floors for a verdict are %d visible lines and %d %s-script text node(s)'
          % (VISIBLE_MIN, SCRIPT_MIN, script_name))
    report_lines_by_element('launch 1 still painted in English', eng, prov1)
    report_lines_by_element('launch 1 mixed, %s and English on the same line (reported, not failed)' % script_name, mixed, prov1)
    if st.get('lang') != EXPECT_LANG or st.get('dir') != expected_dir(EXPECT_LANG):
        fails.append('the device language was not taken: expected lang=%s dir=%s, got lang=%s dir=%s navLangs=%s'
                     % (EXPECT_LANG, expected_dir(EXPECT_LANG), st.get('lang'), st.get('dir'), st.get('navLangs')))
    if script_name == 'latin':
        # A Latin-script language cannot be told from English by script, so nothing here judges the paint.
        print('launch 1: %s is written in Latin script, so the script count cannot separate a translated page '
              'from an English one - this run reports counts and does not judge the painted language'
              % EXPECT_LANG)
    else:
        if len(in_script) < SCRIPT_MIN:
            fails.append('the page shows %d %s-script line(s) out of %d visible, under the %d this gate needs '
                         'to say anything was translated at all'
                         % (len(in_script), script_name, len(lines), SCRIPT_MIN))
        if eng:
            fails.append('%d visible line(s) are still painted in English while the page is in %s: %s'
                         % (len(eng), EXPECT_LANG, '; '.join(eng[:10])))

    if not ws:
        print('VERDICT NOT MEASURED [%s] (api %s, locale %s): lost the page before the switch test'
              % (EXPECT_LANG, api, device))
        return 1
    setv = ev(ws, SET_LANG_JS % 'fr')
    time.sleep(2)
    after = settled(ws)
    if not after:
        fails.append('the page never settled after the switch to fr')
        after = read_once(ws)
    lines2 = lines_of(after)
    prov2 = lines_prov(ws)
    left2 = [] if script_name == 'latin' else in_script_lines(chrome_of(prov2, excluded, [s for s in lines2 if s not in names]), EXPECT_LANG)
    print('after the app switch to fr: lang=%s dir=%s saved=%r, %d %s-script line(s) left (switch reported %s)'
          % (after.get('lang'), after.get('dir'), after.get('saved'), len(left2), script_name, setv))
    # The row names the line it counts: "1 line left" is either the seeded name (this row is red for the
    # wrong reason) or a label we failed to translate, and only the text says which.
    if left2 and prov2:
        rx = script_of(EXPECT_LANG)[1]
        for x in prov2:
            if x['sel'] in excluded or not rx.search(x['t']):
                continue
            print('still in %s script: %r from %s' % (script_name, x['t'], x['sel']))
    if setv == 'no-setlang':
        fails.append('the page has no setLang function to drive its own switch')
    elif after.get('lang') != 'fr' or after.get('dir') != 'ltr':
        fails.append('the app switch did not take: lang=%s dir=%s' % (after.get('lang'), after.get('dir')))
    elif left2:
        fails.append('%d line(s) are still in %s script after switching to fr' % (len(left2), script_name))
    ws.close()

    st2, ws2 = launch(clear_saved=False)
    if ws2:
        ws2.close()
    if not st2:
        fails.append('the relaunch never settled, so the saved choice was not measured')
    else:
        print('launch 2 settled: lang=%s dir=%s saved=%r' % (st2.get('lang'), st2.get('dir'), st2.get('saved')))
        if st2.get('lang') != 'fr':
            fails.append('the saved choice did not survive a relaunch: lang=%s saved=%r'
                         % (st2.get('lang'), st2.get('saved')))

    # The same verdict from a second starting state. The first read is a fresh install (the workflow
    # clears the app's data before it); this one is the same install after the app has been through a
    # language switch and its saved choice is cleared again, so the page is back in the device's language
    # with the app's own data behind it. Two runs of this gate already disagreed on the surface, 104 lines
    # against 97, and the larger one was the defect. A verdict is only worth something if it is the same
    # verdict, on the same surface, from both states - so both counts print and a disagreement is a red.
    st3, ws3 = launch_in_lang(EXPECT_LANG)
    surf3, lines3 = {}, []
    if ws3:
        try:
            surf3 = json.loads((ev(ws3, SURFACE_JS) or '') or '{}')
        except Exception:
            surf3 = {}
        lines3 = lines_of(st3 or {})
        # Launch 3 is a different session with its own websocket. Reading its provenance from launch 1's
        # socket is what made the post-switch side of the comparison come back NOT MEASURED: the lines
        # were counted from the right session and attributed from a dead one, so the gate could report
        # 97 against 94 and could not say which lines differed.
        prov3 = lines_prov(ws3)
        chrome3 = chrome_of(prov3, excluded, [s for s in lines3 if s not in names])
        ws3.close()
    if not st3:
        print('SURFACE STATES: fresh media=%s lines=%d | after the language switch NOT MEASURED'
              % (surface.get('media'), len(lines)))
        fails.append('the second starting state never settled, so the same verdict from it was not measured')
    else:
        print('launch 3 (after the language switch) settled: lang=%s dir=%s saved=%r, media=%s clips=%s, '
              '%d visible lines, %d in %s script, %d still English'
              % (st3.get('lang'), st3.get('dir'), st3.get('saved'), surf3.get('media'), surf3.get('clips'),
                 len(lines3), len(in_script_lines(chrome3, EXPECT_LANG)) if script_name != 'latin' else 0,
                 script_name, len(english_lines(chrome3))))
        print('SURFACE STATES: fresh media=%s lines=%d painted nodes=%s | after the language switch media=%s '
              'lines=%d painted nodes=%s'
              % (surface.get('media'), len(lines), nodes_field(prov1, chrome), surf3.get('media'),
                 len(lines3), nodes_field(prov3, chrome3)))
        if st3.get('lang') != EXPECT_LANG:
            fails.append('the second starting state came up in lang=%s, not %s, so it measured a different '
                         'page than the fresh install and its count is not comparable' % (st3.get('lang'), EXPECT_LANG))
        if len(lines3) < VISIBLE_MIN:
            fails.append('the second starting state painted %d visible lines, under the %d floor, so a '
                         'verdict from it would be a verdict on a smaller surface' % (len(lines3), VISIBLE_MIN))
        if surf3.get('media') != surface.get('media'):
            fails.append('the surface moved with the starting state: fresh media=%s, after the language '
                         'switch media=%s' % (surface.get('media'), surf3.get('media')))
        if len(lines3) != len(lines):
            fails.append('the same page painted %d visible lines from a fresh install and %d after the '
                         'language switch, so the two states are not the same surface'
                         % (len(lines), len(lines3)))
            # The difference, with the element each line came from: a comparison row that reports only
            # counts leaves the next reader to guess, and the guess is usually about the wrong thing.
            for row in pair_difference(prov1, prov3, len(lines), len(lines3)):
                print(row)

    if fails:
        for f in fails:
            print('FAIL: %s' % f)
        print('VERDICT FAIL [%s] (api %s, locale %s, %d visible lines, floor %d; %d %s-script lines, floor %d)'
              % (EXPECT_LANG, api, device, len(lines), VISIBLE_MIN, len(in_script), script_name, SCRIPT_MIN))
        return 1
    print('VERDICT PASS [%s] (api %s, locale %s, %d visible lines, floor %d; %d %s-script lines, floor %d)'
          % (EXPECT_LANG, api, device, len(lines), VISIBLE_MIN, len(in_script), script_name, SCRIPT_MIN))
    return 0


if __name__ == '__main__':
    sys.exit(main())
