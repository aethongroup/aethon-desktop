#!/usr/bin/env python3
"""Hash what the download doors actually serve against the feed row that names it.

Rebuilt 2026-12-16 after the sandbox reset destroyed /downloads/install-page-verify.py. The property it
holds is the one that matters to a person clicking a button: the bytes behind a row are the bytes the
row describes. A row that states a size and a digest and serves something else is worse than a row
with no digest at all, because the digest is what makes it look checked.

Reads versions.json (the feed), takes every row with state=build, a door and a digest, fetches the
door with redirects followed, and compares length and sha256 against the row. Prints the feed's own
stamp so a green can be dated, and one line per disagreement.

  --products a,b   only these products
  --limit N        stop after N rows (a smoke run)
  --quiet          print only findings and the stamp

Exit 0 every row agrees, 1 a row disagrees with what it serves, 3 the feed could not be read.
"""
import argparse
import hashlib
import json
import sys
import time
import urllib.request

FEED = "https://datum-dl.pages.dev/versions.json"


def get_feed(url=FEED):
    # A cache-buster on a file:// fixture path is a filename that does not exist, so it goes on http only.
    target = "%s?cb=%d" % (url, int(time.time())) if url.startswith("http") else url
    req = urllib.request.Request(target,
                                 headers={"User-Agent": "aethon-feed-bytes", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def digest(url):
    req = urllib.request.Request(url, headers={"User-Agent": "aethon-feed-bytes"})
    h = hashlib.sha256()
    n = 0
    with urllib.request.urlopen(req, timeout=120) as r:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            h.update(chunk)
            n += len(chunk)
    return n, h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--quiet", action="store_true")
    ap.add_argument("--feed", default=FEED, help="feed URL; a fixture can point this at a local file")
    a = ap.parse_args()
    only = {p.strip() for p in a.products.split(",") if p.strip()}
    try:
        feed = get_feed(a.feed)
    except Exception as e:
        print("COULD-NOT-RUN: the feed could not be read: %s" % e)
        return 3
    if not feed.get("generated"):
        print("COULD-NOT-RUN: the feed answered without a stamp")
        return 3
    print("feed generated %s" % feed["generated"])
    rows = []
    for prod, body in sorted((feed.get("products") or {}).items()):
        if only and prod not in only:
            continue
        for plat, row in sorted(((body or {}).get("platforms") or {}).items()):
            if not isinstance(row, dict) or row.get("state") != "build":
                continue
            if not row.get("door") or not row.get("sha256") or not row.get("size"):
                continue
            rows.append((prod, plat, row))
    if a.limit:
        rows = rows[:a.limit]
    bad, unreadable = [], []
    for prod, plat, row in rows:
        try:
            size, sha = digest(row["door"])
        except Exception as e:
            unreadable.append("%s/%s: the door did not serve: %s" % (prod, plat, e))
            continue
        if size != row["size"]:
            bad.append("%s/%s: serves %d bytes, the row states %d (%s)"
                       % (prod, plat, size, row["size"], row.get("file")))
        elif sha.lower() != (row.get("sha256") or "").lower():
            bad.append("%s/%s: serves sha256 %s, the row states %s (%s)"
                       % (prod, plat, sha[:16], (row.get("sha256") or "")[:16], row.get("file")))
        elif not a.quiet:
            print("  ok %-10s %-10s %-40s %d bytes %s" % (prod, plat, row.get("file"), size, sha[:16]))
    for u in unreadable:
        print("COULD-NOT-MEASURE: " + u)
    for b in bad:
        print("DISAGREES: " + b)
    if bad:
        print("FAIL: %d of %d row(s) serve something other than what they state" % (len(bad), len(rows)))
        return 1
    if unreadable:
        print("NOT A GREEN: %d of %d row(s) could not be read at all" % (len(unreadable), len(rows)))
        return 3
    print("PASS: %d row(s) serve the size and sha256 their row states (feed generated %s)"
          % (len(rows), feed["generated"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
