#!/usr/bin/env python3
"""Does the installed app come up in the phone's language, and does a saved choice win?

The page decides its language in one place: a URL parameter, then localStorage "prism-lang", then the
device language matched by base tag (ar-EG finds ar). applyI18n() then sets <html lang> and dir=rtl for
Arabic. The Android shell adds nothing, so this check reads those facts from the page inside the APK,
not from a screenshot.

Three assertions:
  1. cold start with the device set to Arabic, nothing saved -> lang ar, dir rtl, and the visible labels
     actually carry Arabic. An attribute can say ar while the page still paints English, and that is the
     failure a dir check alone would pass, so the label sample is checked too.
  2. the app's own language select (#lsel) set to French -> lang fr, dir ltr, labels back to Latin script
  3. force-stop and relaunch -> still fr, so the saved choice beats the device
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

try:
    import websocket
except Exception:
    print('VERDICT NOT MEASURED [arabic]: websocket-client is not installed, so the app state cannot be read')
    sys.exit(1)

# The package is the APK's own, read from its binary manifest by the caller (gate-port/apk-package.py)
# and passed in. A hardcoded id would force-stop, install over and read the language state of an app
# this run may not be holding, and the verdict would still read like a measurement of the APK.
PKG = os.environ.get('PKG', '').strip()
if not PKG:
    print('VERDICT NOT MEASURED [arabic]: arabic_check.py needs PKG - the package id the APK declares '
          '(read it with cortex-android-src/gate-port/apk-package.py). A guessed id would read the language '
          'state of an app this run did not install.', file=sys.stderr)
    sys.exit(1)
ACT = PKG + '/.MainActivity'
PORT = 9224
ARABIC = re.compile(u'[\u0600-\u06FF]')

STATE_JS = ("JSON.stringify({lang:document.documentElement.lang,dir:document.documentElement.dir,"
            "saved:(function(){try{return localStorage.getItem('prism-lang');}catch(e){return null;}})(),"
            "navLangs:navigator.languages||[navigator.language||''],"
            "arabic:((document.body&&document.body.innerText||'').match(/[\\u0600-\\u06FF]/g)||[]).length,"
            "labels:Array.prototype.slice.call(document.querySelectorAll('[data-i]')).map(function(e){"
            "return (e.textContent||'').trim();}).filter(function(t){return t.length>0;}).slice(0,60),"
            "hasSelect:!!document.querySelector('#lsel')})")

SET_FR_JS = ("(function(){var s=document.querySelector('#lsel');if(!s)return 'no-select';"
             "s.value='fr';s.dispatchEvent(new Event('change',{bubbles:true}));return s.value;})()")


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


def ev(ws, js, ident=[0]):
    ident[0] += 1
    ws.send(json.dumps({'id': ident[0], 'method': 'Runtime.evaluate',
                        'params': {'expression': js, 'returnByValue': True,
                                   'awaitPromise': True, 'userGesture': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == ident[0]:
            return (m.get('result') or {}).get('result', {}).get('value')


def state(ws, tries=40):
    for _ in range(tries):
        v = ev(ws, STATE_JS)
        try:
            got = json.loads(v) if v else {}
        except Exception:
            got = {}
        if got.get('lang'):
            return got
        time.sleep(0.25)
    return {}


def script_share(labels):
    """How many of the sampled labels are in Arabic script, out of the non-empty sample."""
    if not labels:
        return 0.0, 0
    hits = sum(1 for t in labels if ARABIC.search(t))
    return float(hits) / float(len(labels)), len(labels)


def launch(clear_saved=False):
    """Cold start, and read the page's own language facts."""
    sh('adb shell am force-stop %s' % PKG)
    time.sleep(1)
    if clear_saved:
        # A saved choice would hide what the device alone does, so it is cleared for the first launch.
        p = pid_of()
        if p:
            ws = connect(p)
            if ws:
                ev(ws, "try{localStorage.removeItem('prism-lang')}catch(e){}")
                ws.close()
        sh('adb shell am force-stop %s' % PKG)
        time.sleep(1)
    sh('adb shell am start -n %s' % ACT)
    p = pid_of()
    if not p:
        return {}, None
    ws = connect(p)
    if not ws:
        return {}, None
    return state(ws), ws


def main():
    api = sh('adb shell getprop ro.build.version.sdk').strip()
    device = sh('adb shell getprop persist.sys.locale').strip() or sh('adb shell getprop ro.product.locale').strip()
    print('device: api %s, locale %s' % (api, device))
    fails = []

    st, ws = launch(clear_saved=True)
    print('launch 1 (device language, nothing saved): %s' % json.dumps(st, ensure_ascii=False))
    if not st:
        print('VERDICT NOT MEASURED [arabic]: the page never answered, so nothing was read')
        return 1
    share, n = script_share(st.get('labels') or [])
    print('launch 1 label sample: %d labels, %.2f in Arabic script, %s Arabic characters on the page'
          % (n, share, st.get('arabic')))
    if not st.get('saved') and (st.get('lang') != 'ar' or st.get('dir') != 'rtl'):
        fails.append('device language was ignored: lang=%s dir=%s navLangs=%s'
                     % (st.get('lang'), st.get('dir'), st.get('navLangs')))
    if st.get('lang') == 'ar':
        if n < 5:
            fails.append('only %d label(s) were readable, so the painted language was not measured' % n)
        elif share < 0.8 or st.get('arabic', 0) < 20:
            fails.append('lang says ar but the page is still painting English: %.2f of %d labels in '
                         'Arabic script, %s Arabic characters' % (share, n, st.get('arabic')))

    if not ws:
        print('VERDICT NOT MEASURED [arabic]: lost the page before the saved-choice test')
        return 1
    setv = ev(ws, SET_FR_JS)
    time.sleep(1.5)
    after = state(ws)
    share2, n2 = script_share(after.get('labels') or [])
    print('after setting the app select to fr: %s (select reported %s, %.2f of %d labels in Arabic script)'
          % (json.dumps(after, ensure_ascii=False), setv, share2, n2))
    ws.close()
    if setv == 'no-select':
        fails.append('the app has no #lsel language select to drive')
    elif after.get('lang') != 'fr' or after.get('dir') != 'ltr':
        fails.append('the in-app switch did not take: lang=%s dir=%s' % (after.get('lang'), after.get('dir')))
    elif n2 >= 5 and share2 > 0.2:
        fails.append('lang says fr but %.2f of %d labels are still in Arabic script' % (share2, n2))

    st2, ws2 = launch(clear_saved=False)
    print('launch 2 (relaunch, saved choice must win): %s' % json.dumps(st2, ensure_ascii=False))
    if ws2:
        ws2.close()
    if st2.get('lang') != 'fr':
        fails.append('the saved choice did not survive a relaunch: lang=%s saved=%s'
                     % (st2.get('lang'), st2.get('saved')))

    if fails:
        for f in fails:
            print('FAIL: %s' % f)
        print('VERDICT FAIL [arabic] (api %s, locale %s)' % (api, device))
        return 1
    print('VERDICT PASS [arabic] (api %s, locale %s)' % (api, device))
    return 0


if __name__ == '__main__':
    sys.exit(main())
