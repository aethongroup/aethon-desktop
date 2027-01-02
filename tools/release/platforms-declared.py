#!/usr/bin/env python3
"""Which platforms a TAG FAMILY's product declares, for the sentence a cut concludes with.

One line, "<product> <platform>...", read from tools/release/platforms.policy.json - the file that says which
platforms each product ships on and nothing about versions, splits or reasons.

WHY THE FAMILY HAS TO BE MAPPED TO A PRODUCT. products.json declares platforms per tag family, because a family is
what a release carries; platforms.policy.json declares them per product, because a product is what a person installs.
The number that lags is the product's (lucid was 1.10.189 on windows and 1.10.188 on mac), so the sentence needs the
product's list, and a family name is a product name with a suffix: lucid-desktop, ident-mac, alhayat-room-android.

THE LONGEST MATCH WINS, because product names contain each other's prefixes - "alhayat" and "alhayat-room" are two
products, and a family "alhayat-room-android" belongs to the second. A shortest match would silently attribute one
product's platforms to another.

Exit: 0 a product and its platforms were printed; 3 no product matches, which is could-not-run and never a silence
(a gate that cannot say what the product declares must not publish as though it were whole).
"""
import json
import sys

if len(sys.argv) != 3:
    print("usage: platforms-declared.py POLICY_JSON FAMILY", file=sys.stderr)
    sys.exit(64)
policy_path, family = sys.argv[1], sys.argv[2]
try:
    with open(policy_path, encoding="utf-8") as fh:
        policy = json.load(fh)
except Exception as e:  # noqa: BLE001 - the message is the finding
    print(f"COULD-NOT-RUN: {policy_path} could not be read ({e}), so what {family}'s product declares was not measured", file=sys.stderr)
    sys.exit(3)

products = policy.get("products") or {}
best = None
for name in products:
    if name.startswith("_"):
        continue
    if family == name or family.startswith(name + "-"):
        if best is None or len(name) > len(best):
            best = name
if best is None:
    print(f"COULD-NOT-RUN: no product in {policy_path} matches the family {family}, so its declared platforms were not measured", file=sys.stderr)
    sys.exit(3)

platforms = [p for p in (products[best].get("platforms") or []) if p]
if not platforms:
    print(f"COULD-NOT-RUN: {best} is in {policy_path} with no platforms, so its declared set was not measured", file=sys.stderr)
    sys.exit(3)
print(best + " " + " ".join(platforms))
