#!/usr/bin/env python3
"""Does a product surface still carry the thing that shows its privacy and terms links?

What this catches: the failure that nearly happened on NUR. The page loaded the shared
legal script, the script's only job was to fill a [data-datum-legal] element, and a
rebuild could drop that element (or the code that builds it) without any error. The
policy stayed live, the script stayed live, and no person could reach the policy.

Where the row comes from differs per surface, and that is why a check on the HTML alone
lies:
  - some pages carry a [data-datum-legal] target in the HTML (PRISM, LUCID, REDLINE)
  - some build it in their own JavaScript (EON, CORTEX, NUR, ORION)
  - some link straight to datum-legal (IDENT, FORGE, the hub, Al-Mahdi)

So this checks the page and every same-origin script it loads. That is still a static
check: it proves the affordance exists in the bytes, not that a person can see it. The
runtime question - is it visible, and how many taps - belongs to the browser check.

A surface whose row lives in JavaScript that this cannot read (a bundle fetched at
runtime) is reported as UNPROVEN rather than PASS, so silence never reads as success.

Usage:  python3 legal-link-check.py [--json]
Exit:   0 no failures, 1 any FAIL.
"""

import json
import re
import sys
import urllib.parse
import urllib.request

SURFACES = [
    ("datum hub", "https://datumhq.pages.dev/"),
    ("IDENT", "https://datumhq.pages.dev/ident/"),
    ("PRISM", "https://prism-axd.pages.dev/"),
    ("LUCID", "https://lucid-aethon.pages.dev/"),
    ("EON", "https://aethon-eon.pages.dev/"),
    ("CORTEX", "https://cortex-datum.pages.dev/"),
    ("FORGE", "https://aethonforge.pages.dev/"),
    ("REDLINE", "https://redline-monitor.pages.dev/"),
    ("ORION", "https://orion-2t5.pages.dev/"),
    ("NUR", "https://nur-bpc.pages.dev/"),
    ("Al-Mahdi", "https://almahdy-store.pages.dev/"),
]

UA = {"User-Agent": "Mozilla/5.0 (legal-link-check)"}
ROW = re.compile(r"data-datum-legal")
DIRECT = re.compile(r"datum-legal\.pages\.dev/[a-z]+/(privacy|terms)")
LOCAL = re.compile(r'href="[^"]*/(privacy|terms)(\.html)?"')


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def same_origin_scripts(html, base):
    out = []
    for src in re.findall(r'<script[^>]+src="([^"]+)"', html):
        u = urllib.parse.urljoin(base, src)
        if urllib.parse.urlparse(u).netloc == urllib.parse.urlparse(base).netloc:
            out.append(u)
    return list(dict.fromkeys(out))


def check(name, url):
    try:
        html = get(url)
    except Exception as e:
        return {"surface": name, "url": url, "state": "FAIL", "why": f"unreachable: {e}"}

    if ROW.search(html):
        return {"surface": name, "url": url, "state": "PASS", "why": "row target in the page"}
    if DIRECT.search(html):
        return {"surface": name, "url": url, "state": "PASS", "why": "direct link to datum-legal"}
    if LOCAL.search(html) and "datum-account.js" not in html:
        return {"surface": name, "url": url, "state": "PASS", "why": "own privacy/terms pages"}

    scripts = same_origin_scripts(html, url)
    unread = []
    for s in scripts:
        try:
            js = get(s)
        except Exception:
            unread.append(s)
            continue
        if ROW.search(js):
            return {"surface": name, "url": url, "state": "PASS",
                    "why": f"row built in {s.rsplit('/', 1)[-1]}"}
        if DIRECT.search(js):
            return {"surface": name, "url": url, "state": "PASS",
                    "why": f"link built in {s.rsplit('/', 1)[-1]}"}

    if unread:
        return {"surface": name, "url": url, "state": "UNPROVEN",
                "why": f"{len(unread)} script(s) could not be read, so a row built there was not seen"}
    if "datum-account.js" in html:
        return {"surface": name, "url": url, "state": "FAIL",
                "why": "loads datum-account.js, but no row target or legal link in the page "
                       "or in any same-origin script it loads"}
    return {"surface": name, "url": url, "state": "FAIL",
            "why": "no legal affordance of any kind"}


def main():
    results = [check(n, u) for n, u in SURFACES]
    if "--json" in sys.argv:
        print(json.dumps(results, indent=1))
    else:
        for r in results:
            print(f"{r['state']:<5} {r['surface']:<10} {r['why']}")
        bad = [r["surface"] for r in results if r["state"] == "FAIL"]
        # UNPROVEN IS NOT A PASS, AND THE SUMMARY IS WHERE THAT GETS LOST. A surface whose bundle could not be
        # read is neither counted in the numerator nor left out of the sentence: it is named, so a run whose
        # count went up because a page stopped loading cannot read as a run whose pages got better.
        unproven = [r["surface"] for r in results if r["state"] == "UNPROVEN"]
        passed = [r for r in results if r["state"] == "PASS"]
        print()
        print(f"{len(passed)}/{len(results)} carry a legal affordance"
              + (f"; failing: {', '.join(bad)}" if bad else "")
              + (f"; UNPROVEN, counted as neither: {', '.join(unproven)}" if unproven else ""))
    return 0 if not any(r["state"] == "FAIL" for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
