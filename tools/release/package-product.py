#!/usr/bin/env python3
"""Which product a package belongs to, read from tools/release/package-products.json.

    package-product.py --package app.ferry          prints "ferry"
    package-product.py --package app.ferry --json   {"package":..., "product":..., "measured":true}
    package-product.py --list                       one line per package
    package-product.py --self-test

WHY A SEPARATE FILE. The floors file answers "what code has this package shipped", and its shape -
package, code, scheme - is a contract several guards parse. Widening it to carry a product would give a
field two meanings for the parsers that already read it. The release tags answer the other question, because
every android release is named '<product>-android-v<version>'; this file joins the two and changes nothing
that already parses.

A PACKAGE THAT IS NOT IN THE FILE IS A FAILURE, NOT A SKIP. A silent skip is how a row reports a product
nobody checked. A package that legitimately belongs to no product is written down with "product": null and a
reason, and the caller then answers could-not-measure with that reason rather than passing.
"""
import json
import os
import sys

DEFAULT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "package-products.json")


def load(path):
    with open(path, encoding="utf8") as f:
        doc = json.load(f)
    pkgs = doc.get("packages")
    if not isinstance(pkgs, dict) or not pkgs:
        raise ValueError("the file carries no packages map")
    return doc, pkgs


def lookup(pkgs, package):
    """(product, entry). Raises KeyError when the package is not written down at all - the caller must
    report that, never treat it as a product with nothing to do."""
    return pkgs[package].get("product"), pkgs[package]


def self_test():
    ok = total = 0

    def case(name, want, got):
        nonlocal ok, total
        total += 1
        if got == want:
            ok += 1
            print("PASS self-test: %s" % name)
        else:
            print("FAIL self-test: %s: got %r, wanted %r" % (name, got, want))

    pkgs = {
        "app.ferry": {"product": "ferry", "evidence": "measured"},
        "group.datum.hub": {"product": None, "reason": "no android artifact yet"},
    }
    case("a measured package resolves to its product", ("ferry",), (lookup(pkgs, "app.ferry")[0],))
    case("a package that belongs to no product resolves to None, not to a guess",
         (None,), (lookup(pkgs, "group.datum.hub")[0],))
    try:
        lookup(pkgs, "com.example.absent")
        case("a package that is not written down raises rather than skipping", True, False)
    except KeyError:
        case("a package that is not written down raises rather than skipping", True, True)

    # The real file must carry every package the floors file records, or the join silently misses one.
    here = os.path.dirname(os.path.abspath(__file__))
    floors_path = os.path.join(here, "..", "published-versioncode.txt")
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("cvc", os.path.join(here, "..", "check-versioncode.py"))
        cvc = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cvc)
        floors, _schemes, _general = cvc.read_floors(floors_path)
        _doc, real = load(DEFAULT)
        missing = sorted(p for p in floors if p not in real)
        case("every package in the floors file is written down here", [], missing)
        unmeasured = sorted(p for p, e in real.items() if e.get("measured") is False and not e.get("reason"))
        case("every unmeasured entry carries a reason", [], unmeasured)
    except Exception as e:  # noqa: BLE001 - the coverage assertion is the point; say why it did not run
        print("FAIL self-test: the coverage check could not run (%s)" % e)
        total += 1

    print("self-test: %d/%d" % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
    path = DEFAULT
    for i, a in enumerate(argv):
        if a == "--map" and i + 1 < len(argv):
            path = argv[i + 1]
    try:
        _doc, pkgs = load(path)
    except (OSError, ValueError) as e:
        print("COULD-NOT-RUN: %s could not be read as a package-to-product map (%s), so no package was joined"
              % (path, e))
        return 3
    if "--list" in argv:
        for p in sorted(pkgs):
            print("%-28s %s" % (p, pkgs[p].get("product") or "none"))
        return 0
    package = None
    for i, a in enumerate(argv):
        if a == "--package" and i + 1 < len(argv):
            package = argv[i + 1]
    if not package:
        print("usage: package-product.py --package <applicationId> [--json] | --list | --self-test",
              file=sys.stderr)
        return 2
    try:
        product, entry = lookup(pkgs, package)
    except KeyError:
        print("FAIL: %s is not written down in %s, so which product it belongs to is unknown. Add it with the "
              "release that proves it, or with \"product\": null and a reason - a package nobody joins is a "
              "package a row would silently skip." % (package, path))
        return 1
    if product is None:
        print("COULD-NOT-RUN: %s belongs to no product: %s" % (package, entry.get("reason") or "no reason given"))
        return 3
    if "--json" in argv:
        print(json.dumps({"package": package, "product": product, "measured": entry.get("measured", True),
                          "evidence": entry.get("evidence") or ""}))
    else:
        print(product)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
