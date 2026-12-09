#!/usr/bin/env python3
"""Read a product's web build id out of a sw.js, using the regex products.json declares.

Used by the release chain so the build id is read from the file that carries it - the repo tree or the
live site - rather than typed into a workflow. A build id that does not match is a failure, never a
blank string: an unmeasured build and a build id must not look the same.

  build-id.py lucid https://lucid-aethon.pages.dev/sw.js
  build-id.py prism prism/desk-src/app/sw.js
  build-id.py lucid --from-tree lucid-web      (the derivation: a hash of the tree's own bytes)

The build id is content-addressed. It is a short hash over the web tree, computed with the id-bearing
fields normalised out and version.json left aside, because the stamp writes the id into those fields
and an id that hashed itself would depend on itself. Two consequences, both wanted: a commit anywhere
else in the repo cannot move it, and one byte changed inside the web tree always does. A commit cannot
serve as the id for a tree that stamps the id into itself - the commit carrying the stamp does not
exist while the deploy runs - which is why the id is the bytes and not the history.
"""
import hashlib, json, os, re, sys, urllib.request

# The definition of the id, as a number, because a derivation is only comparable with another id produced
# by the same one. Definition 2 leaves out _-prefixed files (Pages never serves _headers, so a tree pulled
# back from a live site cannot contain it and the round trip could never pass). Definition 1 counted them.
# 0e8a4b68 changed it on 2026-12-09, which silently made every id stored before that - in a tree, on a live
# site, in a release body - incomparable with a fresh derivation, while both still looked like ids. So the
# number travels with the id: the stamp records it, and a comparison across two of them is not a drift.
ID_DEF = 2


def tree_id(webdir, definition=None):
    """The id of the bytes in a web tree: a hash of every file, with the id-bearing fields blanked."""
    files = []
    for base, dirs, names in os.walk(webdir):
        dirs.sort()
        for n in sorted(names):
            path = os.path.join(base, n)
            rel = os.path.relpath(path, webdir).replace(os.sep, "/")
            # Files the host reads as configuration are not part of the served payload: Pages never
            # answers a request for _headers, so a tree pulled back from the site cannot contain it.
            # The id has to be derivable from the served bytes, or the round trip can never pass -
            # and it could not: the built tree gave v4cb922e and the same tree pulled from the site
            # gave va3e5016, and the only difference was _headers. The manifest already excludes
            # these files for the same reason.
            if (definition or ID_DEF) >= 2 and os.path.basename(rel).startswith("_"):
                continue
            # The i18n packs are generated at build time from their .json neighbours, so they are derived
            # too: counting them would make the id depend on whether a build had run in this copy yet.
            if rel.startswith("i18n/") and rel.endswith(".js") and os.path.exists(os.path.join(webdir, rel[:-3] + ".json")):
                continue
            if rel in ("version.json", "manifest-files.json"):
                # version.json is the stamp itself; manifest-files.json is the stamp plus a hash of
                # every other file, so it moves whenever the stamp moves. Both are derived, not content.
                continue
            files.append((rel, path))
    if not files:
        sys.exit("FAIL: the web tree %s holds no files, so it has no id" % webdir)
    h = hashlib.sha256()
    for rel, path in sorted(files):
        data = open(path, "rb").read()
        if rel == "sw.js":
            data = re.sub(rb'const C\s*=\s*"[^"]*"', b'const C = "vID"', data)
            # CORTEX names its cache 'cortex-vXXXXXXX'; the stamp writes that name, so hashing it as
            # written would make the id depend on itself.
            data = re.sub(rb"const CACHE = 'cortex-v[0-9a-z]*'", b"const CACHE = 'cortex-vID'", data)
            # PRISM writes its cache name without spaces and with the id inside it, so the derivation has to
            # blank that field too - otherwise the id would be hashing the value it is about to write.
            data = re.sub(rb'const CACHE="prism-static-v[0-9a-z]*"', b'const CACHE="prism-static-vID"', data)
        if rel == "index.html":
            data = re.sub(rb'(<meta name="(?:build|lucid-build)" content=")[^"]*(")', rb"\1vID\2", data)
            # Only this origin's own assets: a ?v= on another origin names that file's version, and
            # blanking it would hide a change to the shared handler.
            data = re.sub(rb'((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))\?v=[0-9a-z]+', rb"\1?v=vID", data)
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(data).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:7]


def server_id(webdir):
    """The id of the files the host reads as configuration: _worker.js, _routes.json, _redirects, _headers.

    Why this is a second field and not part of tree_id(). tree_id() hashes the bytes the site SERVES, and it
    leaves every _-prefixed file out on purpose: Pages never answers a request for _headers, so a tree pulled
    back from the live site cannot contain it, and the round trip could never pass (the built tree gave
    v4cb922e and the same tree pulled from the site gave va3e5016, differing only in _headers).

    But the served bytes are not everything that ships. LUCID's case: a change to _worker.js alone changes what
    the site does and changes the zip a release carries, while tree_id() stays put - so a release guard that
    keys on tree_id() alone finds a tag already carrying different bytes under the same id and refuses, which
    is the right refusal about the wrong identity.

    So the identity is the pair (build, server), and the two predicates are complements by construction: the
    same os.path.basename(rel).startswith("_") test that excludes a file from tree_id() includes it here.
    Every file in the tree is in exactly one of the two, so nothing that ships can change without moving one
    of them.

    Both are content: a re-deploy of identical bytes produces an identical pair. That is why the host's own
    deployment id is NOT used for this - a deployment id names an event, and it would change on a legitimate
    re-deploy of the same bytes, which is a false refusal caused by the fix rather than found by it.
    """
    files = []
    for base, dirs, names in os.walk(webdir):
        dirs.sort()
        for n in sorted(names):
            rel = os.path.relpath(os.path.join(base, n), webdir).replace(os.sep, "/")
            if not os.path.basename(rel).startswith("_"):
                continue
            files.append((rel, os.path.join(base, n)))
    if not files:
        # A product that ships no host config has no server bytes to identify. "none" is a value, not a
        # blank: a guard reading the pair can tell "this product has none" from "nobody computed it".
        return "none"
    h = hashlib.sha256()
    for rel, path in sorted(files):
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(open(path, "rb").read()).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:7]


if len(sys.argv) == 4 and sys.argv[2] == "--from-tree":
    print(tree_id(sys.argv[3]))
    sys.exit(0)
if len(sys.argv) == 6 and sys.argv[2] == "--from-tree" and sys.argv[4] == "--def":
    print(tree_id(sys.argv[3], int(sys.argv[5])))
    sys.exit(0)
if len(sys.argv) == 3 and sys.argv[2] == "--current-def":
    print(ID_DEF)
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--server-of":
    print(server_id(sys.argv[3]))
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--pair-of":
    # The pair as a release guard should key on it, so no two callers can spell it differently.
    print("build=%s server=%s" % (tree_id(sys.argv[3]), server_id(sys.argv[3])))
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--from-commit":
    # DEPRECATED, kept working on purpose. This script is shared: CORTEX and OMNIVERSE call this flag,
    # and removing it on the day LUCID stopped using it broke both of their runs mid-flight. A shared
    # tool is an interface - the old flag keeps answering until its callers have moved, and says so.
    commit = sys.argv[3].strip().lower()
    if not re.fullmatch(r"[0-9a-f]{7,40}", commit):
        sys.exit("FAIL: not a commit sha: %r" % sys.argv[3])
    sys.stderr.write("DEPRECATED [build-id]: --from-commit is kept for the products still calling it; "
                     "a commit cannot be the id of a tree that stamps the id into itself, so new callers "
                     "use --from-tree. This flag goes when no product calls it.\n")
    print("v" + commit[:7])
    sys.exit(0)
if len(sys.argv) != 3:
    sys.exit("usage: build-id.py <product> <url-or-path> | <product> --from-tree <webdir> [--def N] | <product> --server-of <webdir> | <product> --pair-of <webdir> | <product> --current-def")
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
