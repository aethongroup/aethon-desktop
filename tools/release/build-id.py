#!/usr/bin/env python3
"""Read a product's web build id out of a sw.js, using the regex products.json declares.

Used by the release chain so the build id is read from the file that carries it - the repo tree or the
live site - rather than typed into a workflow. A build id that does not match is a failure, never a
blank string: an unmeasured build and a build id must not look the same.

  build-id.py lucid https://lucid-aethon.pages.dev/sw.js
  build-id.py prism prism/desk-src/app/sw.js
  build-id.py lucid --from-commit 404fa27f1c   (the derivation: v + the first 7 characters)
"""
import json, os, re, sys, urllib.request

if len(sys.argv) == 4 and sys.argv[2] == "--from-commit":
    # The build id is derived here and nowhere else. A number kept by hand beside the page drifts from
    # the page the first time someone edits it and forgets the number, and then every "same build"
    # check agrees with itself about two different pages. A commit cannot leave its own id alone.
    commit = sys.argv[3].strip().lower()
    if not re.fullmatch(r"[0-9a-f]{7,40}", commit):
        sys.exit("FAIL: not a commit sha: %r" % sys.argv[3])
    print("v" + commit[:7])
    sys.exit(0)
if len(sys.argv) != 3:
    sys.exit("usage: build-id.py <product> <url-or-path> | <product> --from-commit <sha>")
product, src = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
products = json.load(open(os.path.join(here, "products.json"), encoding="utf-8"))
if product not in products:
    sys.exit("FAIL: products.json has no %s entry" % product)
spec = products[product]["web"]["build"]
try:
    if src.startswith("http"):
        # Cloudflare answers a bare urllib user agent with 403 on these sites, so ask as a browser.
        req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) aethon-release-chain/1.0"})
        text = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")
    else:
        text = open(src, encoding="utf-8", errors="replace").read()
except Exception as e:
    sys.exit("FAIL: could not read %s: %s" % (src, e))
m = re.search(spec["regex"], text)
if not m:
    sys.exit("FAIL: %s does not match the %s regex in %s" % (src, spec["file"], spec["regex"]))
print(m.group(1))
