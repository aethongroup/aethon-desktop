#!/usr/bin/env python3
"""Fails when a download route serves a version that is not the newest tag for its product.

Checked: the Sentrix worker's /dl/versions (desktop, mac, android) and datum-dl's /version/sentrix
routes, each against the newest semver tag of that product found by tag name, never by position in
the release list. Add a product by adding a row to SENTRIX_ROWS or DATUM_ROWS.
"""
import json, os, re, sys, urllib.request

REPO = "aethongroup/aethon-desktop"
TOKEN = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""
SENTRIX = os.environ.get("SENTRIX_BASE", "https://sentrix.aethongroup.workers.dev").rstrip("/")
DATUM = os.environ.get("DATUM_DL_BASE", "https://datum-dl.aethongroup.workers.dev").rstrip("/")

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

bad = 0
def check(label, served, want):
    global bad
    ok = served == want
    print(("ok   " if ok else "FAIL ") + "%s serves %s, newest tag is %s" % (label, served, want))
    if not ok:
        bad += 1

v = get(SENTRIX + "/dl/versions")
for key, prefix in (("desk", "sentrix-v"), ("mac", "sentrix-mac-v"), ("android", "sentrix-android-v")):
    check("sentrix worker /dl/versions " + key, v.get(key), newest(prefix))
for os_name, prefix in (("windows", "sentrix-v"), ("linux", "sentrix-v"), ("android", "sentrix-android-v")):
    try:
        d = get("%s/version/sentrix/%s?refresh=1" % (DATUM, os_name))
        check("datum-dl /version/sentrix/" + os_name, d.get("version"), newest(prefix))
    except Exception as e:
        print("FAIL datum-dl /version/sentrix/%s: %s" % (os_name, e)); bad += 1
sys.exit(1 if bad else 0)
