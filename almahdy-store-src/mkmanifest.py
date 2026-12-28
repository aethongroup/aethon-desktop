#!/usr/bin/env python3
"""Write the payload manifest for a built store: every deployed file with its sha256, plus the build id.

The yard app had no payload at all: build.py builds the web tree and wrangler deploys the directory
straight to Pages, so nothing named the boundary of what was released and no drift check had anything
to read. This writes that boundary down.

  mkmanifest.py --dir /tmp/dist --tag t231-ground-probe --out /tmp/dist-payload

version.json must already carry the derived id - buildstamp.py puts it there, and this refuses to
write a manifest without one, because a payload with no identity is the state this file exists to end.

What it writes, in --out:

  almahdy-<tag>-web.tar.gz          the deployed tree, packed once, deterministically
  almahdy-payload-manifest.json     the files, their sizes and sha256s, and the packed tree's sha256

The manifest is the shape tools/release/make-payload.mjs writes for the other products - payload_tag,
version, web_build, assets{web:{name,sha256}} - so tools/release/payload-provenance.sh can record it
and digest it without a second reader. `files` is the extra this product needs: the deployed tree is
the payload, so every byte of it is named.

Deterministic on purpose: names sorted, mtime 0, uid/gid 0, no directory entries. Packing the same
bytes twice must give the same sha256, or a digest that moves would mean nothing.

The id it records is not the tag: it is the id buildstamp.py derived from these bytes, with the
fleet's own build-id.py pinned at a commit and verified by its sha256 (both recorded here, beside the
id). The tag stays as the payload's label; the id is the identity. A manifest whose web_build is a
typed tag cannot tell two trees apart under the same tag, which is why id_derived was false until
the derivation was wired and is true now.
"""
import argparse
import re
import gzip
import hashlib
import io
import json
import os
import sys
import tarfile
import time


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def walk(root):
    out = []
    for base, dirs, names in os.walk(root):
        dirs.sort()
        for n in sorted(names):
            p = os.path.join(base, n)
            rel = os.path.relpath(p, root).replace(os.sep, "/")
            out.append((rel, p))
    return sorted(out)


def pack(root, files, dest):
    """tar.gz of the tree, byte-for-byte reproducible for the same input.

    The first version of this wrote the tar straight to a .tar.gz and the sha256 moved between two
    runs over identical bytes: gzip stamps its own header with the current time. A digest that moves
    when nothing changed is a digest nobody can compare, so the tar is built in memory and gzipped
    with mtime=0.
    """
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.GNU_FORMAT) as t:
        for rel, p in files:
            ti = tarfile.TarInfo(rel)
            ti.size = os.path.getsize(p)
            ti.mtime = 0
            ti.uid = ti.gid = 0
            ti.uname = ti.gname = ""
            ti.mode = 0o644
            with open(p, "rb") as f:
                t.addfile(ti, f)
    with open(dest, "wb") as f:
        f.write(gzip.compress(buf.getvalue(), compresslevel=9, mtime=0))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True, help="the built store directory that will be deployed")
    ap.add_argument("--tag", required=True, help="the build id this tree was built as")
    ap.add_argument("--out", required=True, help="where the manifest and the packed tree go")
    ap.add_argument("--product", default="almahdy")
    a = ap.parse_args()

    if not os.path.isdir(a.dir):
        sys.exit("FAIL: no built tree at %s, so there is no payload to name" % a.dir)
    files = walk(a.dir)
    if not files:
        sys.exit("FAIL: %s holds no files, so there is no payload to name" % a.dir)

    # The id comes from version.json, which buildstamp.py wrote from these bytes. Not from --tag:
    # a manifest that records the label as the identity is what this replaced.
    vjp = os.path.join(a.dir, "version.json")
    try:
        ver = json.load(open(vjp, encoding="utf8"))
    except Exception as e:
        sys.exit("FAIL: %s is not readable JSON (%s)" % (vjp, e))
    build_id = str(ver.get("id") or "").strip()
    if not re.fullmatch(r"v[0-9a-f]{7,}", build_id):
        sys.exit("FAIL: version.json carries %r as its id, which is not a derived content id - run "
                 "buildstamp.py over %s first; a manifest with no identity names a payload nobody can "
                 "compare" % (build_id, a.dir))
    id_pin = str(ver.get("id_pin") or "").strip()
    id_tool = str(ver.get("id_tool_sha256") or "").strip()
    id_source = str(ver.get("id_source") or "").strip()
    id_def = ver.get("id_def")
    # An identity must say how it was derived. Two ways are honest: a pinned copy of the fleet's build-id.py
    # with the sha256 of the bytes that ran, or a derivation that lives in buildstamp.py itself, which names
    # nothing external because there is nothing external to name. What is refused is an id whose deriver
    # nobody can say - and an id derived from a pinned tool that hashed .git was worse than unrecorded: it
    # moved when git looked at the repository, so it was not an identity at all.
    if not id_source and (not re.fullmatch(r"[0-9a-f]{40}", id_pin) or not re.fullmatch(r"[0-9a-f]{64}", id_tool)):
        sys.exit("FAIL: version.json does not record how this id was derived (id_source %r, pin %r, sha256 "
                 "%r). An identity whose deriver nobody can name is a function of somebody else's branch."
                 % (id_source, id_pin, id_tool))
    deriver = id_source or ("build-id.py at %s, sha256 %s" % (id_pin, id_tool))
    os.makedirs(a.out, exist_ok=True)
    name = "%s-%s-web.tar.gz" % (a.product, a.tag)
    dest = os.path.join(a.out, name)
    pack(a.dir, files, dest)

    entries = []
    for rel, p in files:
        entries.append({"path": rel, "bytes": os.path.getsize(p), "sha256": sha256_file(p)})

    manifest = {
        "deriver": deriver,
        "generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "product": a.product,
        "payload_tag": a.tag,
        "version": a.tag,
        "version_note": (
            "this product has no version of its own: the store is served live and the APK carries its "
            "own versionName. Until it has one, the payload's version is the build id, and the two "
            "fields agree by construction rather than by a check"
        ),
        "web_build": build_id,
        "build_id": build_id,
        "id_derived": True,
        "id_def": id_def,
        "id_server": ver.get("id_server", ""),
        "id_pin": id_pin,
        "id_tool_sha256": id_tool,
        "id_note": (
            "the id is derived at build time from the sha256 of every file this tree serves (version.json "
            "and the _-prefixed host config excluded, the host config counted in id_server), by "
            "build-id.py from aethongroup/aethon-desktop at the commit in id_pin, verified against "
            "id_tool_sha256 before it ran, and written into version.json. The id does not hash itself: "
            "version.json is outside the derivation, and the page and the service worker carry the tag, "
            "not the id. Two trees with different bytes derive different ids even under one tag."
        ),
        "site_build_at_pack": "",
        "assets": {"web": {"name": name, "sha256": sha256_file(dest)}},
        "file_count": len(entries),
        "files": entries,
    }
    mf = os.path.join(a.out, "%s-payload-manifest.json" % a.product)
    with open(mf, "w", encoding="utf8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")

    total = sum(e["bytes"] for e in entries)
    print("manifest: %s (%d files, %d bytes)" % (mf, len(entries), total))
    print("web asset: %s sha256 %s" % (name, manifest["assets"]["web"]["sha256"]))
    print("build id: %s (derived from these bytes, definition %s)" % (build_id, id_def))
    print("derived by build-id.py at %s, sha256 %s" % (id_pin, id_tool))


if __name__ == "__main__":
    main()
