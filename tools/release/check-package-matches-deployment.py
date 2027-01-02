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

The package is also read against itself, with no network at all (--self-consistent): the shell stamp the
page inside the package carries must name the version the package says it carries. That is the half that
cannot be fooled by a deployment moving while the check looks, and it is the half that catches a package
built from the wrong tree - a page from an older fetch inside a package published under a newer number.

Which identity is compared is the product's, not this file's: a display-stamp product's page names a
version, a content-addressed one names a 12-hex build id that version.json carries under build. --kind
content-id selects the second, the same rule page-vs-site.py follows, and either way the run prints which
comparison it made. Until 2026-12-26 --self-consistent knew only the first, so it failed ORION 0.6.50's
correct package as "a page from a different tree" (run 51945952042).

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
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import product_identity as identity  # noqa: E402 - one place decides what a product's page is named by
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
STAMP = re.compile(r'<meta\s+name="build"\s+content="([^"]*)"')


def sha(b):
    return hashlib.sha256(b).hexdigest()


def build_stamp(html):
    """The page's own claim about which build it is, or "" when it makes none."""
    if not html:
        return ""
    m = STAMP.search(html.decode("utf-8", "replace"))
    return (m.group(1) if m else "").strip()


def version_of_stamp(stamp):
    """alhayat-web-1.5.246 -> 1.5.246. The trailing number is the version; anything before it is the product."""
    m = re.search(r"(\d+(?:\.\d+)+)\s*$", stamp or "")
    return m.group(1) if m else ""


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
    packed_stamp = ""      # what the page inside the package says it is
    live_stamp = ""        # what the deployment serves now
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
        if path == "index.html":
            packed_stamp, live_stamp = build_stamp(packed), build_stamp(live)
        rows.append({"path": path, "state": "match" if same else "differs", "url": final_url,
                     "package_sha256": sha(packed), "package_bytes": len(packed),
                     "site_sha256": sha(live), "site_bytes": len(live)})
        print("%-22s package %d bytes sha256 %s%s%s | %s %d bytes sha256 %s%s | %s"
              % (path, len(packed), sha(packed_cmp)[:16], " (normalised)" if note else "",
                 (" (build " + build_stamp(packed) + ")") if path == "index.html" and build_stamp(packed) else "",
                 final_url, len(live), sha(live)[:16],
                 (" (build " + build_stamp(live) + ")") if path == "index.html" and build_stamp(live) else "",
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
        # NAME BOTH BUILDS. On 2026-12-26 this check failed a cut whose package was correct: it wrapped
        # alhayat-room-web-1.5.246 and the site had moved to 1.5.247 six minutes after the release went
        # public. The message said "a page the deployment has moved past", which reads as a broken package,
        # so the next person debugs the package. Both numbers turn it into the one instruction it is.
        if packed_stamp and live_stamp and packed_stamp != live_stamp:
            print("FAIL: the package wraps %s and %s now serves %s - the deployment moved after this package "
                  "was cut, so the cut is stale: re-cut it from the current deployment rather than looking "
                  "for a fault in the package" % (packed_stamp, site, live_stamp))
        elif packed_stamp and live_stamp:
            print("FAIL: the package and %s both call themselves %s, and the bytes still differ - the page was "
                  "edited without its build stamp moving, so the stamp is not a version and only the bytes "
                  "settle it" % (site, packed_stamp))
        elif packed_stamp:
            print("FAIL: the package wraps %s and %s serves bytes that differ from it (that page names no build) - "
                  "re-cut the package from the current deployment" % (packed_stamp, site))
        else:
            print("FAIL: the package carries bytes %s does not serve - an installed app would show a page the deployment has moved past" % site)
    else:
        print("COULD-NOT-RUN: the comparison could not be made, which is not a pass and not a difference")
    return verdict


def self_consistent(asar_dir, as_json=False, kind=""):
    """The package against itself: does the page it carries name the identity it publishes under?

    No network, so a deployment moving while this runs cannot change the answer. The two facts come from
    the package: renderer/version.json is written by the assembler and carries the identity the release
    publishes under, and renderer/index.html carries the shell's own <meta name="build">. A package built
    from the wrong tree - an older fetch inside a newer release - has these two disagree, and nothing else
    in this file would notice, because the deployment it is compared against may well be the newer one.

    WHICH IDENTITY IS COMPARED IS THE PRODUCT'S, NOT THIS FILE'S. A display-stamp product's page names a
    version and version.json carries that version. A content-addressed product's page names the 12-hex
    build id and version.json carries it under build/buildDigest - the same rule page-vs-site.py follows
    with --kind content-id. Judging the second as if it were the first is what failed ORION 0.6.50 on run
    51945952042: the page carried 872a4d816a27, version.json said 0.6.50, and this check called a correct
    package "a page from a different tree". --kind content-id compares like with like and prints which
    comparison it made; anything else keeps the display-stamp rule this file has always had.

      0  the page names the identity the package carries
      1  it names a different one
      3  the package does not say enough to tell (no version.json, no build stamp, or no identity of the
         kind the caller asked for)
    """
    vj = os.path.join(asar_dir.rstrip("/"), "renderer", "version.json")
    page = os.path.join(asar_dir.rstrip("/"), "renderer", "index.html")
    try:
        with open(vj, "r", encoding="utf-8") as f:
            record = json.load(f)
    except (OSError, ValueError):
        print("COULD-NOT-RUN: the package carries no readable renderer/version.json, so it does not say which identity it publishes under")
        return 3
    try:
        with open(page, "rb") as f:
            html = f.read()
    except OSError:
        print("COULD-NOT-RUN: the package carries no renderer/index.html, so there is no page to read")
        return 3
    stamp = build_stamp(html)
    if not stamp:
        print("COULD-NOT-RUN: the packaged page carries no <meta name=\"build\">, so it makes no claim to compare")
        return 3

    kind = (kind or "").strip()
    if kind == "content-id":
        label_id, named = identity.content_id(record)
        if not named:
            print("COULD-NOT-RUN: this product's shell identity is a content id and the package's "
                  "renderer/version.json names no build and no buildDigest, so the page it carries cannot be "
                  "compared with it")
            return 3
        got = stamp
        same = got == named or got == str(record.get("buildDigest") or "").strip()
        label = "content id"
        print("compared as content id: the page's <meta name=\"build\"> %s against version.json's build %s" % (got, named))
    else:
        # THE DOCUMENT'S OWN NAME FOR THE PAGE, WHICHEVER FIELD IT USES, comes before any rule about what a
        # display product is supposed to carry: assemble.mjs writes the page's stamp under `build`.
        named_field, names_it = identity.names_page(record, stamp)
        if names_it:
            print("compared as the page's own name: the page's <meta name=\"build\"> %s is what renderer/version.json"
                  " carries under %s" % (stamp, named_field))
            if as_json:
                print(json.dumps({"kind": "named", "named": stamp, "page_build": stamp, "page_identity": stamp,
                                  "field": named_field, "verdict": 0}, ensure_ascii=False))
            print("PASS: the packaged page is %s, which is the page this package's version.json names" % stamp)
            return 0
        # THE PACKAGE'S OWN NAME FOR ITS PAGE COMES FIRST. A display-stamp product's renderer/version.json carries
        # `stamp` (nur-web-v324) beside the app's version (1.0.24), and the page's <meta name="build"> carries the
        # same stamp. Comparing the page stamp with the app's version can never pass for such a product: measured
        # 2027-01-02, nur-desktop finalize exited 3 on a correct package - "the packaged page's build stamp
        # nur-web-v324 carries no version, so it cannot be compared with 1.0.24 as a version". The page's name is
        # the stamp, so compare stamp with stamp when the record declares one, and only then fall back to the
        # version rule for a product whose page build really does carry its version.
        name_field, page_name = identity.page_name(record)
        if name_field == "version":
            page_name = ""   # the app's number is not the page's name; the version rule below handles it
        if page_name:
            named, got, label = page_name, stamp, "page stamp"
            same = got == named
            print("compared as a page stamp: the page's <meta name=\"build\"> %s against version.json's stamp %s"
                  % (got, named))
        else:
            named = str(record.get("version") or "").strip()
            if not named:
                print("COULD-NOT-RUN: renderer/version.json names no version, so nothing says which version this package publishes under")
                return 3
            got = version_of_stamp(stamp)
            if not got:
                # A CONTENT-ADDRESSED PAGE READ AS A VERSION IS A DIFFERENT MISTAKE from a display-stamp product
                # that declares no stamp, and the sentence says which one this is: the first is fixed by passing
                # --kind content-id, the second only by the document naming its page.
                hint = (' - a product whose page names a content id passes --kind content-id'
                        if re.fullmatch(r"v?[0-9a-f]{8,}", stamp or "") else
                        ". The document must name its page")
                print("COULD-NOT-RUN: the packaged page's build stamp %s carries no version, so it cannot be compared "
                      "with %s as a version%s" % (stamp, named, hint))
                return 3
            label = "version"
            same = got == named
            print("compared as a version: the page's build stamp %s (version %s) against version.json's version %s" % (stamp, got, named))

    if as_json:
        print(json.dumps({"kind": kind or "version", "named": named, "page_build": stamp, "page_identity": got,
                          "verdict": 0 if same else 1}, ensure_ascii=False))
    if same:
        print("PASS: the packaged page is %s, which is the %s this package carries (%s)" % (stamp, label, named))
        return 0
    print("FAIL: the package carries %s but publishes under %s - the page inside it came from a different "
          "tree than the package it was put in: rebuild the package from the deployment that serves %s"
          % (stamp, named, named))
    return 1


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
                 "the page was edited without its build stamp moving", pkg, base)
            write(os.path.join(pkg, "renderer", "index.html"), page)

            # 2026-12-26: the site moved after the package was cut, and the message read as a broken package.
            # Both numbers in it, so the next person re-cuts instead of debugging a package that is correct.
            write(os.path.join(site_dir, "index.html"), '<!doctype html><meta name="build" content="alhayat-web-0.0.2">')
            case("a deployment that moved after the cut names both builds and says re-cut", 1,
                 "the deployment moved after this package was cut", pkg, base)
            write(os.path.join(site_dir, "index.html"), page)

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

    # the package against itself: no server, no network, and the two facts both live in the package
    with tempfile.TemporaryDirectory() as d:
        pkg = os.path.join(d, "pkg", "rb")
        write(os.path.join(pkg, "renderer", "version.json"), json.dumps({"product": "Al-Hayat Room", "version": "1.5.246"}))
        write(os.path.join(pkg, "renderer", "index.html"), '<!doctype html><meta name="build" content="alhayat-web-1.5.246">')
        cases += 1
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            v = self_consistent(pkg)
        if v == 0 and "which is the version this package carries" in buf.getvalue():
            print("PASS self-test a package whose page names the version it carries")
        else:
            failures += 1
            print("FAIL self-test a package whose page names the version it carries: verdict %d" % v)
            print(buf.getvalue())

        # the defect this half exists for: an older page inside a newer package
        write(os.path.join(pkg, "renderer", "index.html"), '<!doctype html><meta name="build" content="alhayat-web-1.5.245">')
        cases += 1
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            v = self_consistent(pkg)
        if v == 1 and "came from a different tree" in buf.getvalue():
            print("PASS self-test an older page inside a newer package")
        else:
            failures += 1
            print("FAIL self-test an older page inside a newer package: verdict %d" % v)
            print(buf.getvalue())

        # a page that makes no claim is not a pass
        write(os.path.join(pkg, "renderer", "index.html"), '<!doctype html><p>no stamp</p>')
        cases += 1
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            v = self_consistent(pkg)
        if v == 3 and "makes no claim" in buf.getvalue():
            print("PASS self-test a page with no build stamp is not a pass")
        else:
            failures += 1
            print("FAIL self-test a page with no build stamp is not a pass: verdict %d" % v)
            print(buf.getvalue())

        # WHICH IDENTITY IS COMPARED. These four are the ORION 0.6.50 shape (run 51945952042): a page that
        # names a content id, a version.json that carries the same id under build, and a check that read the
        # page as if it were a display stamp and failed a correct package.
        def one(name, want_verdict, want_text, record, page_html, kind=""):
            nonlocal cases, failures
            cases += 1
            write(os.path.join(pkg, "renderer", "version.json"), json.dumps(record))
            write(os.path.join(pkg, "renderer", "index.html"), page_html)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                v = self_consistent(pkg, False, kind)
            if v == want_verdict and want_text in buf.getvalue():
                print("PASS self-test %s" % name)
            else:
                failures += 1
                print("FAIL self-test %s: verdict %d (wanted %d), and %r is not in the output"
                      % (name, v, want_verdict, want_text))
                print(buf.getvalue())

        # THE NUR SHAPE (nur-desktop finalize, 2027-01-02): a display-stamp page, a record that carries the page's
        # name in `stamp` beside the app's version, and a check that compared the page stamp with the app version
        # and called a correct package unmeasurable. The pair below must pass, and the same page against a record
        # whose stamp names a different page must fail - otherwise the branch would be a way to pass by declaring
        # any stamp at all.
        one("a package whose page carries the stamp its record declares", 0, "compared as the page's own name",
            {"product": "NUR", "version": "1.0.24", "stamp": "nur-web-v324"},
            '<!doctype html><meta name="build" content="nur-web-v324"><p>x</p>')
        one("a package whose page carries a different stamp than its record declares", 1, "different tree",
            {"product": "NUR", "version": "1.0.24", "stamp": "nur-web-v323"},
            '<!doctype html><meta name="build" content="nur-web-v324"><p>x</p>')
        one("a display-stamp product whose record declares no page name is unmeasurable, and says so", 3,
            "must name its page",
            {"product": "NUR", "version": "1.0.24"},
            '<!doctype html><meta name="build" content="nur-web-v324"><p>x</p>')

        orbit_record = {"product": "ORBIT", "version": "0.6.50", "build": "872a4d816a27", "buildDigest": "872a4d816a27"}
        orbit_page = '<!doctype html><meta name="build" content="872a4d816a27">'
        one("a content-id page that names the id its package carries", 0,
            "which is the content id this package carries (872a4d816a27)",
            orbit_record, orbit_page, "content-id")
        one("a content-id page from a different tree is a failure", 1,
            "came from a different tree",
            orbit_record, '<!doctype html><meta name="build" content="335bcd014cc1">', "content-id")
        one("a content-id product whose package names no id is not a pass", 3,
            "names no build and no buildDigest",
            {"product": "ORBIT", "version": "0.6.50"}, orbit_page, "content-id")
        # AND THE ORION 0.6.50 SHAPE IS NOW A PASS RATHER THAN A COULD-NOT-RUN. The record carries the page's own
        # id under build, so a caller that did not pass --kind content-id still compares like with like. The old
        # ending named the flag to pass; true, but it made a correct package unmeasurable until somebody changed
        # the caller, which is the shape this file keeps being fixed for.
        one("a content-id page is named by the record's build even without --kind content-id", 0,
            "compared as the page's own name",
            orbit_record, orbit_page, "")

    print("self-test: %d case(s), %d failure(s)" % (cases, failures))
    return 0 if failures == 0 else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--asar-dir", help="directory the asar was extracted into")
    ap.add_argument("--site", help="the address the package says it wraps")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--self-consistent", action="store_true",
                    help="read the package against itself, with no network: the page's build stamp against the identity it carries")
    ap.add_argument("--kind", default="",
                    help="which identity --self-consistent compares: empty keeps the display-stamp rule (a version read "
                         "out of the page's build stamp); content-id compares the page's <meta name=\"build\"> with "
                         "version.json's build or buildDigest, the rule page-vs-site.py follows")
    ap.add_argument("--selftest", action="store_true",
                    help="run the cases in this file against a local deployment and exit")
    a = ap.parse_args(argv)
    if a.selftest:
        return selftest()
    if a.self_consistent:
        if not a.asar_dir:
            ap.error("--self-consistent needs --asar-dir")
        return self_consistent(a.asar_dir, a.json, a.kind)
    if not a.asar_dir or not a.site:
        ap.error("--asar-dir and --site are both required unless --selftest is given")
    return compare(a.asar_dir, a.site, a.json)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
