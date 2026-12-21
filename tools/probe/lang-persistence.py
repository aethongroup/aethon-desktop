#!/usr/bin/env python3
"""Does LUCID keep an interface language a person picked, and does it keep it when another page is open?

    python3 tools/probe/lang-persistence.py --port 9333 --case pick
    python3 tools/probe/lang-persistence.py --port 9333 --case clobber
    python3 tools/probe/lang-persistence.py --port 9333 --case clobber --plant

The page must already be open with --remote-debugging-port, the way the other rigs read a page
(tools/mac/read-row.py). --url navigates it there first, so one call can start from anywhere.

Two cases, because there are two ways the store can lose a language and only one of them is visible by
picking:

  pick     The path a person takes. Select de-DE in the app's own control, read the document language,
           the stored value and the pack; reload; read all three again. A dictionary of 98 languages is
           worth nothing if the page comes back in English.

  clobber  The path nobody takes on purpose. A page that loaded earlier holds its own settings in
           memory and writes them back on pagehide. If a second page stored a language in the meantime,
           that write puts the older language back and the choice is gone from the store. This case
           opens no second tab: it stores a language the way the other tab would, then fires the
           pagehide event this page listens for, which is the exact write that loses it.

Exit 0 when the case passed, 1 when it failed, 3 when the page could not be asked. A page that cannot be
asked is never reported as a page that lost the language.

--plant makes the case fail on purpose, by putting the old language back into the store after the other
page's write, exactly as the fault does. It must come back 1 and say PLANTED FAULT SEEN: a check that
cannot go red is not evidence that anything is green.
"""
import argparse
import importlib.util
import json
import os
import sys
import time
import urllib.request

_here = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('page_state', os.path.join(_here, '..', 'android', 'page-state.py'))
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
WS = _mod.WS

# Overwritten from --lang in main(): this is only the value used before the arguments are read, and the row's own
# spelling is what every case compares against.
LANG = 'de-DE'

# WHAT THIS PROBE NEEDS TO KNOW ABOUT A PRODUCT, AND WHY NONE OF IT IS ITS OWN TO ASSUME.
#
# Until now the four facts below were LUCID's, hardcoded: its storage key, its pack global, its picker's
# id and a string only its German pack carries. So `clobber` and `clobber --plant` could only ever run
# against LUCID, and every other product's row said the case was not measured. A product that keeps a
# picked language and still loses it to a hidden page's write is the failure that matters, and only one
# product could be tested for it. The four are arguments now, with LUCID's own values as defaults so
# nothing that calls this today has to change.
DEFAULTS = {
    'store': 'lucid.v1',        # the key the app keeps its own record under
    'pack': 'LUCIDTR',          # the global its translation packs hang off
    'picker': 'setLang',        # the id of the element that changes the language
    'mark': 'von DATUM',        # a string the German pack carries and the English interface does not
    'shape': 'object',          # how the language is stored: an object with .lang/.langAuto, or a bare string
    'picker_kind': 'select',    # how the language is changed: a native select, or a control that is clicked
    'picker_click': '',         # for picker_kind=click, the selector of the control that picks the language
    'lang': 'de-DE',            # the language the pick case chooses; products name it in their own spelling
    'pack_kind': 'global',      # global: window.<pack>[<lang>] is the pack. flat: window.<pack> IS the pack
}

_READ = r"""
(() => {
  // THE STORE IS NOT ALWAYS AN OBJECT. CORTEX writes a JSON-quoted string (main.js stores
  // JSON.stringify(lang) under omni.lang and reads it back with JSON.parse) and PRISM writes a bare one
  // (index.html stores the code itself under prism-lang and normalises the raw string on read), so a
  // JSON.parse that throws was caught as {} and the probe then reported a lost language about a store it
  // could not read. The two were named the wrong way round here until 2026-12-22, which is the shape of
  // mistake that makes the next person pass --store-shape string for PRISM and get a green out of a store
  // the app never reads. --store-shape names which it is; the reading below follows the name.
  const raw = localStorage.getItem('__STORE__');
  let s = {};
  if ('__SHAPE__' === 'string') {
    s = { lang: (raw === null || raw === '' ? undefined : (() => { try { const p = JSON.parse(raw); return typeof p === 'string' ? p : raw; } catch (e) { return raw; } })()) };
  } else {
    try { s = JSON.parse(raw || '{}') || {}; } catch (e) { s = {}; }
  }
  // THE PACK IS NOT ALWAYS KEYED BY LANGUAGE. LUCID's global holds one object per language; CORTEX's
  // window.__I18NPACK is the translation map itself, so a lookup by language returns nothing and the
  // probe would report an empty pack for a page that is fully translated. --pack-kind names which it is.
  const pk = window.__PACK__ || {};
  const packs = ('__PACK_KIND__' === 'flat') ? ['(flat)'] : Object.keys(pk);
  const txt = (document.body && document.body.innerText) || '';
  return JSON.stringify({
    htmlLang: document.documentElement.lang,
    dir: document.documentElement.dir,
    storedLang: s.lang === undefined ? null : s.lang,
    storedAuto: s.langAuto === undefined ? null : s.langAuto,
    packs: packs,
    packEntries: ('__PACK_KIND__' === 'flat'
      ? Object.keys(pk).length
      : (pk['__LANG__'] ? Object.keys(pk['__LANG__']).length : 0)),
    mark: txt.indexOf('__MARK__') >= 0,
    ready: document.readyState,
    hasSelect: ('__PICKER_KIND__' === 'click'
      ? !!document.querySelector('__PICKER_CLICK__')
      : !!document.getElementById('__PICKER__')),
    canFlush: typeof flush === 'function'
  });
})()
"""

_PICK_ANY = r"""
(() => {
  const sel = document.getElementById('__PICKER__');
  if (!sel) return JSON.stringify({ error: 'no #__PICKER__ in the document' });
  const want = 'fr-FR';
  const offered = Array.prototype.some.call(sel.options, o => o.value === want);
  if (!offered) return JSON.stringify({ error: 'the picker does not offer ' + want });
  sel.value = want;
  sel.onchange({ target: sel });
  return JSON.stringify({ picked: sel.value });
})()
"""

_PICK = r"""
(() => {
  const sel = document.getElementById('__PICKER__');
  if (!sel) return JSON.stringify({ error: 'no #__PICKER__ in the document' });
  const offered = Array.prototype.some.call(sel.options, o => o.value === '__LANG__');
  if (!offered) return JSON.stringify({ error: 'the picker does not offer __LANG__' });
  sel.value = '__LANG__';
  sel.onchange({ target: sel });
  return JSON.stringify({ picked: sel.value });
})()
"""

# What the other page does to the store, and then what this page does to it on the way out.
_CLOBBER = r"""
(() => {
  const rawOf = () => localStorage.getItem('__STORE__');
  const read = () => {
    const raw = rawOf();
    if ('__SHAPE__' === 'string') {
      if (raw === null || raw === '') return {};
      try { const p = JSON.parse(raw); return { lang: typeof p === 'string' ? p : raw }; } catch (e) { return { lang: raw }; }
    }
    /* A bare value: the page wrote the code itself, not a JSON encoding of it. PRISM stores
       localStorage.setItem('prism-lang', LANG) and reads it back through a normaliser that trims the raw
       string and matches it exactly, so a JSON-quoted "de" is not a language to that app - it falls back to
       the device default. Reading it through the string shape would have reported de out of a store the app
       was not reading: a green about a value the page never used. */
    if ('__SHAPE__' === 'bare') { return raw === null ? {} : { lang: raw }; }
    try { return JSON.parse(raw || '{}') || {}; } catch (e) { return {}; }
  };
  const write = (o) => {
    if ('__SHAPE__' === 'string') { localStorage.setItem('__STORE__', JSON.stringify(o.lang)); }
    else if ('__SHAPE__' === 'bare') { localStorage.setItem('__STORE__', o.lang); }
    else { localStorage.setItem('__STORE__', JSON.stringify(o)); }
  };
  const before = read();
  const other = Object.assign({}, before, { lang: '__LANG__', langAuto: false });
  write(other);
  const wrote = read().lang;
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  const after = read();
  let forced = null;
  if (__PLANT__) {
    // The fault, put back on purpose: the older page's own language lands last.
    write(Object.assign({}, after, { lang: before.lang === undefined ? 'en' : before.lang, langAuto: false }));
    forced = read().lang;
  }
  return JSON.stringify({ beforeLang: before.lang === undefined ? null : before.lang, wrote: wrote,
    afterLang: after.lang === undefined ? null : after.lang,
    // A shape whose read() carries only { lang: raw } has no langAuto at all, and an undefined value is dropped
    // by JSON.stringify - so the key arrived missing and the Python side reported a KeyError as "the page did not
    // answer". Null says the expression read nothing; the missing key said nothing at all.
    afterAuto: after.langAuto === undefined ? null : after.langAuto,
    forced: forced });
})()
"""


_PICK_CLICK = r"""
(() => {
  const el = document.querySelector('__PICKER_CLICK__');
  if (!el) return JSON.stringify({ error: 'no __PICKER_CLICK__ in the document' });
  el.click();
  return JSON.stringify({ clicked: '__PICKER_CLICK__' });
})()
"""


def build(store, pack, picker, mark, shape='object', picker_kind='select', picker_click='',
          lang=LANG, pack_kind='global'):
    """The expressions, for one product. Nothing here reads a default: the caller names them."""
    def fill(t):
        return (t.replace('__STORE__', store).replace('__PACK__', pack)
                 .replace('__PICKER__', picker).replace('__MARK__', mark)
                 .replace('__SHAPE__', shape).replace('__PICKER_KIND__', picker_kind)
                 .replace('__PICKER_CLICK__', picker_click)
                 .replace('__LANG__', lang).replace('__PACK_KIND__', pack_kind))
    pick = fill(_PICK_CLICK) if picker_kind == 'click' else fill(_PICK)
    return {'read': fill(_READ), 'pick_any': fill(_PICK_ANY), 'pick': pick, 'clobber': fill(_CLOBBER)}


# Filled by main() before any case runs, from the arguments and the product's own declarations.
READ = _READ
PICK_ANY = _PICK_ANY
PICK = _PICK
CLOBBER = _CLOBBER


def page_target(port):
    with urllib.request.urlopen('http://127.0.0.1:%d/json' % port, timeout=10) as r:
        targets = json.load(r)
    for t in targets:
        if t.get('type') == 'page' and t.get('webSocketDebuggerUrl'):
            return t
    raise IOError('no page target in /json')


class Page:
    def __init__(self, port, timeout):
        t = page_target(port)
        self.ws = WS(t['webSocketDebuggerUrl'], timeout=timeout)
        self.n = 0

    def call(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get('id') == self.n:
                return msg

    def js(self, expr):
        msg = self.call('Runtime.evaluate', expression=expr, awaitPromise=True, returnByValue=True)
        res = (msg.get('result') or {})
        if 'exceptionDetails' in res:
            raise RuntimeError('the expression threw: %s' % json.dumps(res['exceptionDetails'])[:400])
        val = (res.get('result') or {}).get('value')
        if not isinstance(val, str):
            raise RuntimeError('the page returned no reading: %r' % (val,))
        return json.loads(val)

    def href(self):
        return self.js('JSON.stringify({ h: location.href })')['h']

    def wait_ready(self, seconds=20):
        end = time.time() + seconds
        while time.time() < end:
            try:
                d = self.js(READ)
            except Exception:
                time.sleep(0.3)
                continue
            if d.get('ready') == 'complete' and d.get('hasSelect'):
                return d
            time.sleep(0.3)
        return self.js(READ)


def say(ok, line):
    print('%s %s' % ('PASS' if ok else 'FAIL', line))


def case_pick(page, plant):
    before = page.wait_ready()
    print('before the pick: html lang=%r stored=%r auto=%r packs=%s'
          % (before['htmlLang'], before['storedLang'], before['storedAuto'], before['packs']))
    picked = page.js(PICK)
    if picked.get('error'):
        print('COULD-NOT-RUN: %s' % picked['error'])
        return 3
    time.sleep(1.5)
    after_pick = page.js(READ)
    say(after_pick['htmlLang'] == LANG, 'html lang after the pick is %r' % after_pick['htmlLang'])
    say(after_pick['storedLang'] == LANG and after_pick['storedAuto'] is False,
        'the store holds %r with langAuto=%r' % (after_pick['storedLang'], after_pick['storedAuto']))
    say(after_pick['packEntries'] > 0, 'the %s pack is in memory (%d entries)' % (LANG, after_pick['packEntries']))
    say(after_pick['mark'], 'the German string %r is on the page' % MARK)

    page.call('Page.navigate', url=page.href())
    time.sleep(0.5)
    after = page.wait_ready()
    print('after the reload: html lang=%r stored=%r auto=%r packs=%s mark=%s'
          % (after['htmlLang'], after['storedLang'], after['storedAuto'], after['packs'], after['mark']))
    ok = (after['htmlLang'] == LANG and after['storedLang'] == LANG and after['storedAuto'] is False
          and after['packEntries'] > 0 and after['mark'])
    say(ok, 'the reload came back in %s with the German string on the page' % LANG)
    if plant:
        print('PLANTED FAULT SEEN' if not ok else 'PLANTED FAULT NOT SEEN: the check stayed green, so it proves nothing')
        return 1 if not ok else 3
    return 0 if ok else 1


def case_clobber(page, plant):
    state = page.wait_ready()
    print('the page is in html lang=%r, store holds %r (langAuto=%r)'
          % (state['htmlLang'], state['storedLang'], state['storedAuto']))
    # The page has to hold a language other than the one the other page stores, or the case proves
    # nothing. Clearing the store does not do it: the page writes its own settings back on the way out,
    # which is the very behaviour under test, so it lands in the language it was already in. So pick a
    # different language through the app's own control instead.
    if state['storedLang'] == LANG or state['htmlLang'] == LANG:
        page.js(PICK_ANY)
        time.sleep(1.5)
        page.call('Page.navigate', url=page.href())
        time.sleep(0.5)
        state = page.wait_ready()
        print('reset through the picker: html lang=%r, store holds %r (langAuto=%r)'
              % (state['htmlLang'], state['storedLang'], state['storedAuto']))
        if state['storedLang'] == LANG or state['htmlLang'] == LANG:
            print('COULD-NOT-RUN: the page will not leave %s, so the two languages cannot differ' % LANG)
            return 3
    d = page.js(CLOBBER.replace('__LANG__', LANG).replace('__PLANT__', 'true' if plant else 'false'))
    print('before: %r; the other page stored: %r; after this page left: %r (langAuto=%r)%s'
          % (d['beforeLang'], d['wrote'], d['afterLang'], d['afterAuto'],
             ('; the fault was put back, store now %r' % d['forced']) if d['forced'] else ''))
    ok = (d['forced'] if (plant and d['forced']) else d['afterLang']) == LANG
    say(ok, 'the store kept %s after the older page wrote its own settings back' % LANG)
    if plant:
        print('PLANTED FAULT SEEN' if not ok else 'PLANTED FAULT NOT SEEN: the check stayed green, so it proves nothing')
        return 1 if not ok else 3
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=9333)
    ap.add_argument('--url', default=None)
    ap.add_argument('--case', choices=['pick', 'clobber'], default='pick')
    ap.add_argument('--plant', action='store_true')
    ap.add_argument('--timeout', type=float, default=25)
    # THE PRODUCT'S FOUR FACTS. Defaults are LUCID's, so a caller that names nothing measures LUCID as
    # it always did; a row for another product names its own and the same three cases run against it.
    ap.add_argument('--store', default=DEFAULTS['store'],
                    help="the localStorage key the app keeps its record under (default: %(default)s)")
    ap.add_argument('--pack', default=DEFAULTS['pack'],
                    help="the global the app's translation packs hang off (default: %(default)s)")
    ap.add_argument('--picker', default=DEFAULTS['picker'],
                    help="the id of the element that changes the language (default: %(default)s)")
    ap.add_argument('--mark', default=DEFAULTS['mark'],
                    help="a string the German pack carries and the English interface does not (default: %(default)s)")
    # HOW THE LANGUAGE IS STORED, AND HOW IT IS CHANGED. CORTEX keeps a bare string under omni.lang and
    # changes language from a settings panel rather than a native select; PRISM keeps a JSON string. A
    # probe that assumes one shape reports a lost language about a store it cannot read.
    ap.add_argument('--store-shape', choices=['object', 'string', 'bare'], default=DEFAULTS['shape'],
                    help="object: a JSON record with .lang and .langAuto. string: the language itself, bare or JSON-quoted (default: %(default)s)")
    ap.add_argument('--picker-kind', choices=['select', 'click'], default=DEFAULTS['picker_kind'],
                    help="select: a native <select> whose options and onchange the probe drives. click: a control it clicks (default: %(default)s)")
    ap.add_argument('--picker-click', default=DEFAULTS['picker_click'],
                    help="with --picker-kind click, the selector of the control that picks the language")
    ap.add_argument('--lang', default=DEFAULTS['lang'],
                    help="the language the pick case chooses, in the product's own spelling (default: %(default)s)")
    ap.add_argument('--pack-kind', choices=['global', 'flat'], default=DEFAULTS['pack_kind'],
                    help="global: window.<pack>[<lang>] is the pack. flat: window.<pack> IS the translation map (default: %(default)s)")
    a = ap.parse_args()
    if a.picker_kind == 'click' and not a.picker_click:
        print('COULD-NOT-RUN: --picker-kind click needs --picker-click, the selector of the control that '
              'picks the language. Without it there is nothing to click and the pick case would measure '
              'nothing while reporting a language that never changed.')
        return 3
    # THE LANGUAGE IS THE ROW'S OWN WORD FOR IT, NOT A CONSTANT IN THIS FILE. Measured 2026-12-21: CORTEX's row
    # declares --lang de - its data-lang values are base tags - and the clobber case wrote 'de' and then compared
    # it against the module's hardcoded 'de-DE', so a store that had kept the language exactly as the page wrote it
    # was reported as having lost it. The harness's own constant was taking the blame onto the product, which is
    # the same defect as the missing afterAuto key. --lang is now the expected value everywhere LANG is read.
    # MARK had the same defect LANG had: it was read in the pick path and never bound, so the pick case died
    # with "name 'MARK' is not defined" and reported COULD-NOT-RUN after it had already measured the page.
    # The harness's own constant was taking the blame onto the product again.
    global READ, PICK_ANY, PICK, CLOBBER, LANG, MARK
    LANG = a.lang
    MARK = a.mark
    built = build(a.store, a.pack, a.picker, a.mark, a.store_shape, a.picker_kind, a.picker_click,
                  a.lang, a.pack_kind)
    READ, PICK_ANY, PICK, CLOBBER = built['read'], built['pick_any'], built['pick'], built['clobber']
    if not a.store or not a.pack or not a.picker or not a.mark:
        print('COULD-NOT-RUN: a product storage key, pack global, picker and mark are what this probe '
              + 'measures, and one of them is empty, so nothing would be read from the page.')
        return 3
    try:
        page = Page(a.port, a.timeout)
    except Exception as e:
        print('COULD-NOT-RUN: no devtools page on port %d (%s)' % (a.port, e))
        return 3
    if a.url:
        page.call('Page.navigate', url=a.url)
        time.sleep(0.5)
    try:
        if a.case == 'pick':
            return case_pick(page, a.plant)
        return case_clobber(page, a.plant)
    except KeyError as e:
        # A key the probe's own expression failed to return is not the page failing to answer. Measured
        # 2026-12-21: the string shape's read() carries only { lang: raw }, so after.langAuto was undefined,
        # JSON.stringify dropped the key, and every string-store row reported "the page did not answer" while
        # the page had answered perfectly - the probe blamed the product for its own missing field.
        print("COULD-NOT-RUN: the probe's own expression returned no %s, so nothing was measured about the page" % e)
        return 3
    except Exception as e:
        print("COULD-NOT-RUN: the probe's own expression failed before it could read the page (%s)" % e)
        return 3


if __name__ == '__main__':
    sys.exit(main())
