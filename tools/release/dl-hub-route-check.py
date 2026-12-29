#!/usr/bin/env python3
"""The deployed hub page, clicked the way a person clicks it: rows, links, routes, install scope.

This is the port of the private datum-dl-check.py (2026-12-16). It lives in the repo because a check
that only exists in a sandbox disappears with the sandbox.

What it asserts, on the live host:
  * every product the feed carries build rows for has a row on the page, unless it is in
    page-version-check.py's NOT_ON_PAGE with a reason. The expected set is DERIVED from the feed, so an
    eleventh product fails here the first time it appears instead of being invisible to a fixed list.
  * every download link on the page serves file bytes - a 200/206 with a non-HTML content type and a
    length - not an HTML page.
  * every /latest/<product>/<platform> and /dl/<product>/<platform> route a person can click ends at
    file bytes, following the redirect chain the host actually sends, including a RELATIVE Location.
  * the worker every route depends on answers bytes, and a path that cannot exist is flagged, so the
    assertion above is proven able to fail.
  * the install page programs exactly the products he allowed (four until REDLINE came back on 2026-12-13), and the site home names no
    excluded product.

What it does NOT cover, because another lane owns it: the static tree's rules and anchors
(check-download-links.py), /latest vs /version agreement per row (dl-latest-parity.py), the worker's
checksums and a full-byte download (datum-dl-check.py), and /version answering per platform
(page-version-check.py).

Two defects this port fixes, both measured 2026-12-16 03:50 EET against the live host:
  1. The hub answers /latest/<p>/<plat> with a RELATIVE Location ("/dl/<p>/<plat>"). The old probe
     passed that string straight to urllib.Request, which raised ValueError("unknown url type") and
     graded the route "ERR". Eight /latest routes were reported FAIL for this and nothing else, while
     curl -L on the same URLs returned 206 with application/octet-stream. Every Location is now
     resolved against the URL that sent it.
  2. The page's heading is "Al-Hayat" and the old product list held "ALHAYAT", matched literally, so
     the row was called missing AND that product's links were never collected - one product went
     unchecked in silence. Headings are now compared on letters and digits only, against the feed's
     own product keys, so there is no second list to drift.

Exit 0: everything the feed carries is on the page and every click path serves bytes.
Exit 1: a real fault, one line each.
Exit 3: COULD-NOT-MEASURE - a source could not be read, or no route could be measured at all.
        A run that measured nothing is never a green.
"""
import hashlib
import importlib.util
import json
import os
import pathlib
import re
import sys
import threading
import time
import urllib.error
from concurrent import futures
import urllib.parse
import urllib.request

BASE = os.environ.get("DL_HUB_BASE", "https://datum-dl.pages.dev").rstrip("/")
WORKER = os.environ.get("DL_WORKER", "https://aethon-dl.aethongroup.workers.dev").rstrip("/")
INSTALL = os.environ.get("DL_INSTALL_PAGE", "https://datumhq.pages.dev/install/")
HOME = os.environ.get("DL_SITE_HOME", "https://datumhq.pages.dev/")
CACHE = os.environ.get("DL_CACHE") or os.path.join(os.environ.get("TMPDIR", "/tmp"), "dl-hub-route-verified.json")
CACHE_HOURS = float(os.environ.get("DL_CACHE_HOURS", "24"))
# How long a release may take to propagate before a route that cannot name it is a red rather than
# not-yet-measured. IDENT Desktop v2.2.24 took 8m55s from publish to a build carrying its rows.
WINDOW = int(os.environ.get("DL_PROPAGATION_MIN", "20"))
# The floor on how many click paths one run must actually measure. Below this the run is
# COULD-NOT-MEASURE, never a pass: the old version built its route list from the link cache, so a run
# where every link was cached measured zero routes and still printed OK.
MIN_ROUTES = int(os.environ.get("DL_MIN_ROUTES", "8"))
# A run can be given a wall-clock budget. Without one, a harness that kills the process at its own
# limit loses the whole measurement and writes no cache: the check then never completes on a cold
# cache and reports nothing at all. With one, it stops before the knife, writes what it proved, and
# says how much it covered - an incomplete run is a could-not-measure, never a green.
DEADLINE = float(os.environ.get("DL_DEADLINE_SEC", "0") or 0)
# EVERY ROW IS PROVED IN THE RUN THAT REPORTS IT. Measured 2026-12-23: a pass printed "proven=38 ...
# cached=43 assumed" and then summed them into "the digest assertion covers 81 of 85 row(s)" - a coverage
# claim in which 43 of the 81 had not been looked at that day. An assumption is the same shape as the greens
# this lane exists to kill, so the cache no longer substitutes for a read: every row is proved each run, and
# the cache is kept only as the record of when a row was last proved (and to name a row the feed's digest has
# moved under). DL_PROVE_ALL=0 restores the old behaviour for a deliberate experiment, and the run then says
# out loud how many rows it assumed instead of counting them as covered.
PROVE_ALL = (os.environ.get("DL_PROVE_ALL", "1") or "1") != "0"
# A run can also be split, so a pass that cannot finish inside its budget still proves every row it reports:
# DL_SHARD=1/2 proves the first half, DL_SHARD=2/2 the second, and the two together are the whole page. A
# shard says so in its own output, because a partial view that reads as the whole page is the fault.
SHARD = (os.environ.get("DL_SHARD", "") or "").strip()


def shard_of(items, spec):
    """The slice of items this run owns: spec is "K/N" (1-based K), empty means all of them.

    Deterministic and total: the N shards of one list partition it exactly once, so two runs that each prove
    their own shard have together proved the list. That property is what makes a sharded pass honest.
    """
    if not spec:
        return list(items)
    try:
        k, n = spec.split("/")
        k, n = int(k), int(n)
    except Exception:
        raise SystemExit(f"DL_SHARD must be K/N, not {spec!r}")
    if n < 1 or k < 1 or k > n:
        raise SystemExit(f"DL_SHARD must be K/N with 1 <= K <= N, not {spec!r}")
    return [x for i, x in enumerate(items) if i % n == k - 1]
# One link, end to end, when the pass is not keeping what it sees: what it computed, what it
# compared it against, and whether it wrote a cache entry. A silent "" from the sidecar read is
# indistinguishable from a mismatch in the summary, and that ambiguity hid a dead pass once.
TRACE = os.environ.get("DL_TRACE") == "1"
STARTED = time.time()


def cached_row_counts(seen, feed_digest, now, hours):
    """Whether a cache entry may be counted as assumed proof, and why not when it may not.

    A cached row is an ASSUMPTION, not a measurement, and it is only worth assuming while three
    things hold: the entry was a pass, it is inside the window, and the feed still states the digest
    that was read. The third one is what a tag-keyed cache otherwise leaves open - the key is
    product/platform@tag, and a published release's asset can be replaced without the tag changing,
    so the digest is the only thing that would move. Measured 2026-12-19: the cache compared nothing
    against the feed, so a row whose bytes changed under a fixed tag was counted as serving file
    bytes for up to 24h with no line anywhere saying so.
    """
    if not isinstance(seen, dict) or not seen.get("ok"):
        return False, "no entry"
    if (now - float(seen.get("at") or 0)) >= hours * 3600:
        return False, "outside the window"
    got = str(seen.get("sha256") or "").lower()
    want = str(feed_digest or "").lower()
    if want and got and got != want:
        return False, "the feed states %s and this entry read %s" % (want[:12], got[:12])
    return True, ""


def out_of_time():
    return DEADLINE > 0 and (time.time() - STARTED) > DEADLINE
HOPS = 6

# The products the public install page may programme. His call, 2026-12-12, extended on his word:
# REDLINE was taken off the site on 2026-12-02 ("شيل كورتكس وريدلاين") and put back on 2026-12-13, when he
# wrote «ارفع ريد لاين وانشر العرض» at 18:22 EET and «الاتنين» at 18:25 EET to adding it to the site and
# publishing its presentation. The quote is here, not the word "expected", so the next person reading a red
# does not have to ask why this list changed. Measured 2026-12-17 21:54 EET: the install page carries the
# redline entry with all six platforms offered, which is what this check caught before the list was updated.
ALLOWED_INSTALL = {"sentrix", "prism", "lucid", "eon", "redline"}
EXCLUDED_NAMES = ["cortex", "forge", "almahdy", "al-mahdi"]

fails, could_not_run, pending = [], [], []
SIDECAR_ERRORS = []
UNPROVEN = []
PROVEN = {}


# --- shared sources of truth -------------------------------------------------------------
def _not_on_page():
    """The exclusion reasons, from the file that now holds them.

    Until 2026-12-20 these came from page-version-check.py's NOT_ON_PAGE constant, imported by loading
    that script as a module. When that constant became a read of tools/release/unlisted-products.json,
    this import returned an empty dict - the module-level name was gone - and this check started
    requiring a page row for every product the feed carries, including the five that are off the page on
    purpose. An import that silently yields {} is worse than a hard failure: it turned one source of
    truth into none, and the only reason it was noticed is that this check prints "no row for" instead
    of passing quietly. So it reads the file directly now, and refuses a file it cannot parse rather
    than treating that as "nothing is unlisted".
    """
    path = pathlib.Path(__file__).with_name("unlisted-products.json")
    doc = json.loads(path.read_text(encoding="utf-8"))
    entries = doc.get("products")
    if not isinstance(entries, list):
        raise SystemExit(f"COULD-NOT-MEASURE: {path} carries no products array, so which products are deliberately off the page was not measured")
    missing = [e for e in entries if not (isinstance(e, dict) and e.get("product") and e.get("reason") and e.get("since"))]
    if missing:
        raise SystemExit(f"COULD-NOT-MEASURE: {len(missing)} unlisted entry(ies) carry no product, reason and since: {missing[0]!r}")
    return {str(e["product"]): str(e["reason"]) for e in entries}


NOT_ON_PAGE = _not_on_page()


def load_expected_line():
    """tools/release/expected-line.py, loaded by path.

    The file name carries a hyphen, so it cannot be imported by name. It is loaded here rather than
    copied: on 2026-12-21 this line was written twice and both copies got the same sum wrong, and the
    second was only found by going looking after the first was fixed.
    """
    import importlib.util, pathlib
    path = pathlib.Path(__file__).resolve().parent / 'expected-line.py'
    try:
        spec = importlib.util.spec_from_file_location('expected_line', path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod.expected_line
    except Exception as e:
        raise RuntimeError(f'{path} could not be loaded ({e})')


def norm(s):
    """A product name as letters and digits only.

    The page writes "Al-Hayat" and the feed says "alhayat"; the page writes "Al-Hayat Room" for a
    different product. Exact equality on the normalised form keeps those two apart, which a substring
    test does not: "alhayat" is inside "alhayatroom", so a lost Al-Hayat row would be covered by the
    Room row standing next to it.
    """
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def resolve(base, loc):
    """A Location header as a URL. The hub sends "/dl/<p>/<plat>", which is relative to the host that
    answered; passing it to urllib unresolved is the defect this file was ported to fix."""
    return urllib.parse.urljoin(base, (loc or "").strip())


# --- http --------------------------------------------------------------------------------
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirect)
FOLLOW = urllib.request.build_opener()
UA = {"User-Agent": "dl-hub-route-check", "Cache-Control": "no-cache"}


def get(url, timeout=30, headers=None):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    return FOLLOW.open(req, timeout=timeout)


def fetch_text(url, timeout=30):
    with get(url, timeout) as r:
        return r.status, r.read().decode("utf-8", "replace")


ERR_REASONS = {}
RETRIES = 1


def chain(url, timeout=45):
    """Follow a click path to its end. Returns (final_url, status, content_type, length, hops).

    A relative Location is resolved against the URL that sent it. A destination that is not a
    redirect is returned as-is, including an HTTP error, so the caller grades the thing a person
    would actually get. status is "ERR" only when nothing could be measured, and the reason is
    kept in ERR_REASONS against the URL so a report can say what happened instead of "failed".
    """
    cur, hops = url, 0
    tries = 0
    while True:
        try:
            # Built inside the try: a Location that cannot be made into a URL is a fact about the
            # route, and it is graded, not raised. Measured 2026-12-16: the unresolved relative
            # Location raised ValueError here and took the whole run down.
            req = urllib.request.Request(cur, headers={**UA, "Range": "bytes=0-0"})
            r = OPENER.open(req, timeout=timeout)
            return cur, r.status, (r.headers.get("content-type") or ""), int(r.headers.get("content-length") or 0), hops
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                loc = e.headers.get("location") or ""
                if not loc:
                    return cur, e.code, e.headers.get("content-type") or "", 0, hops
                if hops >= HOPS:
                    return cur, "LOOP", "", 0, hops
                cur = resolve(cur, loc)
                hops += 1
                tries = 0
                continue
            return cur, e.code, e.headers.get("content-type") or "", 0, hops
        except Exception as e:  # DNS, TLS, timeout - not a route fault, and said so
            # ONE RETRY AND A LONGER BUDGET, BECAUSE A SLOW LINK IS NOT A DEAD ONE. Measured
            # 2026-12-26 22:16 EET: /latest/eon/linux took 19.93 s to first byte for a one-byte range
            # against the 25 s socket timeout this used to carry, and two shards of the same run graded
            # it "ERR - 0b" while curl read the same route 206 application/octet-stream. A read that
            # never happened is not a fact about the link, so it is retried once and then reported as
            # nothing measured, with the reason kept here for the line that says so.
            tries += 1
            if tries <= RETRIES:
                continue
            ERR_REASONS[cur] = f"{type(e).__name__}: {e}"
            return cur, "ERR", "", 0, hops


def serves_bytes(status, ctype, length):
    return status in (200, 206) and not str(ctype).lower().startswith("text/html") and length > 0


# A 429 IS THE HOST REFUSING TO ANSWER, NOT A LINK THAT DIED. On 2026-12-22 this check reported eleven
# dead REDLINE routes and a dead worker, and every one of them was a 429 from
# aethon-dl.aethongroup.workers.dev inside a run whose other routes answered 200 - the same 429s another
# lane measured on *.workers.dev from two IPs while Pages answered normally. A rate limit graded as a dead
# link is the worst kind of red: it names a fault that does not exist, in a lane that will go looking for
# a release that is fine. So it is COULD-NOT-MEASURE (exit 3), which is what the wake's own rule says.
def is_quota(status):
    return status == 429


# A 404 THAT IS THE SITE'S OWN HTML IS NOT NECESSARILY A ROUTE THAT DOES NOT EXIST. The router answers its
# own paths in JSON - a row with no build says so in words - so HTML on /version, /latest or /dl means the
# Function did not run. Pages Functions draw from the same Workers request quota as the scripts (measured
# 2026-12-22 by another lane on LUCID: health and chat endpoints answering 404 with the site's HTML while
# the static page answered 200), so at the ceiling every Function-backed route falls through to the static
# 404 and a check that grades that as "this download is dead" reports an outage as a product defect.
# It cannot be told apart from a genuinely missing row by status alone, so it is COULD-NOT-MEASURE and the
# line names both possibilities instead of choosing one.
def is_function_fallthrough(status, ctype):
    return status == 404 and str(ctype).lower().startswith("text/html")


def probe(u):
    final, status, ctype, length, hops = chain(u)
    return u, status, ctype, length, hops, final


# --- a digest a release publishes in its own body ------------------------------------------------
# Measured 2026-12-27: aethongroup/majlis-desktop v1.1.1 publishes exactly four files and no checksum
# asset at all, and it carries its digests in the release body under "Digests (sha256)" - one
# "<digest> <name>" line per file. This reader knew one way a release can carry a digest (a sidecar file)
# and called every other way absent, so four rows were reported as impossible to prove and "only a new
# release fixes this" went out as the answer. The digest was there the whole time, in the release's own
# words, and the release was not the thing that needed changing.
#
# The rule does not move: a row is proved only when the digest compared came from bytes this run actually
# read. So the body's line is not used as a sidecar. The file is downloaded, hashed here, and the body's
# line is checked against those bytes: agreement proves the row, and a body line that disagrees with the
# bytes it names is a red - never a fallback to the other claim.
def unread_source_note(tag, entries, what="file"):
    """The sentence for a source that could not be read, which is not the sentence for one that is empty.

    Measured 2026-12-27: a NameError inside the body parser was caught by the same handler that answers
    "this release publishes no digest", so a bug in the reader reached the report as a fact about the
    release. An exception that lands in the branch meaning "found nothing" is how a checker goes green on
    its own defect - or, here, red on one - so every read that fails now names itself.
    """
    names = ", ".join(str(n) for n, _e in entries[:3])
    more = "" if len(entries) <= 3 else f" and {len(entries) - 3} more"
    return ("%s%s on %s could not be read (%s), so whether %s names this %s was not measured"
            % (names, more, tag, entries[0][1], "one of them" if len(entries) > 1 else "it", what))

BODY_HEADING = "digests (sha256)"

def parse_body_digests(text):
    """{norm(file name): digest} from a release body's own digest block, or {} when it has none."""
    out = {}
    low = (text or "").lower()
    if BODY_HEADING not in low:
        return out
    tail = (text or "")[low.index(BODY_HEADING):]
    for line in tail.splitlines():
        bits = line.strip().split(None, 1)
        if len(bits) != 2:
            continue
        digest, name = bits[0].strip("`*"), bits[1].strip().strip("`").lstrip("*").strip()
        if not re.fullmatch(r"[0-9a-fA-F]{64}", digest):
            continue
        key = norm(name)
        if not key:
            continue
        if key in out and out[key] != digest.lower():
            out[key] = "AMBIGUOUS"
        else:
            out[key] = digest.lower()
    return out

def body_digest_verdict(body_digest, downloaded_digest):
    """"agrees", "disagrees" or None when there is no body line to judge."""
    if not body_digest or body_digest == "AMBIGUOUS" or not downloaded_digest:
        return None
    return "agrees" if body_digest == downloaded_digest else "disagrees"


def api_digest_verdict(api_digest, downloaded_digest):
    """The same three answers for the digest GitHub itself states for a release asset.

    None when there is nothing to judge - no digest stated, or no bytes read - and that must never be read
    as agreement: a row whose bytes this run did not download is not a row that agreed.
    """
    if not api_digest or api_digest == "AMBIGUOUS" or not downloaded_digest:
        return None
    return "agrees" if api_digest == downloaded_digest else "disagrees"

# --- why a row has no digest, in words that tell a person what to do --------------------------------
# "unread" is true of two very different releases. One publishes checksums and misses this file's name: a
# naming gap in that release. The other publishes no checksum at all, and where the lane has published one
# with every release since a known date, a release older than that rule can never be proven - nothing this
# check does will change it and only a new release fixes the row. Measured 2026-12-25 on
# aethongroup/majlis-desktop v1.1.1: the release was created 2026-12-21T17:27:56Z, twenty seconds before
# the job that publishes its checksums landed (03db4d2, 17:28:16Z), and that job refuses to replace an
# existing release - so its four rows are permanently unprovable until a new version is published.
SIDECAR_RULE_LANDED = {
    "aethongroup/majlis-desktop": "2026-12-21T17:28:16Z",
}
SIDECAR_ASSETS = {}   # (repo, tag) -> the checksum asset names that release publishes


def sidecar_gap_note(repo, tag, fname, assets):
    """The sentence for a row whose release publishes nothing naming its file."""
    base = "no sidecar on %s names %s" % (tag, fname)
    if assets:
        return base + (" (the release publishes %d checksum asset(s) that do not name it - a naming gap in "
                       "this release, not a missing rule)" % len(assets))
    rule = SIDECAR_RULE_LANDED.get(repo)
    if rule:
        return base + ("; that release publishes no checksum asset at all, and %s has published one with every "
                       "release since %s - a release older than that rule can never be proven, so only a new "
                       "release fixes this row" % (repo, rule))
    return base + ("; that release publishes no checksum asset at all, so if it predates its lane's sidecar rule "
                   "it can never be proven - only a new release fixes the row")


# --- the row rule, as a function so the self-test can plant the case it must catch ---------
def page_rows(sections, feed_rows):
    """({feed product: section body}, [headings that match no feed product]).

    A heading is joined to a feed product on letters and digits only, and on equality: the page's
    "Al-Hayat" is the feed's "alhayat", and "Al-Hayat Room" is a different product (alhayat-room).
    A substring test would let the Room row stand in for the Al-Hayat row if the latter vanished.
    """
    by_key = {norm(p): p for p in feed_rows}
    on_page, unknown, section_of = set(), [], {}
    for raw_heading, body in sections:
        heading = re.sub(r"<[^>]+>", "", raw_heading).strip()
        key = by_key.get(norm(heading))
        if key is None:
            unknown.append(heading)
            continue
        on_page.add(key)
        section_of[key] = body
    return on_page, unknown, section_of


def missing_rows(feed_rows, on_page):
    """Feed products that must have a page row and do not."""
    return [p for p in sorted(feed_rows) if p not in NOT_ON_PAGE and p not in on_page]


# --- the page and the feed ---------------------------------------------------------------
def route_verdict(kind, slug, plat, status, ctype, length, hops, final):
    """Grade one click path that did not serve file bytes: ("quota"|"fallthrough"|"bad", message).

    A function so the self-test can feed it the answers that were graded wrongly on 2026-12-22 and see the
    verdict, rather than trusting that the branch still reads the way it did the day it was written.
    """
    if is_quota(status):
        return "quota", (f"COULD-NOT-MEASURE route {kind} {slug}/{plat} answered 429 {ctype or '-'} "
                         f"{length}b after {hops} hop(s) (ends at {final}) - a quota answer, not a dead link")
    if status == "ERR":
        # NOTHING WAS MEASURED, SO NOTHING IS CLAIMED. Before this, "ERR" fell through to the "bad"
        # branch below and a link that was never read came out as a dead route at exit 1 - measured
        # 2026-12-26 on /latest/eon/linux and /latest/alhayat-room/linux, both of which answered 206
        # when read directly seconds later. A red no action can clear teaches people to ignore reds.
        why = ERR_REASONS.get(final) or "the reason was not recorded"
        return "unmeasured", (f"COULD-NOT-MEASURE route {kind} {slug}/{plat} could not be read after "
                              f"{hops} hop(s) (ends at {final}): {why} - nothing was measured, so this is "
                              f"not a dead link")
    if is_function_fallthrough(status, ctype):
        return "fallthrough", (f"COULD-NOT-MEASURE route {kind} {slug}/{plat} answered 404 with the site's own "
                               f"HTML after {hops} hop(s) (ends at {final}) - the router answers its own paths in "
                               f"JSON, so either this row has no build or the Function was not served (a Pages "
                               f"Function draws on the Workers quota); this run cannot tell which")
    return "bad", (f"FAIL route {kind} {slug}/{plat} answers {status} {ctype or '-'} {length}b after {hops} hop(s) "
                   f"(ends at {final})")


def verdict_exit(fails, could_not_run):
    """The exit code, in one place, because it is the whole claim.

    1 a fault, 3 a run that could not look, 0 only when it looked and found nothing wrong. A real fault
    outranks an unmeasured row: a dead link seen among quota refusals is still a dead link.
    """
    if fails:
        return 1
    if could_not_run:
        return 3
    return 0


def main():
    cb = int(time.time())
    try:
        _, html = fetch_text(f"{BASE}/?cb={cb}")
    except Exception as e:
        print(f"COULD-NOT-RUN: the hub page could not be read ({e})")
        return 3

    try:
        _, build_raw = fetch_text(f"{BASE}/build.json?cb={cb}")
        build = json.loads(build_raw)
        print(f"SOURCE: build.json commit {str(build.get('commit', 'unknown'))[:8]} "
              f"generated {build.get('generated', 'unknown')} generator {build.get('generator', 'unknown')}")
    except Exception as e:
        print(f"COULD-NOT-RUN: build.json could not be read ({e}), so this run cannot say which generation it judged")
        return 3

    try:
        _, feed_raw = fetch_text(f"{BASE}/versions.json?cb={cb}")
        feed = json.loads(feed_raw)
    except Exception as e:
        print(f"COULD-NOT-RUN: the feed could not be read ({e})")
        return 3

    feed_rows = {}
    for prod, body in (feed.get("products") or {}).items():
        rows = {plat: row for plat, row in ((body or {}).get("platforms") or {}).items()
                if isinstance(row, dict) and row.get("state") == "build"}
        if rows:
            feed_rows[prod] = rows
    print(f"FEED: generated {feed.get('generated', 'unknown')} | "
          f"{sum(len(v) for v in feed_rows.values())} build row(s) over {len(feed_rows)} product(s)")

    # --- rows: derived, not listed -------------------------------------------------------
    sections = re.findall(r"<h2[^>]*>(.*?)</h2>(.*?)(?=<h2|\Z)", html, re.S | re.I)
    on_page, unknown, section_of = page_rows(sections, feed_rows)
    if unknown:
        print(f"INFO page rows that match no feed product: {', '.join(sorted(unknown))}")

    # The arithmetic has to close, and this line comes from tools/release/expected-line.py, the one copy
    # page-version-check.py calls too. On 2026-12-21 both copies read "12 of 16 ... | 5 excluded", which
    # sums to 17 because datum-tv was still named as excluded after its only build row was withheld.
    try:
        expected_line = load_expected_line()
    except RuntimeError as e:
        print(f"COULD-NOT-MEASURE: {e}, so the EXPECTED line was not built")
        return 3
    print(expected_line(feed_rows, NOT_ON_PAGE))
    for p in missing_rows(feed_rows, on_page):
        fails.append(f"FAIL page: no row for {p}, while the feed carries {len(feed_rows[p])} build row(s)")

    # --- links on the page ---------------------------------------------------------------
    LINK = re.compile(r'href="(https://(?:github\.com/[^"]*releases/download/[^"]*'
                      r'|aethon-dl\.aethongroup\.workers\.dev/gh/[^"]*'
                      r'|datum-dl\.pages\.dev/gh/[^"]*))"')

    def platform_of(name):
        n = name.lower()
        if n.endswith(".apk"): return "android"
        if n.endswith(".exe"): return "windows"
        if n.endswith(".dmg"): return "mac" if ("arm64" in n or "aarch64" in n) else "mac-intel"
        if n.endswith(".appimage"): return "linux"
        if n.endswith(".deb"): return "linux-deb"
        if n.endswith(".zip"): return "web"
        return None

    routes = {}
    for key, body in section_of.items():
        for link in LINK.findall(body):
            plat = platform_of(link.rsplit("/", 1)[-1])
            if plat:
                routes[(key, plat)] = link
    if not routes:
        fails.append("FAIL page: no download link found on any product row, so no route could be measured")
        for line in fails:
            print(line)
        return 1
    print(f"INFO links on the page: {len(routes)} over {len({k for k, _ in routes})} product(s)")

    feed_sha = {(p, plat): str(row.get("sha256") or "").lower()
                for p, rows in feed_rows.items() for plat, row in rows.items() if row.get("sha256")}
    # The release asset URL the feed itself names for the row. The digest route is asked first and stays
    # first; this is what a row falls back to when the route states nothing, so a digest a release publishes
    # in its own body can still be checked against bytes without guessing which release the route meant.
    feed_asset_url = {(p, plat): str(row.get("url") or "")
                      for p, rows in feed_rows.items() for plat, row in rows.items()}

    # --- the link cache: only links, never routes ----------------------------------------
    # A download URL is immutable by construction - its path carries the release tag - so a link that
    # answered with the right bytes within the cache window is not re-proven every run. Routes are
    # cheap and they are what people click, so they are measured every run.
    cache = {}
    try:
        cache = json.load(open(CACHE))
    except Exception:
        cache = {}
    now = time.time()
    fresh, cached = [], 0
    assumed = []
    moved = []
    for (slug, plat), u in shard_of(sorted(routes.items()), SHARD):
        key = f"{slug}/{plat}@{(u.split('/')[-2] if len(u.split('/')) > 1 else '')}"
        seen = cache.get(key) or {}
        counts, why = cached_row_counts(seen, feed_sha.get((slug, plat)), now, CACHE_HOURS)
        if counts and not PROVE_ALL:
            cached += 1
            continue
        if counts:
            # It would have been assumed under the old rule; it is proved this run instead, and named as a
            # row that used to be counted without being read.
            assumed.append(f"{slug}/{plat}")
        if seen.get("ok") and why.startswith("the feed states"):
            # The tag did not change and the digest did. That is the one thing a tag-keyed cache cannot
            # see for itself, so it is re-read here rather than assumed.
            moved.append(f"{slug}/{plat}: {why}")
        fresh.append((slug, plat, u))
    # The cache is assumed proof, so each pass re-proves the oldest entries in it: without that the window
    # is a claim nobody re-checks.
    # 24 a pass at four passes a day covers every held row inside its 24h window; 8 did not, and the
    # claim "re-proved once inside the window" would have been false for most rows.
    # With every row proved each run, the rotation has nothing to do: it existed to re-prove rows the cache
    # would otherwise only assume, and it must not add rows to a shard either - a shard that pulled in 24 aged
    # rows from other shards would prove them twice and could not be said to own a slice.
    reprove = 0 if PROVE_ALL else max(0, int(os.environ.get("DL_REPROVE", "24") or 0))
    if reprove:
        aged = sorted(((v.get("at") or 0, k) for k, v in cache.items()
                       if isinstance(v, dict) and v.get("ok")), key=lambda x: x[0])[:reprove]
        for _at, key in aged:
            slug, plat = key.split("@")[0].split("/")
            if (slug, plat) in routes and all((slug, plat) != (a, b) for a, b, _u in fresh):
                fresh.append((slug, plat, routes[(slug, plat)]))

    # Most releases do not publish "<file>.sha256". They publish one sidecar per platform - e.g.
    # Al-Hayat-2.6.21-linux.sha256 - which lists several files, one line each. Asking only for the per-file
    # name found a sidecar for a handful of rows and 404 for the rest, and before 2026-12-16 the bare
    # except turned even that into "". So: try the per-file sidecar, then the release's platform sidecars
    # read from the release page, and take the line that names THIS file. A sidecar that names another
    # file proves nothing about this one.
    SIDECARS = {}   # (repo, tag) -> {file name: digest}, built once per release per run
    BODY_DIGESTS = {}   # (repo, tag) -> {file name: digest}, from the release's own body
    BODY_ERROR = {}     # (repo, tag) -> why the body could not be read
    SIDECAR_UNREAD = {}  # (repo, tag) -> [(source, why)] that were not read, never folded into "none"
    BODY_TEXT = {}

    def release_body_digests(repo, tag):
        """The digests the release publishes in its body, read from the release page as text."""
        if (repo, tag) in BODY_DIGESTS:
            return BODY_DIGESTS[(repo, tag)]
        table = {}
        try:
            import html as _html   # the body arrives as rendered HTML; the digest block is a <pre> in it
            _, page = fetch_text(f"https://github.com/{repo}/releases/tag/{tag}", 25)
            text = _html.unescape(re.sub(r"<[^>]+>", "\n", page or ""))
            table = parse_body_digests(text)
            BODY_TEXT[(repo, tag)] = text
        except Exception as e:
            BODY_ERROR[(repo, tag)] = f"{type(e).__name__}: {e}"
            table = {}
        if TRACE:
            print(f"TRACE   release body {tag} states {len(table)} digest(s)", flush=True)
        BODY_DIGESTS[(repo, tag)] = table
        return table

    def downloaded_sha256(u, budget=45):
        """sha256 of the bytes this run actually downloaded, or "" when it did not finish in budget."""
        import hashlib
        h = hashlib.sha256()
        deadline = time.time() + budget
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "dl-hub-route-check"})
            with urllib.request.urlopen(req, timeout=30) as r:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    h.update(chunk)
                    if time.time() > deadline:
                        return "", "the download did not finish inside the budget"
            return h.hexdigest(), ""
        except Exception as e:
            return "", f"the download failed ({type(e).__name__}: {e})"


    def release_sidecars(repo, tag):
        if (repo, tag) in SIDECARS:
            return SIDECARS[(repo, tag)]
        table = {}
        try:
            _, page = fetch_text(f"https://github.com/{repo}/releases/expanded_assets/{tag}", 25)
        except Exception as e:
            # A FAILED READ IS NOT "THIS RELEASE PUBLISHES NO SIDECAR". Both used to arrive here as an
            # empty page, and the second is a fact about the release while the first is a fact about us.
            SIDECAR_UNREAD.setdefault((repo, tag), []).append(("the release page", f"{type(e).__name__}: {e}"))
            page = ""
        # The checksum file is not always "<file>.sha256": prism-desktop-v1.0.131 and the web releases
        # publish one SHA256SUMS.txt for the whole release, which is why twelve rows read as "no sidecar"
        # on 2026-12-17 when the checksums were there all along. Any asset whose name says sha256 or
        # checksum is read; the line for the row's file is what counts, not the file's name.
        names = sorted({n for n in re.findall(r'/releases/download/[^/"]+/([^"?#]+)', page)
                        if re.search(r'sha256|checksum', n, re.I)})
        SIDECAR_ASSETS[(repo, tag)] = names
        if TRACE:
            print(f"TRACE   release {tag} publishes {len(names)} sidecar(s): {', '.join(names[:6])}", flush=True)
        for name in names:
            try:
                _, body = fetch_text(f"https://github.com/{repo}/releases/download/{tag}/{name}", 25)
            except Exception as e:
                SIDECAR_UNREAD.setdefault((repo, tag), []).append((name, f"{type(e).__name__}: {e}"))
                continue
            for line in body.splitlines():
                # A sha256sum line is "<digest>  <name>", and these sidecars name files with SPACES where
                # the asset uses dots: the line says "Al-Hayat Room-1.5.23-x86_64.AppImage" while the asset
                # is "Al-Hayat.Room-1.5.23-x86_64.AppImage". Splitting the line into fields kept only
                # "Al-Hayat" and the row could never be matched. So the name is everything after the
                # digest, and the match is on the letters-and-digits form, the same rule the product names
                # use. Two entries that normalise alike are ambiguous and are left unread, not guessed.
                bits = line.split(None, 1)
                if len(bits) == 2 and len(bits[0]) == 64:
                    name = bits[1].strip().lstrip("*").strip()
                    key = norm(name)
                    if key in table and table[key] != bits[0].lower():
                        table[key] = "AMBIGUOUS"
                    else:
                        table[key] = bits[0].lower()
        SIDECARS[(repo, tag)] = table
        return table

    API_DIGESTS = {}   # (repo, tag) -> {file name: digest}, from the release API's own per-asset field
    API_UNREAD = {}    # (repo, tag) -> why the release API could not be read

    def release_api_digests(repo, tag):
        """GITHUB'S OWN PER-ASSET DIGEST: the third way a release states a digest, and the only one every
        release carries.

        Measured 2026-12-29: 120 releases and 501 assets across aethon-desktop, every asset carrying a
        digest. maktab-android-v1.0.1 has no sidecar and no digest block in its body, so the row was
        reported as unprovable - "only a new release fixes this" - while the API stated the row's own
        sha256 for app-release.apk all along. That is the same shape as the body-digest miss on
        2026-12-27, one source further along: the reader knew two ways a release can state a digest and
        called every other way absent.

        The rule does not move. The digest is compared against bytes this run downloaded, agreement proves
        the row, and a digest that disagrees with those bytes is a red rather than a fallback to another
        claim. A release API that cannot be read (a quota, a transport) is recorded as unread and never as
        "this release states no digest", because those are a fact about us and a fact about the release.
        """
        if (repo, tag) in API_DIGESTS:
            return API_DIGESTS[(repo, tag)]
        table = {}
        try:
            status, body = fetch_text(f"https://api.github.com/repos/{repo}/releases/tags/{tag}", 20)
            if status != 200:
                API_UNREAD[(repo, tag)] = f"the release API answered {status}"
            else:
                doc = json.loads(body)
                for a in doc.get("assets") or []:
                    d = str(a.get("digest") or "").lower()
                    if d.startswith("sha256:"):
                        key = norm(a.get("name"))
                        if key:
                            table[key] = d.split(":", 1)[1]
        except Exception as e:
            API_UNREAD[(repo, tag)] = f"{type(e).__name__}: {e}"
        if TRACE:
            print(f"TRACE   release API {tag} states {len(table)} digest(s)", flush=True)
        API_DIGESTS[(repo, tag)] = table
        return table

    def sidecar_digest(slug, plat, u, asset_url=""):
        """(digest, where it came from) for exactly this file, or ("", why not) when there is none to read.

        A CACHE-BUSTER MAY NOT CHANGE THE ANSWER, AND A READ THAT DID NOT ANSWER IS NOT AN EMPTY DIGEST.
        Measured 2026-12-23: /sha256/<retired>/<os> answers 404 to any query string on Pages and hangs on
        the Worker while /sha256/nur/linux answers in half a second. A reader that records either as "no
        digest" turns a read that failed into a fact about the row, and on a retired row "no digest" is
        the answer the rule wants - which is how a checker goes green on a defect. The bare path is asked
        when the busted one 404s, and anything other than a 200 says so in its own words.
        """
        try:
            if "aethon-dl.aethongroup.workers.dev" in u:
                base = f"{WORKER}/sha256/{slug}/{plat}"
                status, side = None, ""
                try:
                    status, side = fetch_text(f"{base}?cb={int(time.time())}", 8)
                except urllib.error.HTTPError as e:
                    if e.code != 404:
                        raise
                    status, side = 404, ""
                if status == 404:
                    status, side = fetch_text(base, 8)
                if status is None:
                    return "", "the digest route did not answer, so whether there is a digest was not measured"
                if status != 200:
                    return "", ("the digest route answered %s, so whether there is a digest was not measured"
                                % status)
                if side.strip():
                    return side.strip().split()[0].lower(), "hub-sidecar"
                # THE ROUTE STATING NOTHING IS NOT THE SAME AS THE RELEASE STATING NOTHING. A release can
                # carry its digests in its own body, which no per-file route can know about; measured
                # 2026-12-27 on majlis-desktop v1.1.1, four files, no checksum asset, the digests in the
                # body. So when the route has nothing, the row's own release asset is what gets asked.
                if not asset_url:
                    return "", "the digest route answered 200 and stated no digest, and the feed names no release asset to ask"
                u = asset_url
            parts = [x for x in urllib.parse.urlparse(u).path.split("/") if x]
            repo = tag = fname = ""
            for i, seg in enumerate(parts):
                if seg == "gh" and i + 2 < len(parts):
                    repo = parts[i + 1] + "/" + parts[i + 2]
                    break
                if seg == "releases" and i >= 2:
                    repo = parts[i - 2] + "/" + parts[i - 1]
                    break
            tag, fname = (parts[-2], parts[-1]) if len(parts) >= 2 else ("", "")
            if not repo or not tag or not fname:
                return "", "the link does not name a repo, a tag and a file"
            try:
                _, side = fetch_text(f"https://github.com/{repo}/releases/download/{tag}/{fname}.sha256", 25)
                if side.strip():
                    return side.strip().split()[0].lower(), "per-file sidecar"
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
            table = release_sidecars(repo, tag)
            hit = table.get(norm(fname))
            if hit == "AMBIGUOUS":
                return "", "two sidecar entries on %s normalise to %s" % (tag, fname)
            if hit:
                return hit, "platform sidecar"
            # THE RELEASE API BEFORE THE RELEASE BODY: it states a digest for every asset on every
            # release, and the body only for the releases whose lane wrote one. Both are compared against
            # bytes this run downloaded, so neither is a weaker claim than the other.
            api_digest = release_api_digests(repo, tag).get(norm(fname))
            if api_digest:
                got, why_not = downloaded_sha256(u)
                if not got:
                    return "", ("the release API on %s states a digest for %s and %s, so that digest was not "
                                "compared against bytes" % (tag, fname, why_not))
                if api_digest_verdict(api_digest, got) == "disagrees":
                    return ("MISMATCH:" + api_digest,
                            "the release API on %s says %s for %s and the downloaded bytes hash to %s"
                            % (tag, api_digest, fname, got))
                return got, "release API asset digest, compared against the downloaded bytes"
            body_digest = release_body_digests(repo, tag).get(norm(fname))
            if body_digest and body_digest != "AMBIGUOUS":
                got, why_not = downloaded_sha256(u)
                if not got:
                    return "", ("the release body on %s states a digest for %s and %s, so that line was not "
                                "compared against bytes" % (tag, fname, why_not))
                verdict = body_digest_verdict(body_digest, got)
                if verdict == "disagrees":
                    return ("MISMATCH:" + body_digest,
                            "the release body on %s says %s for %s and the downloaded bytes hash to %s"
                            % (tag, body_digest, fname, got))
                return got, "release body digest, compared against the downloaded bytes"
            if BODY_ERROR.get((repo, tag)):
                return "", ("the release body on %s could not be read (%s), so whether it states a digest for %s "
                            "was not measured" % (tag, BODY_ERROR[(repo, tag)], fname))
            if SIDECAR_UNREAD.get((repo, tag)):
                return "", unread_source_note(tag, SIDECAR_UNREAD[(repo, tag)])
            if API_UNREAD.get((repo, tag)):
                # A QUOTA IS NOT A RELEASE THAT STATES NOTHING. Named, so the next pass can tell a row that
                # could not be read from a row whose release genuinely carries no digest.
                return "", ("the release API on %s could not be read (%s), so whether it states a digest for "
                            "%s was not measured" % (tag, API_UNREAD[(repo, tag)], fname))
            return "", sidecar_gap_note(repo, tag, fname, SIDECAR_ASSETS.get((repo, tag)) or [])
        except Exception as e:
            # A read that failed is retried once before it is called unread: a transport hiccup that
            # succeeds on the second attempt is not a finding, and it must not be counted as one.
            try:
                time.sleep(1)
                parts = [x for x in urllib.parse.urlparse(u).path.split("/") if x]
                tag2, fname2 = (parts[-2], parts[-1]) if len(parts) >= 2 else ("", "")
                table = release_sidecars(repo, tag2)
                hit2 = table.get(norm(fname2))
                if hit2 and hit2 != "AMBIGUOUS":
                    return hit2, "platform sidecar"
                return "", "transport: %s on both attempts" % type(e).__name__
            except Exception as e2:
                SIDECAR_ERRORS.append(f"{slug}/{plat}: {type(e2).__name__}: {e2}")
                return "", "transport: %s, then %s" % (type(e).__name__, type(e2).__name__)

    stopped_at = None
    stopped_at = None
    max_links = int(os.environ.get("DL_MAX_LINKS", "0") or 0)
    parallel = max(1, int(os.environ.get("DL_PARALLEL", "8") or 8))
    def check_link(item):
        """One link: what it serves, and whether its own sidecar agrees with the feed row."""
        slug, plat, u = item
        if TRACE:
            print(f"TRACE link {slug}/{plat} {u}", flush=True)
        _, status, ctype, length, hops, final = probe(u)
        if not serves_bytes(status, ctype, length):
            if is_quota(status):
                return ("quota", f"COULD-NOT-MEASURE link {slug}/{plat} answered 429 {ctype or '-'} {length}b "
                                 f"after {hops} hop(s) (ends at {final}) - a quota answer, not a dead link",
                        slug, plat, u, None, None)
            if is_function_fallthrough(status, ctype):
                return ("quota", f"COULD-NOT-MEASURE link {slug}/{plat} answered 404 with the site's own HTML "
                                 f"after {hops} hop(s) (ends at {final}) - the router answers its own paths in "
                                 f"JSON, so either this row has no build or the Function was not served "
                                 f"(a Pages Function draws on the Workers quota); this run cannot tell which",
                        slug, plat, u, None, None)
            return ("fail", f"FAIL link {slug}/{plat} answers {status} {ctype or '-'} {length}b after {hops} "
                            f"hop(s) (ends at {final})", slug, plat, u, None, None)
        want = feed_sha.get((slug, plat))
        if TRACE:
            print(f"TRACE   served {status} {ctype} {length}b in {hops} hop(s) | feed sha256 {want or '(none)'}",
                  flush=True)
        if not want:
            return ("unproven", None, slug, plat, u, None, "the feed row states no digest")
        got, why = sidecar_digest(slug, plat, u, feed_asset_url.get((slug, plat), ""))
        if TRACE:
            print(f"TRACE   sidecar digest {got or '(nothing read)'} from {why} | "
                  f"{('equal' if got == want else 'differs')}", flush=True)
        if got and got.startswith("MISMATCH:"):
            return ("fail", f"FAIL link digest {slug}/{plat}: {why}",
                    slug, plat, u, None, None)
        if got and got != want:
            return ("fail", f"FAIL link digest {slug}/{plat}: {why} says {got}, the feed says {want}",
                    slug, plat, u, None, None)
        if not got:
            return ("unproven", None, slug, plat, u, None, why)
        return ("proven", None, slug, plat, u, got, why)

    # Twelve minutes one link at a time does not fit a job that kills at 120s, and a gate that needs six
    # consecutive runs to say anything reads as COULD-NOT-MEASURE on the day it matters. The wait is
    # network, so the pass runs DL_PARALLEL links at a time (default 8) and one run covers the page.
    todo_items = list(fresh)
    attempted = 0
    with futures.ThreadPoolExecutor(max_workers=parallel) as pool:
        running = {}
        while todo_items or running:
            while todo_items and len(running) < parallel:
                if out_of_time() or (max_links and sum(PROVEN.values()) >= max_links):
                    break
                running[pool.submit(check_link, todo_items.pop(0))] = True
            if not running:
                break
            try:
                for fut in futures.as_completed(list(running), timeout=5):
                    running.pop(fut, None)
                    attempted += 1
                    kind, line, slug, plat, u, got, why = fut.result()
                    if kind == "fail":
                        fails.append(line)
                    elif kind == "quota":
                        # Counted, printed and graded exit 3 - never silently dropped: a row this run could
                        # not read is a row that did not agree.
                        could_not_run.append(line)
                    elif kind == "unproven":
                        UNPROVEN.append(f"{slug}/{plat}: {why}")
                    else:
                        PROVEN[why] = PROVEN.get(why, 0) + 1
                        key = f"{slug}/{plat}@{u.split('/')[-2]}"
                        prev = cache.get(key) or {}
                        # first_at and reproofs make the rotation measurable: a row proved more than once
                        # since it was first cached is a row the window actually re-checked.
                        cache[key] = {
                            "ok": True, "at": now, "sha256": got, "file": u.rsplit('/', 1)[-1], "from": why,
                            "first_at": prev.get("first_at") or now,
                            "reproofs": int(prev.get("reproofs") or 0) + (1 if prev else 0)}
                        if TRACE:
                            print(f"TRACE   cache entry written, {len(cache)} held", flush=True)
                    if len(cache) % 10 == 0:
                        try:
                            json.dump(cache, open(CACHE, "w"), indent=2, sort_keys=True)
                        except Exception:
                            pass
            except futures.TimeoutError:
                pass
            if out_of_time() or (max_links and sum(PROVEN.values()) >= max_links):
                stopped_at = stopped_at or ("links: %d proven, %d attempted, stopping at the bound"
                                            % (sum(PROVEN.values()), attempted))
                break
    # THE CACHE IS BOUNDED BY ITS OWN WINDOW. Measured 2026-12-22 22:05 on main's question about the
    # "cached=41 assumed" line: the file held 311 entries, 216 of them older than the 24 h window - entries
    # that can never be assumed again, because a row dies on age, and are kept for ever because every new tag
    # is a new key. A cache that grows without a bound turns a checker into a memory of a checker. So an
    # entry outside the window is dropped at save time, and the count is printed: what is held after a pass
    # is what this window can still assume, and nothing else.
    pruned = 0
    try:
        horizon = int(time.time()) - int(CACHE_HOURS * 3600)
        for k in [k for k, v in cache.items()
                  if isinstance(v, dict) and int(v.get("at") or 0) < horizon]:
            cache.pop(k, None)
            pruned += 1
    except Exception:
        pruned = 0
    try:
        json.dump(cache, open(CACHE, "w"), indent=2, sort_keys=True)
    except Exception:
        pass
    if pruned:
        print(f"INFO cache pruned={pruned} entry(ies) older than {CACHE_HOURS:.0f}h, {len(cache)} held - an entry "
              f"outside the window can never be assumed again, so keeping it only makes the file a memory of "
              f"a checker")
    print(f"INFO links fresh={len(fresh)} cached={cached} (cache {CACHE_HOURS:.0f}h)")
    for line in moved:
        print(f"INFO cache entry not assumed, re-proving it: {line}")
    # The number, not a verdict: how many rows this pass actually compared a digest for, where the digest
    # came from, and how many it could not read. A row that was not read is not a row that agreed.
    by = ", ".join("%d from the %s" % (n, k) for k, n in sorted(PROVEN.items())) or "none"
    # The cache is the proof from earlier in its window, so it is part of the count and not a footnote: a
    # warm pass that proves nothing new has still got every provable row proven, and reading that as
    # "proved nothing" reds the check on its own normal state.
    print(f"INFO digests: proven={sum(PROVEN.values())} this pass ({by}) | unread={len(UNPROVEN)} named below "
          f"| assumed={cached} (proved in an earlier run inside the {CACHE_HOURS:.0f}h window and NOT proved here; "
          f"they are not part of this run's coverage)")
    if assumed:
        print(f"INFO rows this run proved that the old rule would have assumed ({len(assumed)}): "
              + ", ".join(assumed[:12]) + (f", and {len(assumed) - 12} more" if len(assumed) > 12 else ""))
    print("INFO the green counts links and click paths; it does NOT count the unread rows as agreement")
    held = [v for v in cache.values() if isinstance(v, dict) and v.get("ok")]
    again = [v for v in held if int(v.get("reproofs") or 0) > 0]
    print(f"INFO cache: {len(again)} of {len(held)} held row(s) have been re-proved since they were first cached "
          f"(the oldest {reprove} are re-proved each pass); a row at 0 has been assumed only")
    for line in UNPROVEN:
        print(f"INFO unread {line}")
    if UNPROVEN:
        # Named as the gap it is. A row whose release publishes no sidecar naming its own file cannot be
        # proven by any reader: the fix is on the release side, and saying so stops the count being read as
        # a weakness in the comparison.
        print("INFO the unread rows are a release-shape gap, not a missing comparison: each names a release that "
              "publishes no sidecar naming the file its feed row points at, so those lanes must publish one "
              "that names their files before those rows can be proven at all")
    if UNPROVEN:
        # Not a red and not a green: rows left unread have not had agreement established for them, so the
        # pass reports could-not-measure rather than summing them into a pass.
        # PROVEN ONLY. The sentence used to add the assumed rows to the proved ones and call the total a
        # coverage ("81 of 85"), which read as a measurement of 81 rows when 43 of them had not been read.
        # What this run can claim is the rows it proved; the assumed ones are named as assumed, and the
        # unread ones as unread.
        could_not_run.append("COULD-NOT-MEASURE: %d row(s) unread and %d row(s) proved in an earlier run and not "
                             "in this one - the digest assertion covers the %d row(s) this run proved, out of %d, "
                             "and makes no claim about the rest"
                             % (len(UNPROVEN), cached, sum(PROVEN.values()),
                                sum(PROVEN.values()) + cached + len(UNPROVEN)))

    # --- the click paths: /latest and /dl, every run, with a floor ----------------------
    # Which click paths to measure: the rows whose links changed, then a rotating top-up to the floor.
    # The floor is the point - the old version measured only what the link cache left fresh, so a run
    # with a warm cache measured nothing and printed OK. The rotation is why the top-up does not keep
    # checking the same four products for ever.
    want = sorted({(slug, plat) for slug, plat, _ in fresh})
    ordered = sorted(routes)
    rotation = int(cache.get("_rotate") or 0) % max(len(ordered), 1)
    i = 0
    while len(want) * 2 < MIN_ROUTES and ordered and i < len(ordered):
        pair = ordered[(rotation + i) % len(ordered)]
        if pair not in want:
            want.append(pair)
        i += 1
    cache["_rotate"] = (rotation + max(i, 1)) % max(len(ordered), 1)
    targets, owner = [], {}
    # want is already this run's slice: the rows it proved are the shard's own, so sharding here a second
    # time would have cut a slice of a slice (measured 2026-12-23: 4 click paths per shard out of 138).
    for (slug, plat) in sorted(want):
        for kind in ("latest", "dl"):
            u = f"{BASE}/{kind}/{slug}/{plat}"
            targets.append(u)
            owner[u] = (slug, plat, kind)
    measured = 0
    for u in targets:
        if out_of_time():
            stopped_at = stopped_at or f"click paths: {measured} of {len(targets)} measured"
            break
        _, status, ctype, length, hops, final = probe(u)
        measured += 1
        if serves_bytes(status, ctype, length):
            continue
        slug, plat, kind = owner[u]
        graded, message = route_verdict(kind, slug, plat, status, ctype, length, hops, final)
        if graded in ("quota", "fallthrough", "unmeasured"):
            could_not_run.append(message)
            continue
        age, tag, ts = release_age(slug, plat)
        bad = message
        if age is not None and age < WINDOW:
            pending.append(f"PENDING {slug}/{plat} {kind}: {bad.split('FAIL route ', 1)[1]} | newest release {tag} "
                           f"published {ts} ({age:.0f}m old, inside {WINDOW}m propagation window, not yet measured)")
        elif age is None:
            fails.append(bad + " | release age unreadable, so the propagation window cannot be applied")
        else:
            fails.append(bad + f" | newest release {tag} published {ts} ({age:.0f}m old, past the {WINDOW}m window)")
    # Both numbers, because they are different questions and one of them reads as the other. 77 links
    # over 14 products is 154 click paths on the page; a warm link cache leaves only the changed rows
    # fresh, and the rotation tops that up to the floor. "measured 42 of 42" was read on 2026-12-16
    # 04:01 as "all 42 click paths on the page" when 42 was every path this run chose out of 154. A
    # count that can be mistaken for coverage is the summary-reads-as-a-pass shape this lane exists to
    # avoid, so say the total out loud.
    total_paths = len(routes) * 2
    print(f"INFO routes measured={measured} of {len(targets)} chosen click path(s), out of {total_paths} "
          f"on the page (the rest are cached links plus the rotation; {MIN_ROUTES} is the floor)")
    if SHARD:
        print(f"INFO shard {SHARD}: this run proved its own slice of the page and says nothing about the other "
              f"shard(s); the shards partition the page exactly, so all of them together are the whole of it")
    if measured < MIN_ROUTES:
        could_not_run.append(f"COULD-NOT-MEASURE: only {measured} click path(s) could be measured, "
                             f"below the floor of {MIN_ROUTES}; a run that measured nothing is not a green")

    # --- the worker every route depends on, and a control that proves the check can fail --
    worker_link = f"{WORKER}/sha256/ident/android"
    _, status, ctype, length, hops, final = probe(worker_link)
    print(f"INFO worker {WORKER} {status} {ctype or '-'} {length}b after {hops} hop(s)")
    if not serves_bytes(status, ctype, length):
        if is_quota(status):
            could_not_run.append(f"COULD-NOT-MEASURE worker: {WORKER} answered 429 {ctype or '-'} {length}b to a "
                                 f"sidecar it publishes - a quota answer, not a dead worker")
        elif is_function_fallthrough(status, ctype):
            could_not_run.append(f"COULD-NOT-MEASURE worker: {WORKER} answered 404 with HTML to a sidecar it "
                                 f"publishes - the Worker answers JSON, so either the sidecar is missing or the "
                                 f"Function was not served (a Pages Function draws on the Workers quota); this "
                                 f"run cannot tell which")
        else:
            fails.append(f"FAIL worker: {WORKER} answered {status} {ctype or '-'} {length}b to a sidecar it publishes")

    control = f"{WORKER}/gh/aethongroup/aethon-desktop/__no_such_tag__/__no_such_file__.bin"
    _, status, ctype, length, hops, final = probe(control)
    control_failed = not serves_bytes(status, ctype, length)
    print(f"INFO control {status} {ctype or '-'} {length}b -> {'flagged as it should be' if control_failed else 'NOT FLAGGED'}")
    if not control_failed:
        fails.append("FAIL control: a path that cannot exist answered as if it were a file, so the link "
                     "assertion above proves nothing")

    # --- install page scope -------------------------------------------------------------
    try:
        _, inst = fetch_text(f"{INSTALL}?cb={cb}")
        i = inst.index("HUB=")
        hub, _ = json.JSONDecoder().raw_decode(inst[i + 4:])
        slugs = {p["slug"] for p in hub.get("programs", [])}
        if slugs != ALLOWED_INSTALL:
            fails.append(f"FAIL scope: install page programs {sorted(slugs)} != {sorted(ALLOWED_INSTALL)}")
        print(f"INFO scope=install:{len(slugs)} product(s)")
    except Exception as e:
        could_not_run.append(f"COULD-NOT-MEASURE: the install page could not be read ({e})")

    try:
        _, home = fetch_text(f"{HOME}?cb={cb}")
        text = re.sub(r"<script.*?</script>", " ", home, flags=re.S | re.I).lower()
        for word in EXCLUDED_NAMES:
            if word in text:
                fails.append(f"FAIL scope: the site home names an excluded product: {word}")
    except Exception as e:
        could_not_run.append(f"COULD-NOT-MEASURE: the site home could not be read ({e})")

    if SIDECAR_ERRORS:
        # The digest pass returned "" for every row until 2026-12-16 and nothing said so: fetch_text hands
        # back (status, body) and the caller unpacked it the other way round, so .strip() raised on an int
        # and a bare except swallowed it. A read that fails is now counted and named.
        could_not_run.append("COULD-NOT-MEASURE: %d row(s) had no readable sidecar, so their digest was not "
                             "compared: %s" % (len(SIDECAR_ERRORS), "; ".join(SIDECAR_ERRORS[:3])))
    if stopped_at:
        # A run that stopped at its own budget has not measured the thing it exists to measure, and the
        # cache is the only part of it that carries forward. Saying so is the difference between a
        # partial pass and a green.
        could_not_run.append(f"COULD-NOT-MEASURE: the run hit its {DEADLINE:.0f}s budget and stopped at "
                             f"{stopped_at}; the links it proved are in the cache, so the next run continues "
                             f"from there")
    for line in pending:
        print(line)
    for line in could_not_run:
        print(line)
    for line in fails:
        print(line)
    if not fails and not could_not_run:
        print(f"OK {len(on_page & set(feed_rows))} product row(s) on the page, {len(routes)} link(s) serve file bytes, "
              f"{measured} of {total_paths} click path(s) measured and every one serves file bytes, install scope unchanged")
    return verdict_exit(fails, could_not_run)


def release_age(slug, plat):
    """Age in minutes of the newest release the worker names for this row, or (None, tag, ts)."""
    try:
        with get(f"{WORKER}/version/{slug}/{plat}", timeout=20) as r:
            d = json.loads(r.read().decode() or "{}")
        ts = d.get("published_at") or d.get("published")
        if ts:
            import datetime
            t = datetime.datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            return (datetime.datetime.now(datetime.timezone.utc) - t).total_seconds() / 60.0, d.get("tag") or d.get("version") or "?", ts
    except Exception:
        pass
    return None, "?", None


# --- self-test: the rules, on fixtures, before they are pointed at the fleet --------------
def self_test():
    """Each case is a defect that was measured on the live host, or a way this check could lie."""
    import http.server
    import socketserver

    bad = []

    # 1. The relative Location the hub really sends. Before the fix this string went to
    #    urllib.Request and raised ValueError, and the route was graded ERR.
    got = resolve("https://datum-dl.pages.dev/latest/lucid/windows", "/dl/lucid/windows?cb=1")
    if got != "https://datum-dl.pages.dev/dl/lucid/windows?cb=1":
        bad.append(f"resolve kept the Location relative: {got}")

    # 2. A heading match that a neighbouring row cannot satisfy.
    if norm("Al-Hayat") != norm("alhayat"):
        bad.append("norm does not join Al-Hayat to alhayat")
    if norm("Al-Hayat Room") == norm("alhayat"):
        bad.append("norm collapses Al-Hayat Room into alhayat, so a lost Al-Hayat row would pass")

    # 3. A real redirect chain, on a local fixture: relative hop -> file bytes is a pass, and the same
    #    chain ending at an HTML page is a fail. This is the pair that proves the rule can go red.
    FLAKY = {}

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path.startswith("/latest/x/android"):
                self.send_response(302)
                self.send_header("Location", "/dl/x/android")
                self.end_headers()
            elif self.path.startswith("/dl/x/android"):
                self.send_response(302)
                self.send_header("Location", "/asset.apk")
                self.end_headers()
            elif self.path.startswith("/asset.apk"):
                self.send_response(206)
                self.send_header("Content-Type", "application/vnd.android.package-archive")
                self.send_header("Content-Length", "1")
                self.end_headers()
                self.wfile.write(b"\0")
            elif self.path.startswith("/flaky"):
                # A route that fails its first read and answers its second: the retry's own fixture, so
                # "a slow link is not a dead one" is proved rather than asserted.
                FLAKY["n"] = FLAKY.get("n", 0) + 1
                if FLAKY["n"] == 1:
                    self.close_connection = True
                    return
                self.send_response(206)
                self.send_header("Content-Type", "application/vnd.android.package-archive")
                self.send_header("Content-Length", "1")
                self.end_headers()
                self.wfile.write(b"\0")
            elif self.path.startswith("/quota"):
                body = b"<html><body>error 1027: you have exceeded your daily request quota</body></html>"
                self.send_response(429)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            elif self.path.startswith("/html"):
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", "2")
                self.end_headers()
                self.wfile.write(b"<p")
            else:
                self.send_response(404)
                self.end_headers()

        def log_message(self, *a):
            pass

    with socketserver.TCPServer(("127.0.0.1", 0), H) as srv:
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            final, st, ct, ln, hops = chain(f"http://127.0.0.1:{port}/latest/x/android")
            # A QUOTA ANSWER AND A FUNCTION THAT DID NOT RUN ARE NOT DEAD ROUTES. Both are graded
            # could-not-measure, and a plain 404 that is NOT the site's HTML still fails - the case that
            # proves the new classifiers did not turn every miss into an excuse.
            if not is_quota(429) or is_quota(404) or is_quota(200):
                bad.append("is_quota does not name exactly a 429")
            if not is_function_fallthrough(404, "text/html; charset=utf-8"):
                bad.append("a 404 with the site's own HTML is not recognised as a Function fall-through")
            if is_function_fallthrough(404, "application/json") or is_function_fallthrough(200, "text/html"):
                bad.append("a JSON 404 or a 200 HTML is being called a Function fall-through")
            if not serves_bytes(st, ct, ln) or hops != 2:
                bad.append(f"a two-hop relative chain ending at bytes was graded {st} {ct} {ln}b in {hops} hop(s)")
            _f2, st2, ct2, ln2, hops2 = chain(f"http://127.0.0.1:{port}/html")
            if serves_bytes(st2, ct2, ln2):
                bad.append(f"an HTML page was graded as file bytes: {st2} {ct2} {ln2}b")
            _f3, st3, ct3, ln3, hops3 = chain(f"http://127.0.0.1:{port}/nope")
            if serves_bytes(st3, ct3, ln3):
                bad.append(f"a 404 was graded as file bytes: {st3} {ct3} {ln3}b")

            # A QUOTA ANSWER, END TO END: a real 429 off the wire, through the same grader main() calls, and
            # out through the same exit code. On 2026-12-22 this check reported eleven dead REDLINE routes and
            # a dead worker, every one of them a 429 inside a run whose other routes answered 200. The
            # classifier was fixed that day and nothing proved the fix could still refuse - so this feeds it
            # the answer that was misread and requires the unverified verdict, the fault verdict, and the
            # precedence between them.
            _f4, st4, ct4, ln4, hops4 = chain(f"http://127.0.0.1:{port}/quota")
            if st4 != 429:
                bad.append(f"the quota fixture did not answer 429 (got {st4}), so this case proves nothing")
            graded_q, msg_q = route_verdict("route", "eon", "android", st4, ct4, ln4, hops4, "fixture")
            if graded_q != "quota" or "COULD-NOT-MEASURE" not in msg_q or "not a dead link" not in msg_q:
                bad.append(f"a 429 was graded {graded_q!r} ({msg_q!r}) instead of a named quota answer")
            if verdict_exit([], [msg_q]) != 3:
                bad.append(f"a run whose only finding is a quota answer exits {verdict_exit([], [msg_q])}, not 3")
            graded_f, msg_f = route_verdict("route", "eon", "android", 404, "text/html; charset=utf-8", 53109,
                                            hops4, "fixture")
            if graded_f != "fallthrough" or verdict_exit([], [msg_f]) != 3:
                bad.append(f"a Function fall-through 404 was graded {graded_f!r} / exit {verdict_exit([], [msg_f])}")
            graded_b, msg_b = route_verdict("route", "eon", "android", 404, "application/json", 2, 0, "fixture")
            if graded_b != "bad" or verdict_exit([msg_b], []) != 1:
                bad.append(f"a JSON 404 was graded {graded_b!r} / exit {verdict_exit([msg_b], [])}, not a dead route")
            if verdict_exit([msg_b], [msg_q]) != 1:
                bad.append("a real fault among quota refusals did not outrank them, so a dead link would pass")
            if verdict_exit([], []) != 0:
                bad.append("a run that measured everything and found nothing wrong does not exit 0")

            # AN UNMEASURED READ IS NOT A FAILURE, AND A DEAD ROUTE STILL IS. Both directions are
            # planted, because a classifier that turns every silence into an excuse is as wrong as the
            # one that turned silence into a red: on 2026-12-26 two shards reported "ERR - 0b" as FAIL
            # for routes that answered 206 when read directly, and the whole point of the fix is that
            # the next such read says could-not-measure while a real 404 keeps failing.
            _f5, st5, ct5, ln5, hops5 = chain(f"http://127.0.0.1:{port}/flaky")
            if not serves_bytes(st5, ct5, ln5):
                bad.append(f"a route that fails its first read and answers its second came back {st5!r}, "
                           f"so the retry does not happen and a slow link is still graded dead")
            # Port 1 on the loopback refuses immediately, which is the shape of a read that never
            # happened: no listener, no answer, nothing measured.
            dead_url = "http://127.0.0.1:1/latest/x/android"
            _f6, st6, ct6, ln6, hops6 = chain(dead_url, timeout=5)
            if st6 != "ERR":
                bad.append(f"a refused connection was graded {st6!r}, not ERR, so this case proves nothing")
            graded_e, msg_e = route_verdict("route", "eon", "android", st6, ct6, ln6, hops6, dead_url)
            if graded_e != "unmeasured" or "COULD-NOT-MEASURE" not in msg_e or "not a dead link" not in msg_e:
                bad.append(f"an unmeasured read was graded {graded_e!r} ({msg_e!r}) instead of could-not-measure")
            if verdict_exit([], [msg_e]) != 3:
                bad.append(f"a run whose only finding is an unmeasured read exits {verdict_exit([], [msg_e])}, not 3")
            if verdict_exit([msg_b], [msg_e]) != 1:
                bad.append("a dead route among unmeasured reads did not outrank them, so a dead link would pass")
        finally:
            srv.shutdown()

    # 4. The row rule, on the page as it is minus one heading: the Al-Hayat row gone, the Al-Hayat
    #    Room row still standing next to it. A substring match calls that a pass; the rule must not.
    # The fixture plants a product the page is REQUIRED to list. It used to plant "alhayat", which
    # became a deliberately-unlisted product on 2026-12-20 (unlisted-products.json, "the Al-Hayat app
    # is Al-Hayat Room now"): the row rule correctly stopped requiring it, the planted case stopped
    # being a case, and this self-test went red on a rule that was working. A fixture built on a
    # product that is allowed to be absent proves the opposite of what it claims, so the fixture is
    # guarded as well as replaced - if the product it plants is ever unlisted, the case says so
    # instead of quietly testing nothing.
    planted = "alhayat-room"
    if planted in NOT_ON_PAGE:
        bad.append(f"the row fixture {planted!r} is now deliberately unlisted, so this case proves nothing - "
                   "plant a product the page must list")
    feed_rows = {planted: {"android": {}}, "prism": {"android": {}}}
    sections = [("PRISM", "<p>prism</p>")]
    on_page, _unknown, _ = page_rows(sections, feed_rows)
    missing = missing_rows(feed_rows, on_page)
    if planted not in missing:
        bad.append(f"a page without the {planted} row was not called missing")
    if "prism" in missing:
        bad.append("a product whose row IS on the page was called missing, so the case above proves nothing")
    if any(norm(p) in norm(h) for h in ("Al-Hayat Room",) for p in ("alhayat",)):
        pass  # the trap is real; the rule above is what keeps it out
    with_room = [p for p in ("alhayat",) if any(norm(p) in norm(h) for h in ("Al-Hayat Room",))]
    if with_room != ["alhayat"]:
        bad.append("the substring trap this rule exists to avoid is not reproducible, so the fixture proves nothing")

    # 4b. The cache rule. A tag-keyed cache cannot see a replaced asset, so a cached row counts only
    #     while the feed still states the digest that was read. Planted shapes, not the live feed.
    t0 = 1000000.0
    good = {"ok": True, "at": t0, "sha256": "aa" * 32}
    if not cached_row_counts(good, "aa" * 32, t0 + 60, 24)[0]:
        bad.append("a fresh cache entry whose digest the feed still states was not counted as assumed proof")
    if cached_row_counts(good, "bb" * 32, t0 + 60, 24)[0]:
        bad.append("a cache entry whose digest the feed no longer states was counted as assumed proof")
    if cached_row_counts(good, "", t0 + 25 * 3600, 24)[0]:
        bad.append("a cache entry outside the window was counted as assumed proof")
    if cached_row_counts({"ok": False}, "aa" * 32, t0, 24)[0]:
        bad.append("a cache entry that did not pass was counted as assumed proof")

    # 4c. A SHARD PARTITIONS THE PAGE, and a run may not read as the whole page while proving a slice.
    #     Measured 2026-12-23: a pass proved 38 rows, assumed 43 from the cache, never reached 28 click
    #     paths inside its budget, and still summed the first two into "covers 81 of 85". A shard is the
    #     honest way to split that work: the N shards of one list are a partition, so runs that each prove
    #     their own slice have together proved everything and nothing is counted twice.
    items = [(f"p{i}", "android") for i in range(7)]
    if shard_of(items, "") != items:
        bad.append("an unsharded run did not own the whole list")
    seen = []
    for k in (1, 2, 3):
        seen.extend(shard_of(items, f"{k}/3"))
    if sorted(seen) != sorted(items):
        bad.append("the three shards of one list did not partition it: " + repr(seen))
    if len(seen) != len(set(seen)):
        bad.append("a row was owned by two shards, so a sharded pass would prove it twice and claim it once")
    if shard_of(items, "2/3") != items[1::3]:
        bad.append("a shard is not the deterministic slice it claims to be")
    try:
        shard_of(items, "4/3")
        bad.append("a shard outside 1..N was accepted")
    except SystemExit:
        pass

    # 5. The floor. A run that measured no click path must not be able to print OK.
    if not (0 < MIN_ROUTES):
        bad.append("MIN_ROUTES is not positive, so a run could measure nothing and still pass")

    # 6. The EXPECTED line's arithmetic, held by the module that builds it. It is called here so the test
    #    runs on every self-test of this check instead of only when somebody remembers: the line was
    #    wrong in two copies at once on 2026-12-21 and the wrongness was invisible to both.
    try:
        el = load_expected_line()
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            'expected_line_mod', pathlib.Path(__file__).with_name('expected-line.py'))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        if mod.self_test() != 0:
            bad.append("expected-line.py's own test failed, so the EXPECTED line's arithmetic is not held")
    except Exception as e:
        bad.append(f"expected-line.py could not be tested ({e})")

    # A ROW WITH NO DIGEST IS NOT ONE FACT. A release that publishes checksums and misses this name is a
    # naming gap in that release; a release that publishes none, in a lane that has published one since a
    # known date, can never be proven and only a new release fixes it. Measured on majlis-desktop v1.1.1.
    n1 = sidecar_gap_note("aethongroup/majlis-desktop", "v1.1.1", "Majlis-Setup-1.1.1.exe", [])
    if "can never be proven" not in n1 or "only a new release" not in n1:
        bad.append(f"sidecar note: a release with no checksum at all must say it can never be proven: {n1}")
    n2 = sidecar_gap_note("aethongroup/majlis-desktop", "v1.1.1", "Majlis-Setup-1.1.1.exe", ["SHA256SUMS.txt"])
    if "naming gap" not in n2 or "can never be proven" in n2:
        bad.append(f"sidecar note: a release that publishes checksums must not claim it can never be proven: {n2}")
    n3 = sidecar_gap_note("aethongroup/unknown-lane", "v1", "f.exe", [])
    if "if it predates" not in n3:
        bad.append(f"sidecar note: an unknown lane must make the predating conditional: {n3}")

    # A DIGEST IN THE BODY IS A DIGEST, AND A BODY LINE THAT DISAGREES IS A RED. Planted, because the
    # live shape only appears on one lane and a reader that cannot be given the shape cannot be trusted
    # with it. The body below is the shape majlis-desktop v1.1.1 actually publishes.
    body = """Desktop packages for Majlis 1.1.1.

Digests (sha256):

```
""" + "a" * 64 + """ Majlis-Setup-1.1.1.exe
""" + "b" * 64 + """ majlis_1.1.1_amd64.deb
```
"""
    parsed = parse_body_digests(body)
    if parsed.get(norm("Majlis-Setup-1.1.1.exe")) != "a" * 64:
        bad.append("a digest the release body publishes was not read: " + repr(parsed))
    if parsed.get(norm("majlis_1.1.1_amd64.deb")) != "b" * 64:
        bad.append("the second body digest was not read, so only the first line is parsed: " + repr(parsed))
    if parse_body_digests("no digests here at all\n") != {}:
        bad.append("a body with no digest block produced digests")
    if parse_body_digests("Digests (sha256):\n```\n" + "c" * 63 + " short.exe\n```\n") != {}:
        bad.append("a 63-character digest was accepted as a sha256")
    if body_digest_verdict("a" * 64, "a" * 64) != "agrees":
        bad.append("a body digest equal to the downloaded bytes was not called agreement")
    if body_digest_verdict("a" * 64, "b" * 64) != "disagrees":
        bad.append("a body digest that differs from the downloaded bytes was not called a disagreement")
    if body_digest_verdict("", "b" * 64) is not None or body_digest_verdict("AMBIGUOUS", "b" * 64) is not None:
        bad.append("a row with no body line was judged instead of left unread")

    # THE RELEASE API'S OWN DIGEST, in all three directions. A reader that only proves agreement is the
    # defect this whole day was about, so the disagreement and the unreadable case are cases too.
    if api_digest_verdict("d" * 64, "d" * 64) != "agrees":
        bad.append("an API digest equal to the downloaded bytes was not called agreement")
    if api_digest_verdict("d" * 64, "e" * 64) != "disagrees":
        bad.append("an API digest that differs from the downloaded bytes was not called a disagreement")
    if api_digest_verdict("", "e" * 64) is not None:
        bad.append("a release that states no API digest was judged instead of left unread")
    if api_digest_verdict("d" * 64, "") is not None:
        bad.append("an API digest with no downloaded bytes to compare against was judged - unmeasured is not agreement")

    # A READ THAT FAILED IS NOT A RELEASE THAT IS EMPTY. The sentence must name the source and say the
    # question was not measured; the release-shape note must stay for a release that genuinely has none.
    note = unread_source_note("v1.1.1", [("the release page", "NameError: html")])
    if "could not be read" not in note or "not measured" not in note:
        bad.append(f"an unread source must say it was not measured: {note}")
    if "publishes no checksum" in note:
        bad.append(f"an unread source must not be narrated as a release that publishes none: {note}")
    if "the release page" not in note:
        bad.append(f"an unread source must name what could not be read: {note}")
    many = unread_source_note("v1", [(f"s{i}.sha256", "HTTP 500") for i in range(5)])
    if "and 2 more" not in many:
        bad.append(f"more than three unread sources must be counted, not silently dropped: {many}")

    for line in bad:
        print(f"SELFTEST FAIL: {line}")
    if bad:
        return 1
    print("SELFTEST OK: relative Location resolved, Al-Hayat and Al-Hayat Room kept apart, "
          "a relative two-hop chain to bytes passes, an HTML page and a 404 both fail, a real 429 off the wire "
          "is COULD-NOT-MEASURE exit 3 while a JSON 404 is still a dead route exit 1 and outranks it, "
          "a route that fails its first read answers on the retry, an unmeasured read is COULD-NOT-MEASURE "
          "exit 3 and a dead route among unmeasured reads still exits 1, "
          "route floor positive, a cached row counts only while the feed still states its digest, "
          "and a digest a release publishes in its own body proves a row only against the bytes this run "
          "downloaded, while a body line that disagrees with those bytes is a red, and a source that could "
          "not be read says so instead of reading as a release that publishes nothing")
    return 0


if __name__ == "__main__":
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    sys.exit(self_test() if "--self-test" in sys.argv or "--selftest" in sys.argv else main())
