#!/usr/bin/env python3
"""Does the page inside a built package carry the same bytes the deployment serves?

    check-package-matches-deployment.py --asar-dir rb --site https://alhayat-789.pages.dev

The desktop release reads the packaged page back and compares its <meta name="build"> stamp with the
shell the site served at fetch time. A stamp is a claim the page makes about itself: a page edited
without its stamp moving passes that check, and the manifest beside it is never read at all. On
2026-12-11 the Al-Hayat package's embedded manifest.webmanifest was compared to the live one by hand
for exactly this reason, because nothing in the release did it.

This compares bytes: sha256 of each file inside the package against sha256 of the same path on the
deployment, printing both hashes, both sizes and the URL each side came from, so a report of this row
can be audited later without guessing which address was read.

Three answers, kept apart:
  0  every file compared matches
  1  a file the deployment serves differs from the copy in the package
  3  the comparison could not be made (the deployment did not answer, or the package carries nothing
     to compare) - this is not a pass and not a difference

A file the package carries and the deployment does not serve at all (a 404) is reported as NOT
MEASURED for that path rather than as a difference: several products generate a manifest at package
time, and calling that a drift would be a verdict about a page that was never asked.
"""

import argparse
import hashlib
import json
import sys
import urllib.error
import urllib.parse
import urllib.request

# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
sys.path.insert(0, __file__.rsplit("/tools/", 1)[0] + "/tools/ci")
try:
    from utf8stdio import *  # noqa: F401,F403
except Exception:  # pragma: no cover - the guard is best effort, the run must not die for it
    for _stream in (sys.stdout, sys.stderr):
        try:
            _stream.reconfigure(encoding="utf-8", errors="backslashreplace")
        except Exception:
            pass

PATHS = ("index.html", "manifest.webmanifest")
UA = "aethon-ci-agent/1 (package-vs-deployment check)"


def sha(b):
    return hashlib.sha256(b).hexdigest()


def fetch(url):
    """(status, body or None, final_url, why). Never raises: the caller decides what an unreadable site means.

    Redirects are followed by hand because urllib does not follow 308, and a deployment that answers
    /index.html with 308 -> / would otherwise read as "the site did not answer" when it answered with a
    redirect to the very bytes being compared. The address returned is the one that finally served them,
    because a row that prints the address it asked for is not auditable afterwards.
    """
    seen = []
    for _ in range(6):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Cache-Control": "no-cache"})
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                return r.status, r.read(), r.geturl(), ""
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308) and e.headers.get("Location"):
                nxt = urllib.parse.urljoin(url, e.headers["Location"])
                seen.append("%s -> %s" % (e.code, nxt))
                url = nxt
                continue
            return e.code, None, url, "HTTP %s" % e.code
        except Exception as e:
            return 0, None, url, "%s: %s" % (type(e).__name__, e)
    return 0, None, url, "more than 5 redirects (%s)" % ", ".join(seen)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--asar-dir", required=True, help="directory the asar was extracted into")
    ap.add_argument("--site", required=True, help="the address the package says it wraps")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    rows, verdict = [], 0
    for path in PATHS:
        local = "%s/renderer/%s" % (a.asar_dir.rstrip("/"), path)
        url = "%s/%s" % (a.site.rstrip("/"), path)
        try:
            with open(local, "rb") as f:
                packed = f.read()
        except OSError:
            rows.append({"path": path, "state": "not-in-package", "url": url})
            print("%-22s NOT MEASURED: the package carries no renderer/%s, so there is nothing to compare" % (path, path))
            continue
        status, live, final_url, why = fetch(url)
        if live is None:
            if status == 404:
                rows.append({"path": path, "state": "not-served", "url": url, "package_sha256": sha(packed),
                             "package_bytes": len(packed)})
                print("%-22s NOT MEASURED: the package carries %d bytes (sha256 %s) and %s answers 404, so this path was not compared"
                      % (path, len(packed), sha(packed)[:16], final_url))
                continue
            verdict = 3
            rows.append({"path": path, "state": "could-not-read", "url": url, "why": why})
            print("%-22s COULD-NOT-RUN: %s did not answer (%s), so the package's copy was not compared" % (path, url, why))
            continue
        same = sha(packed) == sha(live)
        rows.append({"path": path, "state": "match" if same else "differs", "url": final_url,
                     "package_sha256": sha(packed), "package_bytes": len(packed),
                     "site_sha256": sha(live), "site_bytes": len(live)})
        print("%-22s package %d bytes sha256 %s | %s %d bytes sha256 %s | %s"
              % (path, len(packed), sha(packed)[:16], final_url, len(live), sha(live)[:16],
                 "MATCH" if same else "DIFFERS"))
        if not same and verdict == 0:
            verdict = 1

    if a.json:
        print(json.dumps({"site": a.site, "verdict": verdict, "rows": rows}, ensure_ascii=False))
    if verdict == 0:
        print("PASS: the package carries the bytes %s serves, read from that address" % a.site)
    elif verdict == 1:
        print("FAIL: the package carries bytes %s does not serve - an installed app would show a page the deployment has moved past" % a.site)
    else:
        print("COULD-NOT-RUN: the comparison could not be made, which is not a pass and not a difference")
    return verdict


if __name__ == "__main__":
    sys.exit(main())
