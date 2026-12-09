#!/usr/bin/env python3
"""Does an installed PRISM keep its data and open when the next version is installed over it?

The language gate installs a build onto an empty emulator, so it cannot say whether a phone that already
has the app can update in place. An update is refused when the signing certificate or the package id
differs, and it loses data when the app's storage is not carried over. Both are measured here on the real
emulator, in two calls around the install:

  update_check.py plant    open the installed app, write sentinel data into it, read it back
  update_check.py verify   after `adb install -r`, open the app and require the same data, a settled page

The sentinel is written through the page, the way the app stores its own data: localStorage (the project
index, a project, the saved language) and an IndexedDB record. A pass means the data the user made before
the update is there after it. Nothing is a pass because a page opened.

Env: PKG (the package id read from the APK), EXPECT_VERSION_CODE (verify only).
"""
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arabic_check as ac  # noqa: E402  (same CDP helpers and settle rule the language gate uses)

SENTINEL = {
    'prism-projects': json.dumps([{'id': 'gate-sentinel', 'name': 'update gate sentinel', 't': 1}]),
    'prism-project:gate-sentinel': json.dumps({'name': 'update gate sentinel', 'clips': ['kept']}),
    'prism-cur': 'gate-sentinel',
    'prism-lang': 'de',
}
FLUSH_WAIT_S = 12
IDB_NAME, IDB_STORE, IDB_KEY, IDB_VAL = 'update-gate-db', 'kv', 'sentinel', 'kept-across-update'

PLANT_JS = """(async function(){
  var S=%s;
  for (var k in S) localStorage.setItem(k, S[k]);
  await new Promise(function(res, rej){
    var r=indexedDB.open(%s,1);
    r.onupgradeneeded=function(){r.result.createObjectStore(%s);};
    r.onerror=function(){rej(r.error);};
    r.onsuccess=function(){var tx=r.result.transaction(%s,'readwrite');tx.objectStore(%s).put(%s,%s);
      tx.oncomplete=function(){r.result.close();res();};tx.onerror=function(){rej(tx.error);};};
  });
  return 'planted';
})()""" % (json.dumps(SENTINEL), json.dumps(IDB_NAME), json.dumps(IDB_STORE), json.dumps(IDB_STORE),
           json.dumps(IDB_STORE), json.dumps(IDB_VAL), json.dumps(IDB_KEY))

READ_JS = """(async function(){
  var S=%s, out={ls:{}, idb:null};
  for (var k in S) out.ls[k]=localStorage.getItem(k);
  out.idb=await new Promise(function(res){
    var r=indexedDB.open(%s,1);
    r.onupgradeneeded=function(){r.result.createObjectStore(%s);};
    r.onerror=function(){res('error');};
    r.onsuccess=function(){var g=r.result.transaction(%s,'readonly').objectStore(%s).get(%s);
      g.onsuccess=function(){r.result.close();res(g.result===undefined?null:g.result);};
      g.onerror=function(){res('error');};};
  });
  return JSON.stringify(out);
})()""" % (json.dumps(SENTINEL), json.dumps(IDB_NAME), json.dumps(IDB_STORE), json.dumps(IDB_STORE),
           json.dumps(IDB_STORE), json.dumps(IDB_KEY))


def open_app():
    """Cold start and read the page, retrying when the page's debug connection drops.

    Run 48281916342: after `adb install -r` the new version started, the page connection was lost in the
    middle of the first read ("Connection to remote host was lost") with the emulator logging graphics
    buffer errors, and the whole gate died with a traceback and no verdict. A dropped connection is the
    emulator, not a measurement, so the app is opened again, up to three times, and every attempt is
    printed. If all three drop, the result is NOT MEASURED, never a pass and never a data-loss claim.
    """
    last = None
    for attempt in (1, 2, 3):
        try:
            st, ws = ac.launch(clear_saved=False)
            if ws is not None:
                if attempt > 1:
                    print('opened on attempt %d after: %s' % (attempt, last))
                return st, ws
            last = 'no page connection'
        except Exception as e:  # websocket closed, device offline
            last = '%s: %s' % (type(e).__name__, str(e)[:100])
        print('open attempt %d failed: %s' % (attempt, last))
        ac.sh('adb shell am force-stop %s' % ac.PKG)
        time.sleep(5)
    return None, None


def installed():
    """versionCode, versionName, signer digest of what is installed, from the package manager."""
    out = ac.sh('adb shell dumpsys package %s' % ac.PKG)
    vc = re.search(r'versionCode=(\d+)', out)
    vn = re.search(r'versionName=(\S+)', out)
    sg = re.search(r'signatures=PackageSignatures\{[^\[]*\[([0-9a-f]+)\]', out)
    return (int(vc.group(1)) if vc else None, vn.group(1) if vn else None, sg.group(1) if sg else None)


def read_data(ws):
    v = ac.ev(ws, READ_JS)
    try:
        return json.loads(v) if v else None
    except Exception:
        return None


def data_kept(got):
    """Is what was planted still there? Every key must be byte-equal, except the project index.

    The app itself rewrites 'prism-projects' at launch: it adds an entry for the current project when
    one is missing (run 48279374081: a {pid, name, updated, dur} entry for 'gate-sentinel' appended after
    the planted one). Requiring byte equality there fails an app that kept the data and then did its job.
    For that one key the planted entry must still be in the list, unchanged; every other key, and the
    IndexedDB record, must be exactly what was written.
    """
    if not got or 'ls' not in got:
        return False, ['the page data could not be read']
    bad = []
    for k, v in SENTINEL.items():
        have = got['ls'].get(k)
        if k == 'prism-projects':
            try:
                want = json.loads(v)[0]
                ok = any(e == want for e in json.loads(have or '[]'))
            except Exception:
                ok = False
            if not ok:
                bad.append('the planted project index entry is gone from %r' % (have,))
        elif have != v:
            bad.append('localStorage %r changed or was lost: %r' % (k, have))
    if got.get('idb') != IDB_VAL:
        bad.append('the IndexedDB record was lost: %r' % (got.get('idb'),))
    return (not bad), bad


def plant():
    st, ws = open_app()
    if ws is None:
        print('NOT MEASURED: the installed app did not open, so no data could be planted')
        return 1
    r = ac.ev(ws, PLANT_JS)
    got = read_data(ws)
    ok = data_kept(got)[0]
    print('planted: %s; read back in the same session: %s' % (r, 'same' if ok else 'DIFFERENT %r' % (got,)))
    vc, vn, sg = installed()
    print('installed before: versionCode=%s versionName=%s signer=%s' % (vc, vn, sg))
    ws.close()
    # Chromium commits localStorage to disk a few seconds after a write; IndexedDB commits when its
    # transaction completes. A force-stop inside that window loses the localStorage write, and the first
    # run of this gate (run 48275523034) read exactly that as "data lost over the update": the IndexedDB
    # record survived, the localStorage keys did not, and the page's own earlier keys were intact. So the
    # data is given time to reach disk, and then a CONTROL proves it did: force-stop and reopen the SAME
    # version and read it back. If the control fails the test is invalid and says so; the update is not
    # blamed for what a plain restart also loses.
    time.sleep(FLUSH_WAIT_S)
    ac.sh('adb shell am force-stop %s' % ac.PKG)
    time.sleep(1)
    st2, ws2 = open_app()
    ctl = read_data(ws2) if ws2 else None
    ctl_ok, ctl_bad = data_kept(ctl)
    print('control, same version after a force-stop and reopen: %s' % ('data kept' if ctl_ok else 'DATA NOT KEPT %r' % (ctl_bad,)))
    if ws2:
        ws2.close()
    ac.sh('adb shell am force-stop %s' % ac.PKG)
    time.sleep(1)
    ok = ok and ctl_ok
    print('PLANT %s' % ('OK' if ok else 'FAILED (the test could not hold its own data across a restart, so it says nothing about the update)'))
    return 0 if ok else 1


def verify():
    want = int(os.environ.get('EXPECT_VERSION_CODE', '0') or 0)
    vc, vn, sg = installed()
    print('installed after: versionCode=%s versionName=%s signer=%s' % (vc, vn, sg))
    st, ws = open_app()
    if ws is None:
        print('NOT MEASURED: the updated app could not be opened in 3 attempts, so nothing was read; this is not a pass and not a data-loss finding')
        return 1
    got = read_data(ws)
    lines = ac.lines_of(st) if st else []
    problems = []
    if want and vc != want:
        problems.append('installed versionCode %s is not the APK\'s %s' % (vc, want))
    problems.extend(data_kept(got)[1])
    if len(lines) < ac.VISIBLE_MIN:
        problems.append('the updated page painted %d visible lines, under the floor of %d' % (len(lines), ac.VISIBLE_MIN))
    lang = (st or {}).get('lang')
    if lang != SENTINEL['prism-lang']:
        problems.append('the saved language was not honoured: page lang %r, saved %r' % (lang, SENTINEL['prism-lang']))
    print('after the update: %d visible lines, page lang %s, localStorage keys %s, IndexedDB %r'
          % (len(lines), lang, 'all kept' if data_kept(got)[0] else 'CHANGED', got and got['idb']))
    ws.close()
    if problems:
        for p in problems:
            print('FAIL: ' + p)
        print('VERDICT FAIL update')
        return 1
    print('VERDICT PASS update (versionCode %s, data and saved language kept, %d visible lines)' % (vc, len(lines)))
    return 0


if __name__ == '__main__':
    if not ac.PKG:
        print('PKG is not set: the package id comes from the APK, never from a guess')
        sys.exit(2)
    mode = sys.argv[1] if len(sys.argv) > 1 else ''
    if mode == 'plant':
        sys.exit(plant())
    if mode == 'verify':
        sys.exit(verify())
    print('usage: update_check.py plant|verify')
    sys.exit(2)
