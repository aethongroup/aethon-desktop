#!/usr/bin/env python3
"""Alarm on the datum-dl download routes.

For every product and platform the worker knows about:
  * a route that has a release must return a checksum link, not null
  * the checksum it serves must agree with the digest GitHub holds for that artifact
  * once per run, one route is downloaded end to end and hashed, so at least one
    route per run proves the bytes, not just the paperwork

A route that answers "not_available" or "no_release" is reported as n/a: that
platform genuinely has no build for that product. Anything else that fails the
three checks above fails the run.
"""

import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = (os.environ.get("DATUM_DL_BASE") or os.environ.get("DL_WORKER_HOST") or "").rstrip("/")
if not BASE:
    sys.exit("COULD-NOT-RUN: neither DATUM_DL_BASE nor DL_WORKER_HOST is set - refusing to guess the Worker host")
REPO = os.environ.get("DATUM_DL_REPO", "aethongroup/aethon-desktop")
TOKEN = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""
PRODUCTS = ["prism", "forge", "cortex", "lucid", "eon", "sentrix", "almahdy"]
PLATFORMS = ["windows", "linux", "linux-deb", "mac", "mac-intel", "android", "web"]

# What each product ships is derived from the releases themselves: if any release of a product
# carries an asset for a platform, that platform ships and its route must resolve. Deriving it
# means the expectation cannot go stale, and a product that starts shipping something new is
# expected from its first tag.
#
# One override, because derivation cannot see it: LUCID names its Intel dmg LUCID-<version>.dmg
# with no architecture token, so the Intel mac route exists without an asset name to prove it.
OVERRIDES = {"lucid": ["mac-intel"]}

# And one exclusion, because derivation sees history rather than the current product: OMNIVERSE-era
# releases carry Linux and Mac builds under omniverse-* tags, but CORTEX ships Windows and Android
# and its worker mapping deliberately has no Linux or Mac route. If CORTEX ships Linux again, delete
# this line rather than widening it.
#
# `web` is in that list for a different reason, and it is the same shape as the comparison this lane
# fixed an hour earlier: an inference from a name that does not carry the distinction. CORTEX has six
# releases named cortex-payload-v<id>-web.zip, and ASSET_TESTS reads any .zip as a web build. Those are
# the payloads the desktop and APK wrappers pack, not a web package a person downloads - CORTEX's web
# version is the live site itself, which the desktop package mirrors at build time. The route says so
# in its own words ("cortex has no web build ... There is no separate web package to download, on
# purpose"), and a name pattern cannot tell a payload from a product. The route stays: it is the only
# place that states the fact, and a generic 404 would say less.
EXCLUDE = {"cortex": ["linux", "linux-deb", "mac", "mac-intel", "web"]}

ASSET_TESTS = {
    "windows": r"(Setup|x64).*\.exe$",
    "linux": r"\.AppImage$",
    "linux-deb": r"\.deb$",
    "mac": r"\.dmg$",
    "mac-intel": r"(x64|intel).*\.dmg$",
    "android": r"\.apk$",
    "web": r"\.zip$",
}


def all_releases():
    """Every release, paged with a cap so a huge feed cannot run away."""
    out = []
    for page in range(1, 9):
        url = "https://api.github.com/repos/%s/releases?per_page=100&page=%d" % (REPO, page)
        with fetch(url, "application/vnd.github+json") as r:
            batch = json.load(r)
        out.extend(batch)
        if len(batch) < 100:
            break
    return out


def shipped_platforms(releases):
    ships = {}
    for rel in releases:
        tag = (rel.get("tag_name") or "").lower()
        product = None
        for p in PRODUCTS:
            if tag.startswith(p + "-"):
                product = p
        if product is None and tag.startswith("omniverse-"):
            product = "cortex"
        if not product:
            continue
        names = [a.get("name") or "" for a in rel.get("assets", [])]
        for platform, pattern in ASSET_TESTS.items():
            if any(re.search(pattern, n, re.I) for n in names):
                ships.setdefault(product, set()).add(platform)
    for product, extra in OVERRIDES.items():
        ships.setdefault(product, set()).update(extra)
    for product, gone in EXCLUDE.items():
        ships.get(product, set()).difference_update(gone)
    return ships


UA = "datum-dl-check/1.0"

# The route can be right while the host underneath it is dead: that is exactly what happened when the
# worker moved to aethon-dl and every checker kept asking datum-dl, which had been deleted and answers
# 404. So the host is asserted twice - once that it answers at all, and once that the URLs the worker
# hands out are on that same host rather than on some other name.
EXPECTED_HOST = (os.environ.get("DATUM_DL_HOST") or urllib.parse.urlsplit(BASE).hostname or "").strip().lower()


def host_gate():
    """This run checks the host users are handed, and that host answers. Returns failures."""
    out = []
    got = urllib.parse.urlsplit(BASE).netloc.lower()
    if got != EXPECTED_HOST:
        # The failure this exists for: a route can answer perfectly while the host underneath it is not
        # the one the apps and the sites point at. Naming the canonical host here means a run aimed at
        # any other name - the deleted datum-dl, a preview worker, a typo - fails instead of passing.
        out.append("this run checks %s, but the download host is %s" % (got, EXPECTED_HOST))
        return out
    probe = "%s/version/prism/windows" % BASE
    try:
        with fetch(probe, "application/json") as r:
            body = r.read().decode("utf-8", "replace")
        j = json.loads(body)
        if not j.get("version"):
            out.append("the download host %s answered without a version: %s" % (BASE, body[:120]))
        else:
            print("host gate: %s answers, prism/windows is %s" % (BASE, j.get("version")))
    except urllib.error.HTTPError as e:
        out.append("the download host %s does not answer: HTTP %s %s" % (BASE, e.code, e.read().decode("utf-8", "replace")[:120]))
    except Exception as e:  # noqa: BLE001 - a host that cannot be reached is the failure being watched for
        out.append("the download host %s cannot be reached: %s" % (BASE, e))
    return out


# The old hostname still answers. That is worse than a dead one in one way: an app built before the move
# asks datum-dl and gets a plausible answer, so nobody notices the two hosts can disagree about what the
# newest build is. This prints the disagreement on every run; it is a note rather than a failure because
# the legacy host is not this product's to take down.
LEGACY_HOSTS = [h.strip().lower() for h in os.environ.get("DATUM_DL_LEGACY_HOSTS", "datum-dl.aethongroup.workers.dev").split(",") if h.strip()]


def cross_host_notes():
    notes = []
    for legacy in LEGACY_HOSTS:
        if legacy == EXPECTED_HOST:
            continue
        try:
            with fetch("https://%s/version/prism/windows" % legacy, "application/json") as r:
                j = json.load(r)
        except Exception as e:  # noqa: BLE001 - a dead legacy host is the expected, fine state
            notes.append("legacy host %s does not answer (%s), which is the expected state" % (legacy, e))
            continue
        with fetch("%s/version/prism/windows" % BASE, "application/json") as r:
            mine = json.load(r)
        if (j.get("version") or "") != (mine.get("version") or ""):
            notes.append("legacy host %s answers prism/windows %s while %s answers %s - an old install asking the old name is offered a different build" % (legacy, j.get("version"), EXPECTED_HOST, mine.get("version")))
        else:
            notes.append("legacy host %s still answers and agrees on prism/windows %s" % (legacy, j.get("version")))
    return notes


# Two rules, because there are two audiences, and on 2026-12-12 the single rule here called all
# seventy-three rows wrong for obeying the other one.
#
#   RULE A - a person taps it. /latest is the share link behind every "download" a visitor is handed,
#   and what it redirects to is where that person's browser goes. It must be our own host. A raw
#   github.com URL in front of a person is not allowed at any price, and the price was argued: sending
#   the download through our /gh path costs a Worker request per download, and that is cheaper than
#   the rule.
#
#   RULE B - a client fetches it. /version is read by an updater that takes the url as an address and
#   never shows it to anybody. There the GitHub release asset is allowed on purpose: /gh streams the
#   whole file through this Worker, so one in-app update of an 87 MB desktop build was 87 MB of traffic
#   on the path that runs with nobody awake. What this rule asserts is not which host the address
#   names, but that it is a release asset path and that it resolves and supports ranges.
#
# Written here rather than only in a commit, because "deliberate" recorded in a commit is
# indistinguishable from "stale" six weeks later - which is exactly what happened to the single rule
# this replaces.
PERSON_FORBIDDEN_HOSTS = ("github.com", "www.github.com", "githubusercontent.com", "objects.githubusercontent.com")
GITHUB_ASSET = re.compile(r"^https://(www\.)?github\.com/[^/]+/[^/]+/releases/download/[^/]+/[^/]+$")


def person_url_rule(location, label, base=None, expected_asset=None):
    """Rule A: None when a person is being sent to a file we can vouch for, a reason when they are not.

    CONTRACT DECIDED 2026-12-14 (main, 09:16): datum-dl is a router, not a file host. The route must
    leave datum-dl, land on the release asset the feed names for that product and platform, and that
    asset must exist. It must NOT be required to serve the bytes itself: proxying 100 MB installers
    through the Worker is what produced the 429s, and moving the bytes back onto our host to satisfy a
    check written before that decision would be the tail wagging the dog.

    So a Location is allowed when it is either our own /gh door on the router (the shape the router
    answers with) or exactly the asset URL the feed names for this pair (`expected_asset`). A raw
    github.com URL that is NOT the feed's asset stays a failure: that is a person being handed a
    different file than the one we publish.

    A Location may be relative - `/gh/...` - and a relative one is resolved against the request it
    answers, so it points at the host that was asked. Judging it without resolving it reads an empty
    host and calls a correct redirect a broken one: on 2026-12-12 all 42 routes failed with
    "hands a person , which is not the download host" because the router started answering with a
    relative /gh path, which is legal, correct, and was being read as nothing at all.
    """
    if not location:
        return "%s answered a redirect with no location, so there is nowhere for a person to go" % label
    if base:
        location = urllib.parse.urljoin(base, location)
    if expected_asset and location.split("?")[0] == expected_asset.split("?")[0]:
        return None
    parts = urllib.parse.urlsplit(location)
    netloc = (parts.netloc or "").lower()
    if netloc in PERSON_FORBIDDEN_HOSTS:
        if expected_asset:
            return ("%s hands a person %s, which is a github.com URL but not the asset the feed names "
                    "for this row (%s)" % (label, location, expected_asset))
        return "%s hands a person a raw %s URL: %s" % (label, netloc, location)
    if netloc != EXPECTED_HOST:
        return "%s hands a person %s, which is not the download host %s" % (label, netloc, EXPECTED_HOST)
    # /gh is the door and /dl is the route onto the release asset; both are file routes on our host.
    # Since 2026-12-14 /latest answers /dl/<product>/<os>, which then answers the asset, so a rule that
    # accepted only /gh would call every correct share link broken.
    if not (parts.path.startswith("/gh/") or parts.path.startswith("/dl/")):
        return "%s hands a person %s, which is not a file route on %s" % (label, location, EXPECTED_HOST)
    return None


def client_url_rule(u, label, field, base=None):
    """Rule B: None when an updater's address is one this fleet may hand out, a reason when it is not.

    Resolved against the request like rule A: a /version answer may carry a relative path (`/sha256/...`)
    and a relative one points at the host that answered, so judging it unresolved reads an empty host.
    """
    if base and u and not urllib.parse.urlsplit(u).netloc:
        u = urllib.parse.urljoin(base, u)
    parts = urllib.parse.urlsplit(u)
    netloc = (parts.netloc or "").lower()
    if netloc == EXPECTED_HOST:
        return None
    if netloc in PERSON_FORBIDDEN_HOSTS:
        if not GITHUB_ASSET.match(u):
            return "%s names %s, which is on %s but is not a release asset path" % (label, field, netloc)
        return None
    return "%s names %s on %s, which is neither our host nor a GitHub release asset" % (label, field, netloc)


def served_hosts(info, product, platform, base=None):
    """Rule B, applied to every URL in a /version answer."""
    out = []
    for field in ("url", "sha256"):
        u = info.get(field) or ""
        if not u:
            continue
        # /version answers with the digest itself in `sha256`, not only with a link to it. A 64-character
        # hex digest is not an address and has no host to judge; it is compared with the release's own
        # digest further down.
        if field == "sha256" and re.fullmatch(r"[0-9a-fA-F]{64}", u):
            continue
        why = client_url_rule(u, "%s/%s" % (product, platform), field, base)
        if why:
            out.append(why)
    return out


def asset_size(u):
    """The size the address actually serves, from a HEAD, following redirects.

    Rule A now allows a person to be handed the release asset itself, and the property that matters
    about that address is not its host: it is that it is the file the feed names. A HEAD gives the size
    without pulling 100 MB through anyone's host - the full download this replaced proved the same
    thing at the cost of a whole installer per run.
    """
    req = urllib.request.Request(u, headers={"user-agent": UA}, method="HEAD")
    try:
        r = urllib.request.urlopen(req, timeout=60)
    except Exception as e:  # noqa: BLE001 - an address that will not answer is the finding
        return None, "does not answer a HEAD: %s" % e
    try:
        length = r.headers.get("content-length")
        final = r.geturl()
    finally:
        r.close()
    if not length:
        return None, "answered a HEAD with no content-length, so its size was not stated"
    try:
        return int(length), None
    except ValueError:
        return None, "answered a HEAD with content-length %r, which is not a number" % length


def supports_ranges(u):
    """Does the address a client is given actually serve bytes, and serve them in ranges?

    Rule B allows a GitHub release asset, and the property that matters about one is not its host: it
    is that a download resumes. A range request that answers 206 with bytes is the proof; a redirect to
    a login page or a 404 is what this catches. Called on one row per product, so a run makes a bounded
    number of these requests rather than seventy-three.
    """
    req = urllib.request.Request(u, headers={"user-agent": UA, "range": "bytes=0-1023"})
    try:
        r = urllib.request.urlopen(req, timeout=60)
    except Exception as e:  # noqa: BLE001 - an address that will not serve bytes is the finding
        return "does not serve bytes: %s" % e
    code = getattr(r, "status", None) or r.getcode()
    chunk = r.read(1024)
    r.close()
    if code != 206:
        return "answered %s to a range request, so a download cannot resume" % code
    if not chunk:
        return "answered 206 with an empty body"
    return None
# Busting the worker's ten-minute release cache costs three GitHub calls per route, so it is opt-in:
# use it right after a release or a worker change, not on every scheduled run.
REFRESH = os.environ.get("DATUM_DL_REFRESH") == "1"
BUST = "?refresh=1" if REFRESH else ""


def fetch(url, accept=None):
    req = urllib.request.Request(url, headers={"user-agent": UA})
    if accept:
        req.add_header("accept", accept)
    if TOKEN and url.startswith("https://api.github.com/"):
        req.add_header("authorization", "Bearer " + TOKEN)
    return urllib.request.urlopen(req, timeout=90)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


_NO_REDIRECT = urllib.request.build_opener(_NoRedirect)


def latest(product, platform, expected_asset=None):
    """The share-link route. It must hand a person a file, not a page of JSON.

    `expected_asset` is the address the feed names for this row; it is the one destination rule A
    allows off our own host."""
    url = "%s/latest/%s/%s%s" % (BASE, product, platform, BUST)
    req = urllib.request.Request(url, headers={"user-agent": UA})
    try:
        r = _NO_REDIRECT.open(req, timeout=60)
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308) and e.headers.get("location"):
            return person_url_rule(e.headers.get("location"), "/latest/%s/%s" % (product, platform), url, expected_asset)
        return "HTTP %s" % e.code
    except Exception as e:  # noqa: BLE001
        return "error %s" % e
    return None


def unavailable_reason(doc):
    """The reason a /version document states for not offering this platform, or None if it offers one.

    Since 2026-12-14 the mirror answers a withheld row with a document - state, available:false and an
    unavailable object carrying a code and a message - rather than a 404. That is the same "explicit
    answer with a reason" the Worker's not_available case is treated as: a correct answer about a
    platform that does not exist, which a checker must not call a defect. Read as a build row it looks
    like a row with no tag, no file and no checksum, and the alarm said exactly that about all six
    almahdy platforms.
    """
    if not isinstance(doc, dict):
        return None
    if doc.get("available") is False:
        un = doc.get("unavailable") or {}
        said = str(un.get("message") or un.get("reason") or "").strip()
        code = str(un.get("code") or un.get("status") or "").strip()
        return "n/a: " + (said or code or "not offered for this platform")
    return None


def version(product, platform):
    """The worker's JSON answer for one route, or a reason it does not apply."""
    url = "%s/version/%s/%s%s" % (BASE, product, platform, BUST)
    try:
        with fetch(url, "application/json") as r:
            doc = json.load(r)
            why = unavailable_reason(doc)
            return (None, why) if why else (doc, None)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            err = json.loads(body).get("error", "")
        except Exception:
            err = ""
        if err in ("not_available", "no_release", "no_asset"):
            # An explicit answer with a reason is a pass, and the reason is worth carrying: the route
            # said what it does not have and why ("cortex has no web build ... There is no separate web
            # package to download, on purpose"), which is more than a generic 404 says and more than the
            # word "n/a" repeats. A checker that calls that a defect is calling a correct answer wrong.
            try:
                said = str(json.loads(body).get("message", "") or "")
            except Exception:
                said = ""
            return None, ("n/a: " + said) if said else "n/a"
        return None, "HTTP %s %s" % (e.code, err or body[:120])
    except Exception as e:  # noqa: BLE001 - any transport failure is a real failure
        return None, "error %s" % e


def digest_in(checksum_url, asset):
    """The sha256 the checksum file gives for this exact artifact, or the digest the answer carries.

    /version answers with the digest itself in `sha256` now, so the value may be either an address or
    the 64 hex characters. Both are answers to the same question and neither is a missing value.

    Some releases publish one checksum file covering several files. Taking its
    first line would hand back another file's digest, which looks authoritative
    and verifies nothing, so the line is chosen by the name it carries.
    """
    if checksum_url and re.fullmatch(r"[0-9a-fA-F]{64}", checksum_url):
        return checksum_url.lower(), None
    # A checksum link that 404s is a finding to report, not a crash: an unhandled HTTPError here took
    # the whole run down with a traceback and told the reader nothing about which route was at fault.
    try:
        with fetch(checksum_url) as r:
            text = r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return None, "the checksum link answers HTTP %s" % e.code
    except Exception as e:  # noqa: BLE001
        return None, "the checksum link could not be read: %s" % e
    entries = []
    for line in text.splitlines():
        parts = line.strip().split(None, 1)
        if len(parts) < 2:
            continue
        digest, name = parts[0].lower(), parts[1].strip().lstrip("*").strip()
        if len(digest) == 64 and all(c in "0123456789abcdef" for c in digest):
            entries.append((digest, name))
    for digest, name in entries:
        if os.path.basename(name).lower() == os.path.basename(asset).lower():
            return digest, None
    if len(entries) == 1 and not entries[0][1]:
        return entries[0][0], None
    if len(entries) == 1:
        return entries[0][0], None
    return None, "checksum file has no line for %s (%d lines)" % (asset, len(entries))


def github_digest(tag, asset_name):
    """The digest GitHub holds for the artifact the route serves."""
    url = "https://api.github.com/repos/%s/releases/tags/%s" % (REPO, urllib.parse.quote(tag))
    try:
        with fetch(url, "application/vnd.github+json") as r:
            rel = json.load(r)
    except Exception as e:  # noqa: BLE001
        return None, "release lookup failed: %s" % e
    for a in rel.get("assets", []):
        if a.get("name") == asset_name:
            d = a.get("digest") or ""
            if d.startswith("sha256:"):
                return d.split(":", 1)[1].lower(), None
            return None, "GitHub holds no digest for %s" % asset_name
    return None, "asset %s not in release %s" % (asset_name, tag)


def hash_download(url):
    """The bytes the route serves, and their hash, and the first bytes of what it served.

    The head is kept so a failure can say what arrived instead of only that it did not match: a route
    that answers a JSON error body with a 200 hands back a file that is not an installer, and "hash
    mismatch" describes that as the wrong problem entirely.
    """
    h = hashlib.sha256()
    size = 0
    head = b""
    with fetch(url) as r:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            if len(head) < 400:
                head += chunk[:400 - len(head)]
            size += len(chunk)
            h.update(chunk)
    return h.hexdigest(), size, head


def main():
    rows = []
    range_checked = set()  # one row per product gets the range test, so the requests stay bounded
    failures = []
    checked = []  # routes that carry a release and a checksum, for the byte check

    failures.extend(host_gate())

    try:
        ships = shipped_platforms(all_releases())
    except Exception as e:  # noqa: BLE001 - without the list nothing can be judged
        # A refused or missing credential is not a product failure. Run 48731264498 reported "HTTP Error 403:
        # Forbidden" here and exited 1, which reads downstream as a broken download when nothing about a
        # download was measured. Exit 3 says the check could not run, and names the reason.
        text = str(e)
        code = getattr(e, "code", None)
        if code in (401, 403) or "403" in text or "401" in text:
            print("COULD-NOT-RUN: the release list read was refused (%s)." % text)
            print("  The list lives in a private repo and this workflow's own GITHUB_TOKEN cannot see it;")
            print("  nothing about a download route was measured, so this is not a red on any product.")
            return 3
        print("could not read the release list to derive what each product ships: %s" % e)
        return 1
    print("derived platforms per product: " + ", ".join("%s=%s" % (p, "/".join(sorted(ships.get(p, [])))) for p in PRODUCTS))

    for product in PRODUCTS:
        for platform in PLATFORMS:
            info, why = version(product, platform)
            if why and why.startswith("n/a"):
                if platform in ships.get(product, set()):
                    rows.append((product, platform, "FAIL", "this product ships this platform but the route has no release"))
                    failures.append("%s/%s: the route answers no release or no asset, but %s does ship %s" % (product, platform, product, platform))
                else:
                    said = why.split(": ", 1)[1] if ": " in why else ""
                    rows.append((product, platform, "n/a", said or "no build for this platform"))
                continue
            if why:
                rows.append((product, platform, "FAIL", why))
                failures.append("%s/%s: %s" % (product, platform, why))
                continue

            why = latest(product, platform, info.get("url"))
            if why:
                rows.append((product, platform, "FAIL", "share link: " + why))
                failures.append("%s/%s: /latest/ did not hand back a file: %s" % (product, platform, why))
                continue

            bad = served_hosts(info, product, platform, "%s/version/%s/%s" % (BASE, product, platform))
            if bad:
                for b in bad:
                    rows.append((product, platform, "FAIL", b))
                failures.extend(bad)
                continue

            # Rule B allows the GitHub release asset, so the property that matters about the address a
            # client is given is that it serves bytes and serves them in ranges. One row per product.
            if product not in range_checked and info.get("url"):
                range_checked.add(product)
                why_range = supports_ranges(info["url"])
                if why_range:
                    rows.append((product, platform, "FAIL", "the address a client is given " + why_range))
                    failures.append("%s/%s: the url /version names %s" % (product, platform, why_range))
                    continue
                # The size the address serves, against the size the feed states for this row: a HEAD is
                # enough to prove it is the file the feed names, and it costs no bytes. A route that
                # answers 302 to a page, or to a different build, passes a status check and fails this.
                want_size = info.get("size")
                got_size, why_size = asset_size(info["url"])
                if why_size:
                    rows.append((product, platform, "FAIL", "the address a client is given " + why_size))
                    failures.append("%s/%s: the url /version names %s" % (product, platform, why_size))
                    continue
                if want_size and got_size != int(want_size):
                    rows.append((product, platform, "FAIL", "serves %s bytes and the feed states %s" % (got_size, want_size)))
                    failures.append("%s/%s: the address serves %s bytes and the feed states %s for %s - one of the two is not the file a person is promised" % (product, platform, got_size, want_size, info.get("file") or "this row"))
                    continue

            tag = info.get("tag") or "?"
            asset = info.get("file") or "?"
            sha_url = info.get("sha256")
            if not sha_url:
                rows.append((product, platform, "FAIL", "%s has no checksum asset" % tag))
                failures.append("%s/%s: %s serves %s with no checksum" % (product, platform, tag, asset))
                continue

            served, why = digest_in(sha_url, asset)
            if why:
                rows.append((product, platform, "FAIL", why))
                failures.append("%s/%s: %s" % (product, platform, why))
                continue

            gh, why = github_digest(tag, asset)
            if why:
                rows.append((product, platform, "warn", why))
            elif gh != served:
                rows.append((product, platform, "FAIL", "served %s, GitHub holds %s" % (served[:12], gh[:12])))
                failures.append("%s/%s: checksum disagrees with GitHub for %s" % (product, platform, asset))
                continue
            else:
                rows.append((product, platform, "ok", "%s %s" % (tag, served[:12])))

            checked.append((product, platform, tag, asset, served, info.get("url")))

    # One route per run is downloaded and hashed: the paperwork check above proves
    # the checksum file matches GitHub's digest, this proves the bytes do.
    byte_row = None
    if checked:
        pick = checked[(int(os.environ.get("DATUM_DL_ROTATION", "0")) or 0) % len(checked)]
        product, platform, tag, asset, served, file_url = pick
        try:
            got, size, head = hash_download(file_url)
        except Exception as e:  # noqa: BLE001
            failures.append("%s/%s: download failed: %s" % (product, platform, e))
            byte_row = (product, platform, "FAIL", "download failed")
        else:
            if got == served:
                byte_row = (product, platform, "ok", "%d bytes, sha256 %s" % (size, got[:12]))
            else:
                # Name what arrived. A JSON error body saved as an installer is the failure mode that
                # reads as "failed opening zip: Invalid file" at the consumer, which is the wrong problem.
                text = head.decode("utf-8", "replace").strip()
                if text.startswith("{") and "error" in text:
                    try:
                        err = json.loads(text).get("error", "")
                    except Exception:  # noqa: BLE001 - a truncated body still names itself below
                        err = ""
                    failures.append("%s/%s: the route served a JSON error body, not the artifact%s (hash %s, checksum says %s)" % (
                        product, platform, (" (%s)" % err) if err else "", got[:12], served[:12]))
                    byte_row = (product, platform, "FAIL", "served a JSON error body%s, not the file" % ((" (%s)" % err) if err else ""))
                else:
                    failures.append("%s/%s: downloaded bytes hash %s, checksum says %s" % (product, platform, got, served))
                    byte_row = (product, platform, "FAIL", "bytes do not match the checksum")

    width = max(len(p) for p in PRODUCTS) + 2
    print("%-*s %-10s %-5s %s" % (width, "product", "platform", "state", "detail"))
    for product, platform, state, detail in rows:
        print("%-*s %-10s %-5s %s" % (width, product, platform, state, detail))
    if byte_row:
        print("\nbyte check: %s/%s %s - %s" % (byte_row[0], byte_row[1], byte_row[2], byte_row[3]))
    for note in cross_host_notes():
        print("\ncross-host: " + note)

    n_ok = sum(1 for r in rows if r[2] == "ok")
    n_na = sum(1 for r in rows if r[2] == "n/a")
    n_warn = sum(1 for r in rows if r[2] == "warn")
    print("\n%d routes ok, %d n/a, %d unverified, %d failing" % (n_ok, n_na, n_warn, len(failures)))

    if failures:
        print("\nFAILING ROUTES:")
        for f in failures:
            print("  - " + f)
        return 1
    return 0


# Both halves of the split, each with its own fixtures, because the failure this replaced was a rule
# that could only see one half: it called all seventy-three rows wrong for obeying the other. A rule
# whose fixtures only exercise the half it was written for is the same rule again.
def self_test():
    global EXPECTED_HOST
    # A fixture host, and it is not the real one on purpose: the real host is written once, in the
    # DL_WORKER_HOST variable, and a literal of it here is a second place for it to drift out of step -
    # the shape this lane spent the night fixing in the routes, arriving in the check that guards them.
    # A fixture only has to be a host this file can build a URL on.
    expected = "router.invalid"
    saved, EXPECTED_HOST = EXPECTED_HOST, expected
    ours = "https://%s/gh/aethongroup/aethon-desktop/lucid-desktop-v1.10.18/LUCID.Setup.1.10.18.exe" % expected
    gh_asset = "https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.18/LUCID.Setup.1.10.18.exe"
    cases = [
        # rule A: what a person taps
        # Changed 2026-12-14: datum-dl is a router, not a file host, so the asset the feed names IS a
        # correct destination. A github.com URL that is not that asset is still a failure - that is a
        # person handed a different file than the one we publish.
        ("A1 a person is sent to the asset the feed names", person_url_rule(gh_asset, "/latest/lucid/windows", None, gh_asset), True),
        ("A1b a person is sent to a github asset that is NOT the feed's", person_url_rule(gh_asset.replace("lucid-desktop-v1.10.18", "lucid-desktop-v1.10.17"), "/latest/lucid/windows", None, gh_asset), False),
        ("A1c a person is sent to github.com with no expected asset to judge it against", person_url_rule(gh_asset, "/latest/lucid/windows"), False),
        ("A2 a person is sent to our own /gh path", person_url_rule(ours, "/latest/lucid/windows"), True),
        ("A3 a person is sent to some other host", person_url_rule("https://example.com/x.exe", "/latest/lucid/windows"), False),
        ("A4 a redirect with no location", person_url_rule(None, "/latest/lucid/windows"), False),
        ("A5 a person is sent to our host's root", person_url_rule("https://%s/version/lucid" % expected, "/latest/lucid/windows"), False),
        # A relative Location is what the router answers with now, and it points at the host that was
        # asked. Judged without resolving it, it reads as an empty host and fails every route at once.
        ("A6 a person is sent to a relative /gh path", person_url_rule("/gh/aethongroup/aethon-desktop/lucid-desktop-v1.10.18/LUCID.Setup.1.10.18.exe", "/latest/lucid/windows", "https://%s/latest/lucid/windows" % expected), True),
        ("A7 a relative path that is not /gh", person_url_rule("/version/lucid", "/latest/lucid/windows", "https://%s/latest/lucid/windows" % expected), False),
        ("A8 a relative /dl path, which is what /latest answers now", person_url_rule("/dl/lucid/windows", "/latest/lucid/windows", "https://%s/latest/lucid/windows" % expected), True),
        # rule B: what a client fetches
        ("B1 a client is given the GitHub release asset", client_url_rule(gh_asset, "lucid/windows", "url"), True),
        ("B2 a client is given a github page, not an asset", client_url_rule("https://github.com/aethongroup/aethon-desktop/blob/main/x.exe", "lucid/windows", "url"), False),
        ("B3 a client is given our own /gh path", client_url_rule(ours, "lucid/windows", "url"), True),
        ("B4 a client is given some other host", client_url_rule("https://example.com/x.exe", "lucid/windows", "url"), False),
        ("B5 a client is given a relative /sha256 path", client_url_rule("/sha256/lucid/windows", "lucid/windows", "sha256", "https://%s/version/lucid/windows" % expected), True),
        # A withheld row is an answer with a reason, not a build with missing fields.
        ("C1 a withheld document names its reason", unavailable_reason({"available": False, "unavailable": {"code": "android_only", "message": "almahdy ships Android only"}}), False),
        ("C2 a build row is not withheld", unavailable_reason({"available": True, "version": "1.0.0"}), True),
    ]
    bad = 0
    for label, why, should_pass in cases:
        passed = why is None
        ok = passed == should_pass
        print(("ok   " if ok else "FAIL ") + label + (" -> " + (why or "allowed") if why else " -> allowed"))
        if not ok:
            bad += 1
    EXPECTED_HOST = saved
    print("%d case(s), %d wrong" % (len(cases), bad))
    return 1 if bad else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
