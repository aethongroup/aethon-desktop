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

LANG = 'de-DE'
# A string the German pack carries and the English interface does not. Read from the pack, not the
# picker: the picker's own label is written by the app, not by the pack.
MARK = 'von DATUM'

READ = r"""
(() => {
  const s = (() => { try { return JSON.parse(localStorage.getItem('lucid.v1') || '{}') || {}; } catch (e) { return {}; } })();
  const packs = Object.keys(window.LUCIDTR || {});
  const txt = (document.body && document.body.innerText) || '';
  return JSON.stringify({
    htmlLang: document.documentElement.lang,
    dir: document.documentElement.dir,
    storedLang: s.lang === undefined ? null : s.lang,
    storedAuto: s.langAuto === undefined ? null : s.langAuto,
    packs: packs,
    packEntries: (window.LUCIDTR && window.LUCIDTR['%s'] ? Object.keys(window.LUCIDTR['%s']).length : 0),
    mark: txt.indexOf('%s') >= 0,
    ready: document.readyState,
    hasSelect: !!document.getElementById('setLang'),
    canFlush: typeof flush === 'function'
  });
})()
""" % (LANG, LANG, MARK)

PICK_ANY = r"""
(() => {
  const sel = document.getElementById('setLang');
  if (!sel) return JSON.stringify({ error: 'no #setLang in the document' });
  const want = 'fr-FR';
  const offered = Array.prototype.some.call(sel.options, o => o.value === want);
  if (!offered) return JSON.stringify({ error: 'the picker does not offer ' + want });
  sel.value = want;
  sel.onchange({ target: sel });
  return JSON.stringify({ picked: sel.value });
})()
"""

PICK = r"""
(() => {
  const sel = document.getElementById('setLang');
  if (!sel) return JSON.stringify({ error: 'no #setLang in the document' });
  const offered = Array.prototype.some.call(sel.options, o => o.value === '%s');
  if (!offered) return JSON.stringify({ error: 'the picker does not offer %s' });
  sel.value = '%s';
  sel.onchange({ target: sel });
  return JSON.stringify({ picked: sel.value });
})()
""" % (LANG, LANG, LANG)

# What the other page does to the store, and then what this page does to it on the way out.
CLOBBER = r"""
(() => {
  const read = () => { try { return JSON.parse(localStorage.getItem('lucid.v1') || '{}') || {}; } catch (e) { return {}; } };
  const before = read();
  const other = Object.assign({}, before, { lang: '__LANG__', langAuto: false });
  localStorage.setItem('lucid.v1', JSON.stringify(other));
  const wrote = read().lang;
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  const after = read();
  let forced = null;
  if (__PLANT__) {
    // The fault, put back on purpose: the older page's own language lands last.
    localStorage.setItem('lucid.v1', JSON.stringify(Object.assign({}, after, { lang: before.lang === undefined ? 'en' : before.lang, langAuto: false })));
    forced = read().lang;
  }
  return JSON.stringify({ beforeLang: before.lang === undefined ? null : before.lang, wrote: wrote,
    afterLang: after.lang === undefined ? null : after.lang, afterAuto: after.langAuto,
    forced: forced });
})()
"""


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
    a = ap.parse_args()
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
    except Exception as e:
        print('COULD-NOT-RUN: the page did not answer (%s)' % e)
        return 3


if __name__ == '__main__':
    sys.exit(main())
