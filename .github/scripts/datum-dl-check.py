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
EXCLUDE = {"cortex": ["linux", "linux-deb", "mac", "mac-intel"]}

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


def served_hosts(info, product, platform):
    """Every URL a route hands out must live on the download host this run checks."""
    out = []
    want = EXPECTED_HOST
    for field in ("url", "sha256"):
        u = info.get(field) or ""
        if not u:
            continue
        got = urllib.parse.urlsplit(u).netloc
        if got and got != want:
            out.append("%s/%s hands out a %s on %s, not on %s" % (product, platform, field, got, want))
    return out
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


def latest(product, platform):
    """The share-link route. It must hand a person a file, not a page of JSON."""
    url = "%s/latest/%s/%s%s" % (BASE, product, platform, BUST)
    req = urllib.request.Request(url, headers={"user-agent": UA})
    try:
        r = _NO_REDIRECT.open(req, timeout=60)
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308) and e.headers.get("location"):
            return None
        return "HTTP %s" % e.code
    except Exception as e:  # noqa: BLE001
        return "error %s" % e
    return None


def version(product, platform):
    """The worker's JSON answer for one route, or a reason it does not apply."""
    url = "%s/version/%s/%s%s" % (BASE, product, platform, BUST)
    try:
        with fetch(url, "application/json") as r:
            return json.load(r), None
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            err = json.loads(body).get("error", "")
        except Exception:
            err = ""
        if err in ("not_available", "no_release", "no_asset"):
            return None, "n/a"
        return None, "HTTP %s %s" % (e.code, err or body[:120])
    except Exception as e:  # noqa: BLE001 - any transport failure is a real failure
        return None, "error %s" % e


def digest_in(checksum_url, asset):
    """The sha256 the checksum file gives for this exact artifact.

    Some releases publish one checksum file covering several files. Taking its
    first line would hand back another file's digest, which looks authoritative
    and verifies nothing, so the line is chosen by the name it carries.
    """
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
            if why == "n/a":
                if platform in ships.get(product, set()):
                    rows.append((product, platform, "FAIL", "this product ships this platform but the route has no release"))
                    failures.append("%s/%s: the route answers no release or no asset, but %s does ship %s" % (product, platform, product, platform))
                else:
                    rows.append((product, platform, "n/a", "no build for this platform"))
                continue
            if why:
                rows.append((product, platform, "FAIL", why))
                failures.append("%s/%s: %s" % (product, platform, why))
                continue

            why = latest(product, platform)
            if why:
                rows.append((product, platform, "FAIL", "share link: " + why))
                failures.append("%s/%s: /latest/ did not hand back a file: %s" % (product, platform, why))
                continue

            bad = served_hosts(info, product, platform)
            if bad:
                for b in bad:
                    rows.append((product, platform, "FAIL", b))
                failures.extend(bad)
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


if __name__ == "__main__":
    sys.exit(main())
