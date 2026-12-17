#!/usr/bin/env python3
"""What this tag family requires before it may become public: one line, "together|alone" then its platforms.

Read from products.json, because whether a product's platforms ship together is a fact about the product and
not about a workflow. A family the file does not declare prints "undeclared" and the caller refuses: a missing
declaration is not a licence to guess.
"""
import json
import sys

products, family = sys.argv[1], sys.argv[2]
d = json.load(open(products, encoding="utf-8"))
mode = d.get("publish_mode", {})
alone = family in (mode.get("alone") or [])
e = d.get("release_platforms", {}).get(family)
if e is None:
    print("undeclared")
    sys.exit(0)
if isinstance(e, dict):
    e = e.get("platforms")
print(("alone" if alone else "together") + " " + " ".join(e or []))
