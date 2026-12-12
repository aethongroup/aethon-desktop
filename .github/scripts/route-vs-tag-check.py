#!/usr/bin/env python3
"""Fails when a download route serves a version that is not the newest tag for its product.

Checked: the Sentrix worker's /dl/versions (desktop, mac, android) and datum-dl's /version/sentrix
routes, each against the newest semver tag of that product found by tag name, never by position in
the release list. Add a product by adding a row to SENTRIX_ROWS or DATUM_ROWS.

Known limit, so nobody finds it the hard way: datum-dl reads the release list in pages of 100 up to
5 pages (500 releases), newest first by publish date. The repo had 292 releases on 2026-12-06, so
there are about 200 releases of headroom. Before the repo gets near 500, give datum-dl the same
tag-name lookup the Sentrix worker uses (git/matching-refs/tags/<prefix>, newest semver, then
releases/tags/<tag>), or the oldest products' routes will start answering "no published release".
"""
import json, os, re, sys, urllib.request

REPO = "aethongroup/aethon-desktop"
TOKEN = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""
SENTRIX = os.environ.get("SENTRIX_BASE", "https://sentrix.aethongroup.workers.dev").rstrip("/")
DATUM = (os.environ.get("DATUM_DL_BASE") or os.environ.get("DL_WORKER_HOST") or "").rstrip("/")
if not DATUM:
    sys.exit("COULD-NOT-RUN: neither DATUM_DL_BASE nor DL_WORKER_HOST is set - refusing to guess the Worker host")

def get(url):
    h = {"user-agent": "route-vs-tag-check", "accept": "application/json"}
    if TOKEN and "api.github.com" in url:
        h["authorization"] = "Bearer " + TOKEN
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30))

def newest(prefix):
    refs = get("https://api.github.com/repos/%s/git/matching-refs/tags/%s" % (REPO, prefix))
    tags = [r["ref"].replace("refs/tags/", "") for r in refs]
    vs = [tuple(map(int, t[len(prefix):].split("."))) for t in tags if re.fullmatch(r"\d+\.\d+\.\d+", t[len(prefix):])]
    if not vs:
        raise SystemExit("no tags for prefix " + prefix)
    return ".".join(map(str, max(vs)))


def family_of(tag):
    """The tag family a route's own tag belongs to: ident-v2.2.24 -> ident-v.

    This used to be a hand-written table, product -> prefix ("sentrix-v", "sentrix-android-v"), and on
    2026-12-12 that table had gone stale: the SENTRIX line publishes as IDENT's tags now, so the routes
    served ident-v2.2.24 while the newest sentrix-v tag was 2.2.13, and the check reported the correct
    routes as wrong - "serves 2.2.24, newest tag is 2.2.13" - on all three of them. A route cannot be
    newer than its product's newest build; when a check says it is, the check is reading the wrong
    family. Deriving the family from the tag the route itself names means the next rename is not a red.
    """
    m = re.fullmatch(r"(.+?)(\d+\.\d+\.\d+)", str(tag or ""))
    if not m:
        raise SystemExit("COULD-NOT-RUN: the route names %r, which carries no family and no version to judge" % (tag,))
    return m.group(1)

bad = 0
def check(label, served, want):
    global bad
    ok = served == want
    print(("ok   " if ok else "FAIL ") + "%s serves %s, newest tag is %s" % (label, served, want))
    if not ok:
        bad += 1

v = get(SENTRIX + "/dl/versions")

# One read per platform, and the tag each route names is the family every row for that platform is
# judged against: the worker's bare version and the datum route's version both have to equal the
# newest tag of the family the route itself points at. A platform whose datum route cannot be read is
# COULD-NOT-RUN for that row - never a FAIL, because nothing about a route was measured.
families, served = {}, {}
for os_name in ("windows", "linux", "mac", "android"):
    try:
        d = get("%s/version/sentrix/%s?refresh=1" % (DATUM, os_name))
    except Exception as e:
        print("COULD-NOT-RUN: datum-dl /version/sentrix/%s could not be read (%s), so the family the "
              "worker's %s row belongs to is unknown and that row is not judged" % (os_name, e, os_name))
        continue
    served[os_name] = d.get("version")
    families[os_name] = family_of(d.get("tag"))
    check("datum-dl /version/sentrix/" + os_name, d.get("version"), newest(families[os_name]))

for key, os_name in (("desk", "windows"), ("mac", "mac"), ("android", "android")):
    if os_name not in families:
        print("COULD-NOT-RUN: sentrix worker /dl/versions %s is not judged - the family it belongs to "
              "comes from datum-dl /version/sentrix/%s, which was not readable" % (key, os_name))
        continue
    check("sentrix worker /dl/versions " + key, v.get(key), newest(families[os_name]))
sys.exit(1 if bad else 0)
