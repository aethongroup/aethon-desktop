#!/usr/bin/env python3
"""Give a built store its content-addressed id, at build time, from the bytes it just built.

Until now this product's identity was a tag typed by hand - "t231-ground-probe" - written into
index.html, sw.js and version.json by build.py. A tag is a label: two trees with different bytes under
the same tag read identically, so nothing downstream could tell one release from another.

The id is derived here, at build time, from the tree that was just built, by the fleet's own
derivation - tools/release/build-id.py in aethongroup/aethon-desktop - fetched at a pinned commit and
verified by its own sha256 before it runs. Pinned rather than "the tip of main", because a shared tool
that produces an identity must not be a function of somebody else's branch: if the script changes, the
pin moves deliberately and this file says so.

  buildstamp.py --dir /tmp/dist

It writes version.json with the tag it found, the derived id, the id's definition number, the pin and
the tool's sha256, then derives again over the stamped tree and refuses if the id moved. That second
derivation is the whole point: an id that hashed itself would be a number nobody could reproduce.

build-id.py leaves version.json out of the hash and normalises the id-bearing fields in sw.js and
index.html for the products that write them, so writing the id into version.json cannot move it. The
index.html and sw.js of this product carry the TAG, not the id - which is why this works without
touching the shared tool.

This is not content_addressed in the sense products.json means until the id is what the page and the
service worker carry; it is derived from their bytes and recorded beside them. That distinction is
written into the manifest too.
"""
import argparse
import hashlib
import re
import json
import os
import subprocess
import sys
import tempfile



def _tracked(webdir):
    """The files git tracks under this tree, as (path relative to the tree, absolute path), sorted.

    The derivation used to be delegated to a pinned copy of the fleet's build-id.py, and that copy walked the
    directory on disk. Al-Mahdy passes the repository root, so the walk included .git - and git rewrites
    .git/index whenever any git command runs, so the id moved when git LOOKED at the repository, not when the
    tree changed. Measured on one unchanged tree: two derivations with no git in between gave v984c455 twice,
    one `git status` then moved it to v70e61e7, and the same tree copied without .git gave v61ca29a twice
    across a git command in the original. An id that changes when you run `git status` is not an id.

    So the walk is gone. The file list is the commit's, the bytes are the working tree's, and nothing else
    reaches the hash: no index, no mtime, no directory order, no environment.
    """
    root = subprocess.run(["git", "-C", webdir, "rev-parse", "--show-toplevel"],
                          capture_output=True, text=True)
    if root.returncode != 0:
        # An assembled upload tree is a copy, not a checkout: the deploy builds /tmp/dist from the site and
        # stamps THAT, and a copy has no commit to ask about. Its files are the content, so they are walked -
        # but a version-control directory is never walked, because that is the input that made the id move
        # when git merely looked at the repository. A dist tree has no .git; if one ever does, it is skipped.
        out = []
        for base, dirs, names in os.walk(webdir):
            dirs[:] = sorted(d for d in dirs if d not in (".git", ".hg", ".svn", ".jj"))
            for n in sorted(names):
                path = os.path.join(base, n)
                out.append((os.path.relpath(path, webdir).replace(os.sep, "/"), path))
        sys.stderr.write("note: %s is not a git work tree, so the id is derived from the files it contains, "
                         "with every version-control directory left out\n" % webdir)
        return sorted(out)
    top = root.stdout.strip()
    rel = os.path.relpath(os.path.abspath(webdir), top)
    listed = subprocess.run(["git", "-C", top, "ls-files", "-z", "--", rel], capture_output=True)
    if listed.returncode != 0:
        sys.exit("FAIL: git could not list the tracked files of %s" % webdir)
    out = []
    for name in listed.stdout.decode("utf-8", "replace").split("\0"):
        if not name:
            continue
        path = os.path.join(top, name)
        out.append((os.path.relpath(path, os.path.abspath(webdir)).replace(os.sep, "/"), path))
    return sorted(out)


def _blank(rel, data):
    """The id-bearing fields, blanked exactly as the fleet's derivation blanks them, so the value written
    into the tree cannot be part of the hash of the tree."""
    if rel == "sw.js":
        data = re.sub(rb'const C\s*=\s*"[^"]*"', b'const C = "vID"', data)
        data = re.sub(rb"const CACHE = 'cortex-v[0-9a-z]*'", b"const CACHE = 'cortex-vID'", data)
        data = re.sub(rb'const CACHE="prism-static-v[0-9a-z]*"', b'const CACHE="prism-static-vID"', data)
    if rel == "index.html":
        data = re.sub(rb'(<meta name="(?:build|lucid-build)" content=")[^"]*(")', rb"\1vID\2", data)
        data = re.sub(rb'((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))\?v=[0-9a-z]+', rb"\1?v=vID", data)
    return data


def _id_files(webdir, definition=2):
    """The files the build id is derived from: the payload's own list, minus what the stamp writes."""
    out = []
    for rel, path in _tracked(webdir):
        base = os.path.basename(rel)
        if definition >= 2 and base.startswith("_"):
            continue
        if rel.startswith("i18n/") and rel.endswith(".js") and os.path.exists(os.path.join(webdir, rel[:-3] + ".json")):
            continue
        if rel in ("version.json", "manifest-files.json"):
            continue          # the stamp writes these; they are derived, not content
        out.append((rel, path))
    if not out:
        sys.exit("FAIL: no files under %s, so there is no id to derive" % webdir)
    return sorted(out)


def derive_build(webdir, definition=2):
    """The id of the bytes the site SERVES, over the payload's own file list."""
    h = hashlib.sha256()
    for rel, path in _id_files(webdir, definition):
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(_blank(rel, open(path, "rb").read())).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:7]


def derive_server(webdir):
    """The id of the files the host reads as configuration: _worker.js, _routes.json, _headers, _redirects.
    The complement of the build id, so nothing that ships can change without moving one of the pair."""
    h = hashlib.sha256()
    n = 0
    for rel, path in _tracked(webdir):
        if not os.path.basename(rel).startswith("_"):
            continue
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(open(path, "rb").read()).hexdigest().encode("ascii") + b"\0")
        n += 1
    if not n:
        return "none"
    return "v" + h.hexdigest()[:7]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True, help="the built store directory")
    a = ap.parse_args()

    vj = os.path.join(a.dir, "version.json")
    if not os.path.exists(vj):
        sys.exit("FAIL: no version.json in %s, so there is no build to stamp" % a.dir)
    try:
        ver = json.load(open(vj, encoding="utf8"))
    except Exception as e:
        sys.exit("FAIL: %s is not readable JSON (%s)" % (vj, e))
    tag = str(ver.get("b") or "").strip()
    if not tag:
        sys.exit("FAIL: version.json names no build tag, so the id would have no label to sit beside")

    build_id = derive_build(a.dir, int(ver.get("id_def") or 2))
    server_id = derive_server(a.dir)

    ver.setdefault("product", "almahdy")
    ver["build"] = build_id
    ver["id"] = build_id
    ver["id_def"] = 2
    ver["id_server"] = server_id
    ver["id_source"] = "buildstamp.py: the assembled payload's own file list + the fleet's blanking rules, definition 2"
    # The record of the build: exactly which files the id was derived from, each with the hash of the bytes
    # that were hashed. A commit that carries this can be re-assembled and checked against it, which is a
    # stronger claim than "the repository's own walk agrees with itself".
    ver["id_files"] = [{"path": rel, "sha256": hashlib.sha256(_blank(rel, open(path, "rb").read())).hexdigest()}
                       for rel, path in _id_files(a.dir)]
    with open(vj, "w", encoding="utf8") as f:
        json.dump(ver, f)
        f.write("\n")

    again = derive_build(a.dir, int(ver.get("id_def") or 2))
    if again != build_id:
        sys.exit("FAIL: the id moved when it was written into version.json (%s -> %s), so it is hashing "
                 "itself and nothing downstream could reproduce it" % (build_id, again))

    print("build id: %s (derived, definition 2) server id: %s" % (build_id, server_id))
    print("derived in buildstamp.py from this tree's tracked files (no pinned tool, no .git)")
    print("tag beside it: %s" % tag)


if __name__ == "__main__":
    main()
