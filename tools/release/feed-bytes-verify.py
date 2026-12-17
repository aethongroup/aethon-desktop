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


def st_ok(name, rc):
    print("PASS self-test: %s -> exit %d, and it said why" % (name, rc))


def st_bad(name, rc, want, out):
    print("SELF-TEST FAIL %s: exit %d, wanted %d" % (name, rc, want))
    print("\n".join("    " + l for l in out.splitlines()))


def self_test():
    """Every refusal, and the pass, exercised against a feed and a door this test writes itself.

    A fixture here is a local feed file and a local door file: the property being proved is the comparison,
    not the network, and a case that needed datum-dl.pages.dev would be a case that goes red when the site
    is down rather than when the check is wrong.
    """
    import contextlib
    import io
    import os
    import tempfile

    n = bad = 0

    def case(name, feed, want_rc, want_text):
        nonlocal n, bad
        d = tempfile.mkdtemp(prefix="feed-bytes-")
        fp = os.path.join(d, "feed.json")
        with open(fp, "w", encoding="utf-8") as fh:
            json.dump(feed(d) if callable(feed) else feed, fh)
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--feed", "file://" + fp, "--quiet"])
        out = buf.getvalue()
        n += 1
        if rc != want_rc or want_text not in out:
            bad += 1
            st_bad(name, rc, want_rc, out)
        else:
            st_ok(name, rc)

    def payload(d):
        """A door file and a row that describes it exactly."""
        f = os.path.join(d, "LUCID-1.0.apk")
        with open(f, "wb") as fh:
            fh.write(b"the bytes a person downloads")
        import hashlib as _h
        h = _h.sha256(b"the bytes a person downloads").hexdigest()
        return (f, len(b"the bytes a person downloads"), h)

    def feed_with(d, size_delta=0, sha=None, door=None):
        f, size, real = payload(d)
        return {"generated": "2026-12-16T00:00:00Z",
                "products": {"lucid": {"platforms": {"android": {
                    "state": "build", "door": door or ("file://" + f), "file": "LUCID-1.0.apk",
                    "size": size + size_delta, "sha256": sha or real}}}}}

    case("a row that serves exactly the bytes it states passes", feed_with, 0, "PASS: 1 row(s)")
    case("a row whose size is wrong is a disagreement, naming the row",
         lambda d: feed_with(d, size_delta=1), 1, "DISAGREES: lucid/android")
    case("a row whose sha256 is wrong is a disagreement",
         lambda d: feed_with(d, sha="0" * 64), 1, "DISAGREES: lucid/android")
    case("a door that does not serve is not a green",
         lambda d: feed_with(d, door="file:///nonexistent/door.apk"), 3, "NOT A GREEN")
    case("a feed with no stamp is could-not-run", {"products": {}}, 3, "without a stamp")
    if bad:
        print("SELF-TEST FAILED: %d of %d case(s) did not behave" % (bad, n))
        return 1
    print("SELF-TEST PASS: %d cases - a row that matches its door passes, a wrong size and a wrong sha256 each "
          "disagree by name, a door that does not serve is not a green, and a feed with no stamp is "
          "could-not-run" % n)
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--quiet", action="store_true")
    ap.add_argument("--feed", default=FEED, help="feed URL; a fixture can point this at a local file")
    a = ap.parse_args(argv)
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
    if "--self-test" in sys.argv[1:]:
        sys.exit(self_test())
    sys.exit(main())
