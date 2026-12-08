#!/usr/bin/env python3
"""Read a product's web build id out of a sw.js, using the regex products.json declares.

Used by the release chain so the build id is read from the file that carries it - the repo tree or the
live site - rather than typed into a workflow. A build id that does not match is a failure, never a
blank string: an unmeasured build and a build id must not look the same.

  build-id.py lucid https://lucid-aethon.pages.dev/sw.js
  build-id.py prism prism/desk-src/app/sw.js
"""
import json, os, re, sys, urllib.request

if len(sys.argv) != 3:
    sys.exit("usage: build-id.py <product> <url-or-path>")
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
