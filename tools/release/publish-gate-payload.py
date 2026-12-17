#!/usr/bin/env python3
"""Is this web payload installable as shipped?

Prints "ok ..." when it is and a plain sentence when it is not; the caller decides what a refusal means.
Two things are asserted, because either one alone lets through a zip that no static host can serve: the
entry page at the root, and the version.json at the root that says what the tree is.
"""
import json
import sys
import zipfile

path, version, product, build = (sys.argv[1:5] + ["", "", "", ""])[:4]

try:
    z = zipfile.ZipFile(path)
except Exception as exc:  # noqa: BLE001 - the message is the point
    print(f"the zip cannot be opened ({exc})")
    sys.exit(0)
names = set(z.namelist())

if "index.html" not in names:
    where = " (it is at public/index.html)" if "public/index.html" in names else ""
    print(f"index.html is not at the zip's root, so nothing can be served from it{where}")
    sys.exit(0)
if "version.json" not in names:
    where = " (it is at public/version.json)" if "public/version.json" in names else ""
    print(f"version.json is not at the zip's root, so the payload cannot say what it is{where}")
    sys.exit(0)
try:
    v = json.loads(z.read("version.json"))
except Exception as exc:  # noqa: BLE001
    print(f"version.json does not parse ({exc})")
    sys.exit(0)
if str(v.get("version")) != version:
    print(f"version.json says version {v.get('version')}, the release publishes {version}")
    sys.exit(0)
if product and str(v.get("product")) != product:
    print(f"version.json says product {v.get('product')}, the release is {product}")
    sys.exit(0)
if build and str(v.get("build")) != build:
    print(f"version.json says build {v.get('build')}, its own identity file says {build}")
    sys.exit(0)
print("ok " + json.dumps({k: v.get(k) for k in ("product", "build", "version")}))
