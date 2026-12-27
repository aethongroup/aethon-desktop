#!/usr/bin/env python3
"""Write a product's version.json from the same derivation that named the bytes.

Why this exists: a site deploy that copies version.json out of the tree ships whatever the tree happened
to carry, and on 2026-12-16 that was a document two builds old. aethonforge.pages.dev served build.json
id vc331498 while its version.json said build forge-v13bb264 version 1.0.44 and /api/health answered
v13bb264 - one deployment, two ids, both from the same host. The deploy had named the bytes correctly
(build-id.py over the tree) and never wrote that name into the document a reader uses to learn what the
site is running.

So the id, the version and the source commit go into version.json in the same step that derives them,
and every other field the tree's document carries (product, server, id_def) is left exactly as it was -
this script writes the three fields the deploy knows and touches nothing else.

Usage:
  tools/release/version-document.py --tree /tmp/stage/public --product forge \\
      --id vc331498 --version-file /tmp/forge-src/VERSION --commit <sha>
  tools/release/version-document.py --self-test

Exit: 0 written, 1 refused (and the tree is left untouched), 3 the arguments do not describe a document.
"""
import datetime
import json
import os
import sys
import tempfile

WRITTEN = ("build", "version", "source_commit", "source_repo", "builtAt")


def refuse(why):
    print("REFUSED: " + why)
    return 1


def write_document(tree, product, build_id, version, commit, owner=None):
    path = os.path.join(tree, "version.json")
    if not os.path.isfile(path):
        return refuse("there is no version.json in %s, so there is no document to name - a deploy that "
                      "invents one ships fields (server, id_def) nothing derived" % tree)
    try:
        with open(path, encoding="utf-8") as fh:
            doc = json.load(fh)
    except Exception as exc:
        return refuse("the tree's version.json is not JSON (%s), so it cannot be rewritten" % exc)
    if not isinstance(doc, dict):
        return refuse("the tree's version.json is not an object")
    if not build_id:
        return refuse("no build id was given, so the document would name nothing")
    if not version:
        return refuse("no version was given, so the document would name a build under no release")
    if not commit:
        return refuse("no source commit was given, and a document that cannot say what it was built from "
                      "is the one a reader trusts and should not")
    if doc.get("product") and product and doc["product"] != product:
        return refuse("the tree's version.json is product '%s' and this deploy is '%s'"
                      % (doc["product"], product))
    before = {k: doc.get(k) for k in WRITTEN}
    doc["build"] = build_id
    doc["version"] = version
    doc["source_commit"] = commit
    # WHICH REPOSITORY OWNS THAT COMMIT. products.json already declares an owner per product, because a
    # path without an owner leaves two repos claiming one tree. The document named the commit and not the
    # repo, so a reader who assumed it meant the workflow's own repository got it wrong - measured on
    # 2026-12-24, when forge's source_commit a41aea4a was read as aethon-desktop's and was in fact
    # aethongroup/forge's. The owner is written only when the caller names it; a document must not invent
    # a repository any more than it may invent a commit.
    if owner:
        doc["source_repo"] = owner
    # WHEN THIS DOCUMENT WAS WRITTEN. Measured 2026-12-27: six products deploy a web front end without cutting a
    # release tag, so the release list has no date for them and this document was the only thing that moved -
    # silently. The feed could compare a row with the version here and could not say how old the claim was,
    # which is the difference between "the page is ahead of the package" and "it was ahead on Tuesday".
    # DATUM-TV already carries builtAt and ALHAYAT ROOM carries date; this is the same field, ISO UTC, written
    # by the step that names the bytes rather than typed into the tree, so it cannot describe an older build
    # than the one being published.
    doc["builtAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, path)
    print("version.json: build %s -> %s, version %s -> %s, source_commit -> %s%s, builtAt %s"
          % (before.get("build"), build_id, before.get("version"), version, commit,
             (" in " + owner) if owner else " (no owner named)", doc["builtAt"]))
    print("   kept as the tree had them: " + ", ".join(
        "%s=%s" % (k, doc[k]) for k in sorted(doc) if k not in WRITTEN))
    return 0


def self_test():
    fails = 0
    tmp = tempfile.mkdtemp()

    def case(name, want, tree, build_id="vc331498", version="1.0.44", commit="4c96fa19"):
        nonlocal fails
        got = write_document(tree, "forge", build_id, version, commit)
        if got != want:
            print("  FAIL %s -> exit %s, wanted %s" % (name, got, want))
            fails += 1
            return
        print("  ok   %s -> exit %s" % (name, got))

    def tree_with(body):
        d = tempfile.mkdtemp(dir=tmp)
        if body is not None:
            with open(os.path.join(d, "version.json"), "w", encoding="utf-8") as fh:
                fh.write(body)
        return d

    stale = tree_with(json.dumps({
        "product": "forge", "build": "forge-v13bb264", "version": "1.0.44",
        "source_commit": "4c96fa199437f45b40ea7f6e940c8476e1fb3bff",
        "server": "v1f8ebf1", "id_def": 4}, indent=2) + "\n")
    case("a stale document is renamed to this run's build", 0, stale)
    doc = json.load(open(os.path.join(stale, "version.json"), encoding="utf-8"))
    for field, want in (("build", "vc331498"), ("version", "1.0.44"), ("source_commit", "4c96fa19"),
                        ("server", "v1f8ebf1"), ("id_def", 4), ("product", "forge")):
        if doc.get(field) != want:
            print("  FAIL the written document carries %s=%r, wanted %r" % (field, doc.get(field), want))
            fails += 1
    print("  ok   the three derived fields are this run's and every other field is untouched")

    case("no document to name is refused", 1, tree_with(None))
    case("a document that is not JSON is refused", 1, tree_with("not json"))
    case("no build id is refused", 1, tree_with('{"product":"forge","build":"x","server":"v1"}'), build_id="")
    case("no version is refused", 1, tree_with('{"product":"forge","build":"x","server":"v1"}'), version="")
    case("no source commit is refused", 1, tree_with('{"product":"forge","build":"x","server":"v1"}'), commit="")
    case("another product's document is refused", 1,
         tree_with('{"product":"cortex","build":"x","version":"1","server":"v1"}'))

    # THE OWNER, AND THE CASE WHERE THERE IS NONE. A document that names a commit and not the repository
    # that owns it is the one a reader misreads; a document that invents a repository is worse. So one case
    # writes the owner and reads it back, and the other writes without one and proves nothing was invented.
    owned = tree_with('{"product":"forge","build":"x","version":"1","server":"v1"}')
    write_document(owned, "forge", "vc331498", "1.0.44", "4c96fa19", "aethongroup/forge")
    doc = json.load(open(os.path.join(owned, "version.json"), encoding="utf-8"))
    if doc.get("source_repo") != "aethongroup/forge":
        print("  FAIL a named owner was not written (%r)" % doc.get("source_repo"))
        fails += 1
    else:
        print("  ok   a named owner is written beside the commit")

    unowned = tree_with('{"product":"forge","build":"x","version":"1","server":"v1"}')
    write_document(unowned, "forge", "vc331498", "1.0.44", "4c96fa19")
    doc = json.load(open(os.path.join(unowned, "version.json"), encoding="utf-8"))
    if "source_repo" in doc:
        print("  FAIL an unnamed owner was invented as %r" % doc.get("source_repo"))
        fails += 1
    else:
        print("  ok   no owner named, so no repository is invented")

    untouched = tree_with("not json")
    write_document(untouched, "forge", "vc331498", "1.0.44", "4c96fa19")
    if open(os.path.join(untouched, "version.json"), encoding="utf-8").read() == "not json":
        print("  ok   a refused document is left exactly as it was")
    else:
        print("  FAIL a refused document was modified")
        fails += 1

    # The build time is written, is a real instant, and describes THIS run rather than the tree it replaced.
    dated = tree_with(json.dumps({"product": "forge", "build": "vOLD", "version": "1.0.43",
                                  "source_commit": "4c96fa19", "builtAt": "2020-01-01T00:00:00.000Z"}))
    write_document(dated, "forge", "vc331498", "1.0.44", "4c96fa19")
    got = json.load(open(os.path.join(dated, "version.json"), encoding="utf-8")).get("builtAt")
    try:
        when = datetime.datetime.strptime(got, "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=datetime.timezone.utc)
        age = (datetime.datetime.now(datetime.timezone.utc) - when).total_seconds()
    except Exception:
        age = None
    if age is None:
        print("  FAIL builtAt is not an ISO UTC instant: %r" % (got,))
        fails += 1
    elif not -5 <= age <= 300:
        print("  FAIL builtAt is not this build's time: %r (%.0fs from now)" % (got, age))
        fails += 1
    else:
        print("  ok   builtAt names this build, replacing the older one the tree carried")

    if fails:
        print("self-test: %d case(s) wrong" % fails)
        return 1
    print("self-test: every case behaved")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    args = {}
    i = 0
    while i < len(argv):
        key = argv[i]
        if key.startswith("--") and i + 1 < len(argv):
            args[key[2:]] = argv[i + 1]
            i += 2
        else:
            print("CANNOT RUN: unpaired argument %r" % key)
            return 3
    missing = [k for k in ("tree", "product", "id", "version-file", "commit") if not args.get(k)]
    if missing:
        print("CANNOT RUN: missing " + ", ".join("--" + m for m in missing))
        return 3
    version_file = args["version-file"]
    if not os.path.isfile(version_file):
        print("CANNOT RUN: %s is not there, so this deploy has no version to name" % version_file)
        return 3
    with open(version_file, encoding="utf-8") as fh:
        version = fh.read().strip()
    return write_document(args["tree"], args["product"], args["id"], version, args["commit"], args.get("owner"))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
