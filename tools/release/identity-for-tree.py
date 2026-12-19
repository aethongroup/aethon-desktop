#!/usr/bin/env python3
"""Which product owns this tree, and what address does that product serve?

A build writes an identity document into the artifact so the fleet can answer "which build is inside this
package". That document carries the product's name and its site. Measured 2026-12-19: IDENT's package
carried "product": "sentrix" and "site": "https://sentrix.aethongroup.workers.dev" - a product name that
no longer exists and the address of the console, which is a different surface from the app's own page.
The name had been typed into android/sentrix/build.sh, so it survived the rename by being written down
in a second place.

So a lane does not type its product. It asks this: the product key in tools/release/products.json is the
one name, and `identity_tree` in a product's entry says which tree in this repository belongs to it.
Nothing else is a source of a product name.

  tools/release/identity-for-tree.py --tree android/sentrix
      {"product": "ident", "site": "https://ident-web.pages.dev"}

  exit 1  two products declare the same tree (the file is ambiguous, and a guess here names the wrong
          product in a published artifact)
  exit 3  no product declares this tree (the build must not invent one)
  exit 2  usage, or the file cannot be read

  --self-test   the planted shapes, then the suite proves it can fail
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PRODUCTS = os.path.join(HERE, "products.json")


def load(path=None):
    with open(path or PRODUCTS, encoding="utf-8") as fh:
        return json.load(fh)


def owners(tree, products):
    """Every product key whose identity_tree is this tree, normalised."""
    want = tree.strip("/")
    out = []
    for key, entry in products.items():
        if key.startswith("_") or not isinstance(entry, dict):
            continue
        declared = str(entry.get("identity_tree") or "").strip("/")
        if declared and declared == want:
            out.append((key, entry))
    return out


def identity_for(tree, products):
    """(identity, None) or (None, (exit_code, message))."""
    found = owners(tree, products)
    if not found:
        return None, (3, "no product declares identity_tree %s, so the product this build belongs to is "
                         "not named anywhere and a name must not be invented" % tree.strip("/"))
    if len(found) > 1:
        return None, (1, "%d products declare identity_tree %s (%s), so which one this build belongs to "
                         "is ambiguous" % (len(found), tree.strip("/"), ", ".join(k for k, _e in found)))
    key, entry = found[0]
    site = str(entry.get("site") or "")
    if not site:
        return None, (1, "%s declares identity_tree %s and no site, so the identity document would name no "
                         "address" % (key, tree.strip("/")))
    return {"product": key, "site": site}, None


def self_test():
    bad = []
    products = {
        "alpha": {"identity_tree": "trees/alpha", "site": "https://alpha.example"},
        "beta": {"identity_tree": "trees/beta/", "site": "https://beta.example"},
        "gamma": {"site": "https://gamma.example"},
        "dup-one": {"identity_tree": "trees/dup", "site": "https://one.example"},
        "dup-two": {"identity_tree": "trees/dup", "site": "https://two.example"},
        "no-site": {"identity_tree": "trees/nosite"},
        "_note": "a note key is not a product",
    }

    got, err = identity_for("trees/alpha", products)
    if err or got != {"product": "alpha", "site": "https://alpha.example"}:
        bad.append("a declared tree did not answer with its product and site: %r %r" % (got, err))

    got, err = identity_for("trees/beta", products)
    if err or not got or got["product"] != "beta":
        bad.append("a trailing slash in the declaration stopped the match: %r %r" % (got, err))

    got, err = identity_for("trees/gamma", products)
    if got is not None or not err or err[0] != 3:
        bad.append("a product with no identity_tree claimed a tree: %r %r" % (got, err))

    got, err = identity_for("trees/nobody", products)
    if got is not None or not err or err[0] != 3:
        bad.append("an undeclared tree was answered instead of refused: %r %r" % (got, err))

    got, err = identity_for("trees/dup", products)
    if got is not None or not err or err[0] != 1:
        bad.append("two products claiming one tree were not refused as ambiguous: %r %r" % (got, err))

    got, err = identity_for("trees/nosite", products)
    if got is not None or not err or err[0] != 1:
        bad.append("a declaration with no site was answered instead of refused: %r %r" % (got, err))

    for line in bad:
        print("SELFTEST FAIL: " + line)
    if bad:
        return 1
    print("SELFTEST OK: a declared tree answers with its product and site, a trailing slash still matches, "
          "an undeclared tree is refused, two owners are refused as ambiguous, a declaration with no site "
          "is refused, and a _-prefixed note is not a product")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    tree = None
    if "--tree" in argv:
        i = argv.index("--tree")
        if i + 1 < len(argv):
            tree = argv[i + 1]
    if not tree:
        print("usage: identity-for-tree.py --tree <dir> | --self-test", file=sys.stderr)
        return 2
    try:
        products = load()
    except Exception as exc:  # noqa: BLE001 - any read failure is the same answer to the caller
        print("COULD-NOT-RUN: tools/release/products.json could not be read (%s), so the product this tree "
              "belongs to is unknown" % exc, file=sys.stderr)
        return 2
    identity, err = identity_for(tree, products)
    if err:
        code, message = err
        print("FAIL: " + message, file=sys.stderr)
        return code
    print(json.dumps(identity, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
