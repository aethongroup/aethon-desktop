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
import hashlib, json, os, re, subprocess, sys, urllib.request

# The definition of the id, as a number, because a derivation is only comparable with another id produced
# by the same one. Definition 2 leaves out _-prefixed files (Pages never serves _headers, so a tree pulled
# back from a live site cannot contain it and the round trip could never pass). Definition 1 counted them.
# 0e8a4b68 changed it on 2026-12-09, which silently made every id stored before that - in a tree, on a live
# site, in a release body - incomparable with a fresh derivation, while both still looked like ids. So the
# number travels with the id: the stamp records it, and a comparison across two of them is not a drift.
# Definition 3 hashes the product version into the id as well as the bytes. On 2026-12-11 LUCID's newest web
# release and its live site carried one build id under two versions (1.10.15 in the zip, 1.10.16 served),
# because version.json is excluded from the tree hash and a version bump therefore moved nothing - so "the
# label moved and no release was cut" was the only thing that could happen. With the version in the id a
# bump changes the id, changes the tag, and forces a new release; the circularity that excluded version.json
# stays solved because the id is derived from the hash and the version, not written into the file first.
ID_DEF = 4
# Definition 4 stops asking a person which files count. Up to definition 3 each product declared what its id
# skipped, and those lists were written by hand: cortex skipped i18n/*.js and manifest-files.json, LUCID skipped
# _* and manifest-files.json - and LUCID's 106 i18n/<code>.js packs are committed files that the live site serves
# (https://lucid-aethon.pages.dev/i18n/az-AZ.js answered 200 with 20,871 bytes on 2026-12-14), so a hand edit to
# a pack changed what shipped and left vd4c737c where it was. Two different artifacts could wear one id, which is
# the one direction that matters. The rule now is mechanical and needs no list: the id covers every byte that
# ships, a generated file is covered through the source it is generated from, and the git index is what tells you
# which one a file is - so a file is left out of the id only if git does not track it. Every id issued before
# this one was derived under a list a person maintained; they are not comparable with these and none of them
# claimed to cover every shipped byte.

# Every product's id-bearing field, straight from products.json: {file, regex}. Read once, here, so the
# derivation and the stamp cannot disagree about where a product keeps its build id.
# --file-list-from <tree>: hash the bytes under the path being asked about, but take the LIST of files from
# git in <tree>. A build output is not a git tree and never will be, so a stamper that verifies the id of the
# directory it just wrote has no repository to ask. The bytes that ship are the output's; the fact about which
# files belong in the build is the source tree's. This keeps both true instead of moving one to the wrong place.
#   missing from the output -> refusal: the stamp did not write everything it claims
#   present in the output and not in the list -> reported, not part of the id
FILE_LIST_FROM = None
if "--file-list-from" in sys.argv:
    _i = sys.argv.index("--file-list-from")
    if _i + 1 >= len(sys.argv):
        sys.exit("FAIL: --file-list-from needs the tree to read the file list from, and none was given")
    FILE_LIST_FROM = sys.argv[_i + 1]
    del sys.argv[_i:_i + 2]

def _build_fields():
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        products = json.load(open(os.path.join(here, "products.json"), encoding="utf-8"))
    except Exception:
        return []
    out = []
    for name, body in products.items():
        if not isinstance(body, dict):
            continue
        spec = (body.get("web") or {}).get("build") or {}
        if spec.get("file") and spec.get("regex"):
            out.append({"product": name, "file": spec["file"], "regex": spec["regex"]})
    return out


BUILD_FIELDS = _build_fields()


def _spec(product):
    """The product's id declaration, out of products.json's own web.build block.

    Ten tools read that file, so the definition belongs inside the entry they already read rather than in a
    file beside each tree - a definition per tree is the same defect one level down. What is declared here is
    everything the derivation needs: the roots whose bytes make the build id, the roots whose bytes make the
    server id, which files are derived rather than content, the meta name that carries the id on the page, and
    the definition number the ids are comparable under.
    """
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        products = json.load(open(os.path.join(here, "products.json"), encoding="utf-8"))
    except Exception:
        return {}
    body = products.get(product)
    if not isinstance(body, dict):
        return {}
    return ((body.get("web") or {}).get("build") or {})


def _match(rel, patterns):
    """Does this file match any of these patterns?

    An exclusion list and an inclusion list are read by the same function on purpose: a declaration that
    says "_* is not served content" and one that says "_* is the worker" must not be able to mean two
    different things about the same file.
    """
    base = os.path.basename(rel)
    for pat in patterns or []:
        if pat == "_*" and base.startswith("_"):
            return True
        if pat.startswith("i18n/") and pat.endswith("*.js") and rel.split("/")[-2:-1] == ["i18n"] and rel.endswith(".js"):
            return True
        if pat in (base, rel):
            return True
    return False


def _excluded(rel, patterns):
    return _match(rel, patterns)


def _version_sources(webdir, product):
    """Where a tree's version can honestly be read, the stamp's own source first.

    The desk package beside the tree is what the stamp writes web/version.json FROM, so it is the only
    source a stamped tree cannot move. version.json is the fallback for a tree pulled back from a live
    site, where no package exists.
    """
    out = []
    try:
        here = os.path.dirname(os.path.abspath(__file__))
        products = json.load(open(os.path.join(here, "products.json"), encoding="utf-8"))
        body = products.get(product) if product else None
        desk = ((body or {}).get("desktop") or {}).get("dir") or ""
        if desk:
            out.append(os.path.join(os.path.dirname(os.path.abspath(webdir)), desk, "package.json"))
    except Exception:
        pass
    out.append(os.path.join(webdir, "version.json"))
    return out


def tree_id(webdir, definition=None, product=None):
    """The id of the bytes in a web tree, read through the product's own declaration.

    There used to be two implementations of this: this walk, with its exclusions written into the code,
    and a declared-roots walk beside it. Two implementations of one id is the defect this tool exists to
    remove, one level down, and the tell was that the answer depended on which flag you asked. Now there
    is one walk and the product's products.json entry says what it skips.

    definition is the number the id is comparable under; a definition below 2 counted the _-prefixed
    files, which a live site can never serve back, so those ids are only compared with each other.
    """
    spec = _spec_for(product) if product else product_spec
    if spec.get("fingerprint"):
        return _fingerprint_id(webdir, spec)
    # No exclusion list. A file in the served tree is left out of the id only when git does not track it, which
    # _walk_roots already enforces - the product's "excluded" entry is still read by nothing here on purpose, so
    # a lane cannot put a shipped file back outside the id by adding a pattern to products.json.
    files = _walk_roots([webdir], ".", [])
    if not files:
        sys.exit("FAIL: the web tree %s holds no files, so it has no id" % webdir)
    base = _hash_files(files, spec)
    d = definition or spec.get("id_def") or ID_DEF
    if d >= 3:
        # The version has to come from a source the STAMP DOES NOT WRITE, or the id depends on itself one
        # level up: the stamp writes web/version.json from the desk package beside the tree, so reading the
        # version back out of version.json made every stamp move the id (LUCID web deploy 48806724027, three
        # invariant cases, all the same cause). The desk package.json is the source; version.json is only the
        # fallback for a tree pulled back from a live site, where no package exists and the two already agree.
        ver = ""
        for cand in _version_sources(webdir, product):
            try:
                if cand.endswith("package.json"):
                    ver = str((json.load(open(cand, encoding="utf-8")) or {}).get("version") or "").strip()
                else:
                    ver = str((json.load(open(cand, encoding="utf-8")) or {}).get("version") or "").strip()
            except Exception:
                ver = ""
            if ver:
                break
        if not ver:
            sys.exit("FAIL: no readable version beside %s (desk package or version.json), so its definition-%d id cannot be derived" % (webdir, d))
        mixed = hashlib.sha256((base + "\0" + ver).encode("utf-8")).hexdigest()
        return "v" + mixed[:7]
    return base


def _fingerprint_id(webdir, spec):
    """A product whose id was derived elsewhere before this tool derived it, reproduced from its declaration.

    EON is the case, and it is the reason this exists rather than a special case inside the walk below. Its
    own repository has hashed the served bytes since before this tool did (tools/derive-build.mjs ->
    contentFingerprint in tools/sync-builds.mjs), and the two derivations could never agree: this tool's eon
    entry excluded i18n/* - 96 packs of served content, so a pack-only fix did not move the id at all - and
    the _-prefixed host config, while including sw.js and index.html, which eon's rule skips because they are
    the carriers of the id rather than content. Measured on 13 December 2026: eon's tree gave 450380cd under
    its own rule and vd76a185 under this tool's, and the disagreement was read as a stale tree that wanted a
    re-stamp. It did not: the tree was correct and the two sides were hashing different file sets.

    So the rule is declared in products.json, in the same block as every other product's regex and
    exclusions, and this function applies it. One derivation, named once, whose answer is the id eon already
    publishes. The file list still comes from git in that tree, which is the one place this is deliberately
    stricter than eon's own walk: a directory walk hashes whatever junk is lying there, and an id that moves
    because a build output landed beside the tree is not an id that names the build.
    """
    fp = spec["fingerprint"]
    skip = set(fp.get("skip") or [])
    blanks = fp.get("blank") or []
    files = _walk_roots([webdir], ".", [], None)
    if not files:
        sys.exit("FAIL: the web tree %s holds no files, so it has no id" % webdir)
    h = hashlib.sha256()
    for rel, path in sorted(files):
        rel = rel.replace(os.sep, "/")
        if rel in skip:
            continue
        data = open(path, "rb").read()
        if fp.get("text_roundtrip") == "utf8-replace":
            # eon's blankedForHash decodes every file it touches as UTF-8 with replacement and re-encodes it,
            # so a PNG or an MP4 loses every byte that is not valid UTF-8 before it is hashed. That is not
            # something to copy on principle - it makes two different binaries hash the same - but the id it
            # produces is the one eon has published, and reproducing a published id exactly is the whole
            # reason this branch exists. Declared in products.json with the defect written beside it.
            data = data.decode("utf-8", "replace").encode("utf-8")
        for b in blanks:
            if b.get("file") != rel:
                continue
            data = re.sub(b["regex"].encode("utf-8"), b["replace"].encode("utf-8"), data)
        h.update(rel.encode("utf-8"))
        h.update(b"\0")
        h.update(data)
    return str(fp.get("prefix") or "") + h.hexdigest()[: int(fp.get("hex") or 8)]


def server_id(webdir, product=None):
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
    spec = _spec_for(product) if product else product_spec
    files = _walk_roots([webdir], ".", None, ["_*"])
    if not files:
        # A product that ships no host config has no server bytes to identify. "none" is a value, not a
        # blank: a guard reading the pair can tell "this product has none" from "nobody computed it".
        return "none"
    h = hashlib.sha256()
    for rel, path in sorted(files):
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(open(path, "rb").read()).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:7]


def _missing_root(root):
    """Say where the tree lives, not only that it is absent.

    A tool that cannot run should say where it can. FORGE's build id is derived over public/ in
    aethongroup/forge, and running that derivation in aethon-desktop - where only a nightly mirror of the
    served bytes lives - used to answer "names the root public and it is not in this tree", which reads
    like a broken declaration. The declaration is fine; the checkout is the wrong one, and it says so.
    """
    owner = (product_spec.get("owner") or "").strip()
    if owner and owner not in ("this repo", "aethon-desktop"):
        sys.exit("FAIL: %s's web tree lives in %s, not in this checkout (the declared root %s is not here). "
                 "Run this where %s is checked out." % (product_name, owner, root, owner))
    sys.exit("FAIL: %s names the root %s and it is not in this tree" % (product_name, root))


def _tracked(base):
    """The files git tracks under an absolute path, and the repository root they are relative to.

    The id used to hash whatever was on disk, and on 2026-12-13 that produced three ids from one commit:
    v7bc421d locally, v96fad7b in CI and in a git-archive extraction of the same tree, because an untracked
    build output sat inside the product directory and walked into the hash. A hash of "whatever is on disk"
    is not a fact about the build, and a commit that cannot produce the same id twice is the failure content
    ids exist to prevent. FERRY found it in its own stamper (5ca6542376); this is the shared tool's copy.

    The repository is found from the path rather than assumed to be the one this script runs in, so a
    checked-out work tree anywhere on disk answers for itself - which is what the fleet check uses.
    """
    try:
        top = subprocess.run(["git", "-C", base, "rev-parse", "--show-toplevel"],
                             capture_output=True, check=True).stdout.decode("utf-8", "replace").strip()
    except (OSError, subprocess.CalledProcessError) as e:
        sys.exit("FAIL: %s's tree at %s is not in a git work tree (git rev-parse failed: %s), so the id "
                 "cannot be a fact about the committed bytes. Run this in a checkout - falling back to a "
                 "disk walk would hash untracked files and give the same commit two ids."
                 % (product_name, base, e))
    rel = os.path.relpath(base, top)
    try:
        out = subprocess.run(["git", "-C", top, "ls-files", "-z", "--", rel],
                             capture_output=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError) as e:
        sys.exit("FAIL: git could not list the tracked files of %s (%s), so the id cannot be derived"
                 % (base, e))
    return top, [n for n in out.decode("utf-8", "replace").split("\0") if n]


def _walk_roots(roots, repo_root, excluded, include=None):
    files = []
    for root in roots:
        base = root if os.path.isabs(root) else os.path.join(repo_root, root)
        if os.path.isfile(base):
            files.append((os.path.basename(root), base))
            continue
        if not os.path.isdir(base):
            _missing_root(root)
        if FILE_LIST_FROM:
            # The file list is the source tree's git; the bytes are the ones under `base`. Nothing about the
            # output directory has to be a repository for this to hold.
            fl_base = os.path.abspath(FILE_LIST_FROM)
            top, tracked = _tracked(fl_base)
            listed = set()
            for rel_repo in sorted(tracked):
                src_path = os.path.join(top, rel_repo)
                rel = os.path.relpath(src_path, fl_base).replace(os.sep, "/")
                listed.add(rel)
                if _excluded(rel, excluded):
                    continue
                if include and not _match(rel, include):
                    continue
                path = os.path.join(base, rel)
                if not os.path.isfile(path):
                    sys.exit("FAIL: %s is a tracked file of %s and is not in %s, so this output did not write "
                             "everything the file list says it should - the id would describe a build that is "
                             "missing a file it claims" % (rel, FILE_LIST_FROM, base))
                files.append((rel, path))
            extras = []
            for cur, dirs, names in os.walk(base):
                dirs.sort()
                for n in sorted(names):
                    p = os.path.join(cur, n)
                    rel = os.path.relpath(p, base).replace(os.sep, "/")
                    if rel in listed:
                        continue
                    if _excluded(rel, excluded):
                        continue
                    if include and not _match(rel, include):
                        continue
                    extras.append(rel)
            for rel in sorted(extras):
                sys.stderr.write("note [build-id]: %s is in %s and not in the file list of %s, so it is not part "
                                 "of the id\n" % (rel, base, FILE_LIST_FROM))
            continue
        top, tracked = _tracked(base)
        for rel_repo in sorted(tracked):
            path = os.path.join(top, rel_repo)
            if not os.path.isfile(path):
                continue  # tracked and deleted in the working tree: not part of the committed bytes
            rel = os.path.relpath(path, base).replace(os.sep, "/")
            if _excluded(rel, excluded):
                continue
            if include and not _match(rel, include):
                continue
            files.append((rel, path))
    return files


def _excluded(rel, patterns):
    base = os.path.basename(rel)
    for pat in patterns or []:
        if pat == "_*" and base.startswith("_"):
            return True
        if pat.startswith("i18n/") and pat.endswith("*.js") and rel.split("/")[-2:-1] == ["i18n"] and rel.endswith(".js"):
            return True
        if pat in (base, rel):
            return True
    return False


def _hash_files(files, spec):
    h = hashlib.sha256()
    for rel, path in sorted(files):
        data = open(path, "rb").read()
        for _spec in BUILD_FIELDS:
            if os.path.basename(_spec["file"]) != os.path.basename(rel):
                continue
            _re = re.compile(_spec["regex"].encode("utf-8"))
            def _blank(m):
                whole = m.group(0)
                return whole[:m.start(1) - m.start(0)] + b"vID" + whole[m.end(1) - m.start(0):]
            data = _re.sub(_blank, data)
        if os.path.basename(rel) == "version.json":
            # Blanked whole, not just its id. version.json is a document the stamp WRITES - it is built from
            # the desk package's version and the tree's own id, and the stamper rewrites it end to end (product,
            # version, build, web). Hashing its body made the id depend on a document the id is written into,
            # and on 2026-12-14 that broke the fixed point for LUCID: stamping a tree with its own id changed
            # the shape of this file (source_commit, server and id_def dropped, web added) and re-deriving gave
            # v98269f3 for a tree stamped v15cb1dd. tests/build-id-invariant.mjs named it in three cases.
            # The version this file carries is already in the id from the desk package beside the tree, and
            # every other byte of the tree is hashed on its own account, so nothing ships that this misses.
            data = b"vID"
        elif os.path.basename(rel) == "manifest-files.json":
            # These are hashed now because they ship, and both carry the id, so the value is blanked exactly as
            # the build file's is - an id that hashed itself would depend on itself, which is the circularity
            # that kept version.json out of the walk for three definitions.
            data = re.sub(rb'("build"\s*:\s*")[^"]*(")', rb"\1vID\2", data)
        if os.path.basename(rel) == "manifest-files.json":
            # Its file map is a sha256 of every file in the tree, so hashing it raw made the id depend on
            # itself one level down: measured 2026-12-14, stamping the tree and re-deriving gave a different id
            # every time (cortex vea4de2d then v35c7fb5), which is a derivation that cannot agree with itself.
            # The hashes are blanked and the structure is kept: which files the build listed, and how many. Every
            # byte behind those hashes is hashed on its own account, so nothing ships that this misses.
            data = re.sub(rb'[0-9a-f]{64}', rb"vID", data)
        if os.path.basename(rel) == "index.html":
            meta = (spec.get("meta") or "build").replace("-", r"\-")
            data = re.sub((r'(<meta name="(?:build|' + meta + r')" content=")[^"]*(")').encode(), rb"\1vID\2", data)
            data = re.sub(rb'((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))\?v=[0-9a-z]+', rb"\1?v=vID", data)
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(data).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:7]


def deploy_id(build, server):
    """The id a deployment serves: the served bytes and the shipped worker code, under their own name.

    This is the third name and never "build id" widened. A build id and a deploy id are different facts -
    the served page can stay put while the worker changes, which is exactly the door that made a
    functions-only deploy invisible. LUCID compares build ids because that is all it declares; FORGE
    compares deploy ids because its deployment is a page and a worker.
    """
    h = hashlib.sha256(("served:" + build + "\0worker:" + server + "\0").encode("utf-8"))
    return "v" + h.hexdigest()[:7]


def _spec_for(product):
    """The product's declaration, with the module's globals set to it, or exit saying what it lacks."""
    global product_name, product_spec
    product_name = product
    product_spec = _spec(product)
    if not product_spec.get("served"):
        sys.exit("FAIL: %s declares no web.build.served in products.json, so there is no id to derive" % product)
    return product_spec


def product_ids(product, repo_root):
    """(build, server, deploy) for a product that declares roles, or exit saying what it does not declare."""
    spec = _spec_for(product)
    build = _hash_files(_walk_roots(spec["served"], repo_root, spec.get("excluded")), spec)
    sroots = spec.get("worker") or []
    server = _hash_files(_walk_roots(sroots, repo_root, None, spec.get("worker_include")), spec) if sroots else "none"
    return build, server, deploy_id(build, server)


def tree_commit(repo_root):
    """The commit the bytes came from, printed beside the id.

    An id with no provenance is a number that cannot be argued with. Today two derivations were run in
    checkouts that were behind the repo, and the only way to tell that from a real disagreement was to derive
    the same directories at the older commits and compare - work nobody should have to repeat. The id is
    still the bytes; this line says which bytes, and says "-dirty" when the served or worker roots carry
    uncommitted changes, because a derivation over a dirty tree is not the derivation of a commit.
    """
    try:
        head = subprocess.run(["git", "-C", repo_root, "rev-parse", "--short", "HEAD"],
                              capture_output=True, text=True, timeout=15)
        if head.returncode != 0:
            return "unknown (not a git checkout: %s)" % repo_root
        sha = head.stdout.strip()
        roots = (product_spec.get("served") or []) + (product_spec.get("worker") or [])
        dirty = subprocess.run(["git", "-C", repo_root, "status", "--porcelain", "--"] + roots,
                               capture_output=True, text=True, timeout=15)
        if dirty.returncode == 0 and dirty.stdout.strip():
            return sha + "-dirty"
        return sha
    except Exception as e:
        return "unknown (%s)" % e


product_name = ""
product_spec = {}


if len(sys.argv) == 4 and sys.argv[2] == "--published-pointer":
    # Reading a deployed pointer is not deriving an id from a tree. Reuse the
    # shared reader so one implementation checks all the derived markers.
    reader = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stamp-id.mjs")
    try:
        sys.exit(subprocess.call(["node", reader, "--product", sys.argv[1], "--published-pointer", sys.argv[3]]))
    except OSError as err:
        print("COULD-NOT-RUN: could not start the published-pointer reader: %s" % err, file=sys.stderr)
        sys.exit(3)
if len(sys.argv) == 4 and sys.argv[2] == "--from-tree":
    print(tree_id(sys.argv[3], None, sys.argv[1]))
    sys.exit(0)
if len(sys.argv) == 6 and sys.argv[2] == "--from-tree" and sys.argv[4] == "--def":
    print(tree_id(sys.argv[3], int(sys.argv[5]), sys.argv[1]))
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--from-roots":
    b, sv, dp = product_ids(sys.argv[1], sys.argv[3])
    print("build " + b)
    print("server " + sv)
    print("deploy " + dp)
    print("tree " + tree_commit(sys.argv[3]))
    sys.exit(0)
if len(sys.argv) == 3 and sys.argv[2] == "--current-def":
    print(ID_DEF)
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--server-of":
    print(server_id(sys.argv[3], sys.argv[1]))
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--pair-of":
    # The pair as a release guard should key on it, so no two callers can spell it differently.
    print("build=%s server=%s" % (tree_id(sys.argv[3], None, sys.argv[1]), server_id(sys.argv[3], sys.argv[1])))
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
    sys.exit("usage: build-id.py <product> <url-or-path> | <product> --published-pointer <url-or-dir> | <product> --from-tree <webdir> [--def N] | <product> --from-roots <repo-root> | <product> --server-of <webdir> | <product> --pair-of <webdir> | <product> --current-def")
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
