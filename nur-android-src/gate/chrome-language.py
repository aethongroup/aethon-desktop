#!/usr/bin/env python3
"""In English mode, is any chrome string still in Arabic?

The row this replaces counted Arabic and Latin text nodes and demanded that Arabic fall below a third
of where it started. On a Quran page that can never be true: the verses and the verse labels are
Arabic because that is the content, not the interface. The rule encoded an assumption that everything
Arabic on screen is UI, and on this app it is false - so it read "the switch did not change the page"
on a build where the switch had turned the chrome English (Latin text nodes 2 to 413).

Content is exempt when the app marks it [data-content], and that marker is what the row reads: a dhikr
inside a button is the phrase the person recites, not a label the app wrote, and it is six words long so a
length rule could never tell it from chrome. An unmarked Arabic string inside a control is still a defect.

What it asserts now, per the owner's decision on 2026-12-11: every chrome string the app itself wrote
- menus, buttons, labels, settings, the reciter control, anything interactive or navigational - is in
the target language, and no chrome string contains an Arabic character. Content is exempt and the row
says so in its own name, so nobody re-litigates it.

Chrome is defined by what a person operates rather than by what they read: buttons, links, selects and
their options, labels, tabs, menu items, headings, placeholders, and anything carrying a role. A verse,
a story, a hadith or a book passage is not chrome, and none of those are reached by this selector set.

Exit codes:
  0  every chrome string is free of Arabic characters (the row passes)
  1  at least one chrome string still contains Arabic, and each one is printed with its text
  3  the page could not be asked, or no chrome strings were found at all. A page with no chrome read
     is COULD-NOT-RUN: an empty set is not a clean page.

usage: chrome-language.py [--pkg com.aethon.nur] [--lang en]
"""
import argparse
import json
import os
import subprocess
import sys

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass

HERE = os.path.dirname(os.path.abspath(__file__))

JS = r"""
(function(){
  /* Wider than the obvious tags on purpose: this page builds most of its interface in script, so a
     control is often a div with a handler or a class rather than a <button>. Every extra selector
     makes the row stricter - more strings have to be free of Arabic - never looser. */
  var sel = 'button, a, select, option, label, [role=button], [role=tab], [role=menuitem], ' +
            '[role=link], [role=option], input[placeholder], h1, h2, h3, nav, header, footer, summary, ' +
            '[onclick], [data-i18n], .btn, [class*="btn"], [class*="tab"], [class*="chip"], ' +
            '[class*="menu"], [class*="label"]';
  var seen = [];
  /* Content inside a control is not chrome. A dhikr button carries the phrase it is counting in
     Arabic in every language - that is the text the person recites, not a label the app wrote - and
     exempting content by length alone missed it, because a dhikr is six words. The marker is explicit
     so the app states which strings are content instead of the gate guessing from their size. */
  var isContent = function (e) { try { return !!(e.closest && e.closest('[data-content]')); } catch (x) { return false; } };
  /* The element's own text with every declared-content descendant cut out. A dhikr button is a control
     whose label is chrome and whose phrase is content: measured 2026-12-19, the sweep read
     "Tasbih 0 / 33 · سُبْحَانَ اللَّهِ ›" off the button and failed it, because the marker sits on the span
     inside and the button's own text still carried the Arabic. Exempting the whole button would excuse
     its label too, which is the chrome this row exists to check, so the content is removed instead. */
  var ownText = function (e) {
    try {
      var c = e.cloneNode(true);
      var marked = c.querySelectorAll ? c.querySelectorAll('[data-content]') : [];
      for (var m = 0; m < marked.length; m++) { if (marked[m].parentNode) marked[m].parentNode.removeChild(marked[m]); }
      return (c.innerText || c.textContent || '');
    } catch (x) { return (e.innerText || e.textContent || ''); }
  };
  var els = document.querySelectorAll(sel);
  for (var i = 0; i < els.length; i++) {
    var e = els[i];
    if (isContent(e)) continue;
    var t = (e.tagName === 'INPUT' || e.tagName === 'SELECT')
      ? (e.getAttribute('placeholder') || (e.options && e.selectedIndex >= 0 ? e.options[e.selectedIndex].textContent : '') || '')
      : ownText(e);
    t = (t || '').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (t.length > 120) continue;          /* a long run of text is a passage, not a control */
    /* Whether the element carries a declared-content descendant at all. The 2026-12-19 dhikr button
       failed with its phrase still in its text after the sweep learned to cut [data-content] out, and
       the two possible causes are opposite: the marker is not in the packaged page, or the phrase is
       written straight into the button rather than into a marked span. Printing this makes the next
       red say which, instead of sending the next person to guess. */
    var marked = 0;
    try { marked = e.querySelectorAll ? e.querySelectorAll('[data-content]').length : 0; } catch (x) { marked = -1; }
    seen.push({tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', text: t.slice(0, 120), marked: marked});
  }
  var opts = [];
  var sels = document.querySelectorAll('select');
  for (var j = 0; j < sels.length; j++) {
    for (var k = 0; k < sels[j].options.length; k++) {
      if (isContent(sels[j])) continue;
      var ot = (sels[j].options[k].textContent || '').replace(/\s+/g, ' ').trim();
      if (ot && ot.length <= 120) opts.push({tag: 'option', role: '', text: ot});
    }
  }
  var lang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
  return JSON.stringify({lang: lang, chrome: seen, options: opts, title: document.title || ''});
})()
"""

ARABIC = range(0x0600, 0x0700)


def has_arabic(s):
    return any(ord(ch) in ARABIC for ch in s)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pkg', default=os.environ.get('PKG', 'com.aethon.nur'))
    ap.add_argument('--lang', default='en')
    a = ap.parse_args()

    probe = os.path.join(HERE, 'page-probe.py')
    p = subprocess.run([sys.executable, probe, '--pkg', a.pkg, 'eval', JS],
                       capture_output=True, text=True)
    if p.returncode != 0:
        print('COULD-NOT-RUN: the page could not be asked (page-probe exit %d): %s'
              % (p.returncode, (p.stdout or p.stderr or '').strip()[:300]))
        return 3
    raw = p.stdout.strip()
    try:
        data = json.loads(raw)
    except Exception:
        print('COULD-NOT-RUN: the page answered with something that is not JSON: %s' % raw[:300])
        return 3
    # The probe hands back whatever the page returned, and a page that returns a string gives this
    # script a string: on run 48759877558 that string went straight into .get() below, the script died
    # with an AttributeError, and the exit code was read as "chrome is still Arabic" when nothing had
    # been measured. Refuse here, name what came back, and print no verdict - the same rule as the
    # empty-chrome case below, because an unread page is not a clean page.
    if not isinstance(data, dict):
        shown = repr(data)[:300]
        print('COULD-NOT-RUN: the page answered with %s, not an object: %s'
              % (type(data).__name__, shown))
        print('  Nothing about the chrome was judged on this exit.')
        return 3

    chrome = list(data.get('chrome') or []) + list(data.get('options') or [])
    page_lang = (data.get('lang') or '').split('-')[0].lower()
    print('page lang=%s title=%r chrome strings read=%d' % (page_lang or 'none', data.get('title', ''), len(chrome)))

    # The document's lang attribute is not the switch. Run 48775637939: the control was pressed by the
    # page's own code, Latin text nodes went 2 to 413, and this refusal fired because the page still
    # declared lang=ar - so a row that could see the chrome turn English reported that it had nothing to
    # judge. A stale lang attribute is a real defect, but it is a different one from "the chrome is still
    # Arabic", and folding the two together left neither question answered. It is named here and the
    # chrome below is judged on its own evidence.
    if page_lang and a.lang and page_lang != a.lang:
        print('FINDING: the page reports lang=%s while its chrome reads %s - the switch changed the text but'
              ' not the document language. That is an accessibility defect in the page, not a verdict on the'
              ' chrome strings this row judges below.' % (page_lang, a.lang))
    if not chrome:
        print('COULD-NOT-RUN: no chrome strings were read at all, so "no Arabic in the chrome" would be')
        print('  a statement about an empty set. An empty page is not a clean page.')
        return 3

    bad = [c for c in chrome if has_arabic(c['text'])]
    for c in chrome[:40]:
        mark = 'ARABIC' if has_arabic(c['text']) else 'ok'
        print('  [%s] %-8s %s' % (mark, c['tag'], c['text']))
    if len(chrome) > 40:
        print('  ... %d more' % (len(chrome) - 40))
    if bad:
        print('FAIL: %d of %d chrome strings still carry Arabic characters in %s mode:' % (len(bad), len(chrome), a.lang))
        for c in bad:
            print('  %-8s %s  [data-content descendants: %s]' % (c['tag'], c['text'], c.get('marked', '?')))
        print('  Each one is a string the app itself wrote and did not translate. Content is exempt; this is not content.')
        return 1
    print('PASS: all %d chrome strings are free of Arabic characters in %s mode (content exempt)' % (len(chrome), a.lang))
    return 0


if __name__ == '__main__':
    sys.exit(main())
