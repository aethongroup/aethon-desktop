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
import re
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


ROOM_BASE_INJECT = re.compile(rb'<script>window\.AH_ROOM_BASE="[^"]*";</script>\n?')


def normalise(path, packed, live):
    """Undo the rewrite the fetcher applies, so the comparison is bytes-to-bytes on the same document.

    Measured 2026-12-23: desktop 1.5.80 and 1.5.81 both failed this check with index.html 2,559 bytes in the
    package against 2,463 served, and the difference is exactly one line the fetcher injects:

        <script>window.AH_ROOM_BASE="https://alhayat-room.aethongroup.workers.dev/room/hayat";</script>

    That line is the fetcher's documented rewrite, not staleness - manifest.webmanifest came back byte-identical
    in the same run, which is what proved the host and the path were right. So the comparison removes that one
    injection from the packaged copy and compares the rest byte for byte: identical after normalisation still
    proves the package came from the served page, which a stamp alone cannot (a stamp survives a stale copy).

    Returns (normalised_bytes, note) or (None, why) when the rewrite is present in a shape this cannot undo.
    """
    if path != 'index.html':
        return packed, ''
    m = ROOM_BASE_INJECT.search(packed)
    if not m:
        return packed, ''
    if ROOM_BASE_INJECT.search(live):
        return None, 'both copies carry the room-base injection, so which one is the rewrite cannot be told'
    return packed[:m.start()] + packed[m.end():], 'removed the room-base injection (%d bytes)' % (m.end() - m.start())


def compare(asar_dir, site, as_json=False):
    """Compare every path in PATHS: the package's copy against the bytes the deployment serves.

    Returns 0 every compared path agrees, 1 one differs, 3 nothing was compared. It prints as it goes,
    so the caller's log carries the hashes the verdict was made from.
    """
    rows, verdict = [], 0
    compared = 0
    for path in PATHS:
        local = "%s/renderer/%s" % (asar_dir.rstrip("/"), path)
        url = "%s/%s" % (site.rstrip("/"), path)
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
        packed_cmp, note = normalise(path, packed, live)
        if packed_cmp is None:
            verdict = 3
            rows.append({"path": path, "state": "could-not-normalise", "url": final_url, "why": note})
            print("%-22s COULD-NOT-RUN: %s" % (path, note))
            continue
        if note:
            print("%-22s normalised: %s" % (path, note))
        same = sha(packed_cmp) == sha(live)
        compared += 1
        rows.append({"path": path, "state": "match" if same else "differs", "url": final_url,
                     "package_sha256": sha(packed), "package_bytes": len(packed),
                     "site_sha256": sha(live), "site_bytes": len(live)})
        print("%-22s package %d bytes sha256 %s%s | %s %d bytes sha256 %s | %s"
              % (path, len(packed), sha(packed_cmp)[:16], " (normalised)" if note else "", final_url, len(live), sha(live)[:16],
                 "MATCH" if same else "DIFFERS"))
        if not same and verdict == 0:
            verdict = 1

    if as_json:
        print(json.dumps({"site": site, "verdict": verdict, "rows": rows}, ensure_ascii=False))
    # A run that compared nothing is not a pass. Two NOT MEASURED rows and no comparison used to
    # fall through to "PASS: the package carries the bytes ... serves", which is a verdict about a
    # comparison that never happened - and a wrong --site, or a package whose page lives somewhere
    # else, reaches it without any fault being present. The whole point of keeping 0 and 3 apart is
    # that silence is not agreement, so a run with no comparison returns 3 and says so.
    if verdict == 0 and compared == 0:
        verdict = 3
        print("COULD-NOT-RUN: not one path was compared - the package and the deployment had no file in "
              "common, so nothing here says whether they agree. This is not a pass.")
    elif verdict == 0:
        print("PASS: the package carries the bytes %s serves, read from that address (%d path(s) compared)" % (site, compared))
    elif verdict == 1:
        print("FAIL: the package carries bytes %s does not serve - an installed app would show a page the deployment has moved past" % site)
    else:
        print("COULD-NOT-RUN: the comparison could not be made, which is not a pass and not a difference")
    return verdict


def selftest():
    """The cases this file exists for, each one a fault, run without the internet.

    The deployment is a directory served on localhost: a fixture that reaches a real site proves the
    network was up as much as it proves the comparison works. The four answers are exercised by the
    faults that produce them, including the one this file used to get wrong - a run that compared
    nothing, which printed PASS until 2026-12-13.
    """
    import contextlib
    import functools
    import io
    import http.server
    import os
    import tempfile
    import threading

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    def serve(directory):
        handler = functools.partial(Quiet, directory=directory)
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, "http://127.0.0.1:%d" % srv.server_address[1]

    def write(path, data):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data.encode("utf-8") if isinstance(data, str) else data)

    def run(asar_dir, site):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            verdict = compare(asar_dir, site)
        return verdict, buf.getvalue()

    cases = failures = 0

    def case(name, want_verdict, want_text, asar_dir, site):
        nonlocal cases, failures
        cases += 1
        verdict, out = run(asar_dir, site)
        if verdict == want_verdict and want_text in out:
            print("PASS self-test %s" % name)
        else:
            failures += 1
            print("FAIL self-test %s: verdict %d (wanted %d), and %r is not in the output"
                  % (name, verdict, want_verdict, want_text))
            print(out)

    page = '<!doctype html><meta name="build" content="alhayat-web-0.0.1">'
    with tempfile.TemporaryDirectory() as d:
        site_dir = os.path.join(d, "site")
        pkg = os.path.join(d, "pkg", "rb")
        write(os.path.join(site_dir, "index.html"), page)
        write(os.path.join(site_dir, "manifest.webmanifest"), '{"name":"alhayat"}')
        write(os.path.join(pkg, "renderer", "index.html"), page)
        write(os.path.join(pkg, "renderer", "manifest.webmanifest"), '{"name":"alhayat"}')
        srv, base = serve(site_dir)
        try:
            case("a package built from what the site serves agrees with it", 0,
                 "2 path(s) compared", pkg, base)

            write(os.path.join(pkg, "renderer", "index.html"), page + " ")
            case("one changed byte is a difference, not a pass", 1,
                 "an installed app would show a page the deployment has moved past", pkg, base)
            write(os.path.join(pkg, "renderer", "index.html"), page)

            empty = os.path.join(d, "empty")
            os.makedirs(empty, exist_ok=True)
            srv2, base2 = serve(empty)
            try:
                case("a deployment that serves nothing is not a pass", 3,
                     "not one path was compared", pkg, base2)
            finally:
                srv2.shutdown()

            case("a package whose page is somewhere else is not a pass", 3,
                 "not one path was compared", os.path.join(d, "no-such-package"), base)

            os.remove(os.path.join(site_dir, "manifest.webmanifest"))
            case("a path the deployment does not serve is not measured, and the compared path decides", 0,
                 "answers 404, so this path was not compared", pkg, base)
        finally:
            srv.shutdown()

    print("self-test: %d case(s), %d failure(s)" % (cases, failures))
    return 0 if failures == 0 else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--asar-dir", help="directory the asar was extracted into")
    ap.add_argument("--site", help="the address the package says it wraps")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--selftest", action="store_true",
                    help="run the cases in this file against a local deployment and exit")
    a = ap.parse_args(argv)
    if a.selftest:
        return selftest()
    if not a.asar_dir or not a.site:
        ap.error("--asar-dir and --site are both required unless --selftest is given")
    return compare(a.asar_dir, a.site, a.json)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
