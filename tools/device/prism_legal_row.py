#!/usr/bin/env python3
"""Measure the policy row inside the APK's own WebView.

The browser measurement (352x29 on the live page at 390 wide) settles the page, not the app: the app
renders the same page in a WebView, and a WebView is not a browser. This opens the Projects panel in the
running app and prints the box the row actually occupies, so a layout that collapses inside the shell
cannot pass on a number taken from Chrome.

Reads through the same devtools socket arabic_check.py uses, and treats a dead socket as a lost
measurement rather than a crash.
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arabic_check as ac  # noqa: E402  (same directory, same socket helpers)

JS = """(()=>{
 const b=document.getElementById('btnProjects'); if(b) b.click();
 const pm=document.getElementById('pmLegal');
 const r=pm?pm.getBoundingClientRect():null;
 const links=pm?[...pm.querySelectorAll('a')].map(a=>({t:(a.textContent||'').trim(),h:a.getAttribute('href')})):[];
 return JSON.stringify({lang:document.documentElement.lang,dir:document.documentElement.dir,
   found:!!pm,hidden:pm?pm.hidden:null,w:r?Math.round(r.width):0,h:r?Math.round(r.height):0,
   links:links})})()"""


def main():
    pid = ac.pid_of()
    if not pid:
        print("LEGAL ROW: FAIL the app has no pid, so nothing was measured")
        return 1
    ws = ac.connect(pid)
    if ws is None:
        print("LEGAL ROW: FAIL no devtools socket answered, so nothing was measured")
        return 1
    time.sleep(1.5)
    raw = ac.ev(ws, JS)
    if not raw:
        print("LEGAL ROW: FAIL the page answered nothing")
        return 1
    d = json.loads(raw)
    print("LEGAL ROW %s %s" % (d.get("lang"), json.dumps(d, ensure_ascii=False)))
    links = d.get("links") or []
    # The page's own language is part of the measurement: a row measured on the French page says nothing
    # about the Arabic one, and the app follows its stored language before the device's.
    ok = (bool(d.get("found")) and not d.get("hidden") and (d.get("w") or 0) > 0 and (d.get("h") or 0) > 0
          and len(links) >= 2 and d.get("lang") == "ar")
    print("LEGAL ROW: %s lang=%s (must be ar) box %sx%s links %d" % ("PASS" if ok else "FAIL", d.get("lang"), d.get("w"), d.get("h"), len(links)))
    return 0 if ok else 1


sys.exit(main())
