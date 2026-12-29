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

WHICH FLAG IS THE BUILD ID. --from-tree <served dir> is. It walks every git-tracked file under that directory
with no exclusion list (definition 4), so it answers "what bytes does this tree serve".
--from-roots <repo root> also prints a build line, and on the same tree it prints a different id: it still
applies the product's `excluded` list from products.json, which definition 4 stopped using. Measured on
aethongroup/forge at 93352dc, same tool, same pin:
  --from-tree public  ->  v13bb264   244 files, _headers and _redirects included
  --from-roots .      ->  v90b66e5   241 files, version.json, _headers and _redirects dropped
Both are hashes of the same bytes; the difference is the file set, and _headers/_redirects change what Pages
serves. So: read --from-roots for its server and deploy lines, which have no other source, and take the build
id from --from-tree - which is also the mode release-payload.yml's guard compares against. Until product_ids()
stops passing spec["excluded"], the build line from --from-roots is a definition-2-era number wearing the same
name as the real one.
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
# THE WIDTH OF A CONTENT ID IS ONE DECLARATION, NOT A NUMBER TYPED INTO EACH DERIVATION.
# tools/release/content-id.json holds it, and two other readers already take it from there:
# tools/release/content-id.sh and tools/payload-stamp-check.mjs. This file - which DERIVES the id, three
# ways - was the place still slicing seven, so on 2026-12-27 the declaration said 12 hex while every
# product that bumped a version kept shipping a 7-hex id (measured on e0669719: alhayat-room derived
# v3e85444). Read here, once, and every derivation below slices this.
def _declared_content_id_hex():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "content-id.json")
    try:
        n = int(json.load(open(path, encoding="utf-8"))["hex"])
    except Exception as exc:  # noqa: BLE001 - any failure here is the same finding
        sys.exit("FAIL: the content id's width could not be read from %s (%s); deriving an id at a guessed "
                 "width is how a seven-hex id shipped under a twelve-hex declaration" % (path, exc))
    if not 7 <= n <= 64:
        sys.exit("FAIL: content-id.json declares %d hex, which is not a width this derivation will use" % n)
    return n


CONTENT_ID_HEX = _declared_content_id_hex()


# THE WIDTH IS THE PRODUCT'S, AND THE RECORD DECIDES IT. content-id.json carries a width per product because
# a product that has published keeps the width its packages carry, and "hex" is only the default for a product
# it does not name. This file derived every product at the default, so on 2026-12-29 lucid - recorded at seven then -
# derived twelve hex while its record said seven, and the check that compares a tree with its record had nothing
# to compare against. The record is the width the derivation must emit; a product that wants twelve declares
# twelve. What this file must not do is pick the width itself.
def _declared_widths():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "content-id.json")
    try:
        got = json.load(open(path, encoding="utf-8")).get("products") or {}
    except Exception:  # noqa: BLE001 - the default above already refused an unreadable file
        return {}
    return {k: v for k, v in got.items() if isinstance(v, int)}


PRODUCT_WIDTHS = _declared_widths()


def width_for(product):
    """The width content-id.json records for this product, or the fleet default for one it does not name."""
    w = PRODUCT_WIDTHS.get(product or "")
    if isinstance(w, int) and 7 <= w <= 64:
        return w
    return CONTENT_ID_HEX


def _id_token(width):
    return re.compile(rb'(?<![\w.-])v[0-9a-f]{' + str(width).encode() + rb'}(?![\w.-])')


# THE CARRIER POSITIONS, BY NAME, because an id-shaped token anywhere is not an id. Measured 2026-12-29:
# lucid-web/app.js carries "v4365761" - a seven-hex reference in code, not a carrier - and reading every file
# made a twelve-hex tree look like a half-restamped one and refused its id outright.
CARRIER_FILES = ("sw.js", "index.html", "version.json", "manifest-files.json", "PAYLOAD-STAMP.json")


def _carrier_widths(webdir, spec=None):
    """The hex widths of the v-prefixed ids this tree's own CARRIERS hold, as a set."""
    widths = set()
    wanted = set(CARRIER_FILES)
    build = ((spec or {}).get("web") or {}).get("build") or {}
    if build.get("file"):
        wanted.add(os.path.basename(build["file"]))
    for root, _dirs, files in os.walk(webdir):
        for f in files:
            if f not in wanted:
                continue
            path = os.path.join(root, f)
            try:
                data = open(path, "rb").read()
            except OSError:
                continue
            if b"\x00" in data[:1024]:
                continue
            for m in re.finditer(rb"(?<![\w.-])v([0-9a-f]{7,16})(?![\w.-])", data):
                widths.add(len(m.group(1)))
    return widths


def use_width_for_tree(webdir, spec=None):
    """The width this id is derived at: the width of the ids the tree's own carriers carry.

    THE ID MUST BE A FUNCTION OF THE TREE, NOT OF THE RECORD. Taking the width from content-id.json made the
    record an input to the id - the same mistake as reading the version out of a stamp - and it deadlocked
    lucid: the deploy died on a width the record did not allow, so the site could never serve twelve, so the
    declaration could never be earned. The tree's carriers are the fact about the tree; the record is compared
    afterwards, as its own verdict, and that verdict is what reds a product that widened silently.
    """
    global CONTENT_ID_HEX, ID_TOKEN
    widths = _carrier_widths(webdir, spec)
    if len(widths) > 1:
        sys.exit("COULD-NOT-RUN: the tree carries ids of different widths (%s), so the width of this id is not "
                 "one number. A tree with two widths is a tree that was half restamped, and an id derived here "
                 "would match neither." % ", ".join(str(w) for w in sorted(widths)))
    if len(widths) == 1:
        w = widths.pop()
        if w != CONTENT_ID_HEX:
            CONTENT_ID_HEX = w
            ID_TOKEN = _id_token(w)
        return w
    # NO ID IN THE TREE IS A FIRST STAMP, NOT A SILENT DEFAULT. Said out loud, because an id derived at a width
    # nothing carried is an id nobody can check: the fallback is named rather than assumed.
    print("note: %s carries no id of its own, so this id is derived at the declared default of %d hex - nothing in "
          "the tree carried a width to read" % (webdir, CONTENT_ID_HEX), file=sys.stderr)
    return CONTENT_ID_HEX


def use_width_for(product):
    """Set the derivation's width from the product's record, and rebuild the token shape that depends on it.

    Called wherever a product is resolved, because every derivation below slices the module's width: the tree
    id's fallback, the server id, the file hash, the deploy id and the regex that blanks id-shaped tokens out of
    the hashed bytes. A width that moves without the token moving blanks the wrong number of characters - which
    is how a twelve-hex id was hashed as its first seven plus five left behind (2026-12-27).
    """
    global CONTENT_ID_HEX, ID_TOKEN
    w = width_for(product)
    if w != CONTENT_ID_HEX:
        CONTENT_ID_HEX = w
        ID_TOKEN = _id_token(w)
    return w

ID_DEF = 6
# Definition 5 says a provenance record is metadata about a pack, not the pack, and leaves it out of the id.
# Definition 4's rule - every byte that ships, and a file is out only if git does not track it - is right
# about content and wrong about records: <packs>/provenance/<locale>.provenance.json describes a pack, is
# written by a tool, and changes whenever the record is reshaped. On 2026-12-22 three commits that touched
# nothing but those records moved PRISM's served id twice, and a label ended up over bytes nobody built
# (bca0c2406 added the sidecars, aad93bcd2 moved them, 1b2d58b51 reshaped them). A version is spent when a
# tree under it is served, so a metadata commit spending a version is a defect, not a cost.
#
# The exclusion is a shape in this file, not a list in products.json: a path whose parent directory is named
# provenance and whose name ends .provenance.json. Nothing a page runs can be named that by accident, and a
# hand-maintained list is exactly what definition 4 exists to retire - a list is how LUCID's i18n packs
# changed shipped bytes without moving the id.
#
# THE EXCLUSION IS NOT A PROPERTY OF DEFINITION 5, AND GATING IT ON THE NUMBER WAS THE SAME DEFECT ONE LEVEL UP.
# A record was never app bytes at any number, so leaving it in at 4 was an omission, not a definition. Measured
# 2026-12-25: stamping the 104 records with a digest of the pack each describes moved LUCID's id from v8ad3799 to
# vfc35c7b while not one served byte changed - and every translation fill writes records, so every fill would
# have spent the app's identity and forced a rebuild and a re-release for a change that never touched the app.
# The exclusion now applies at every number, including the pinned 4 that LUCID carries and the def_n=0 walk that
# product_ids uses for --from-roots, where it had never applied at all.
#
# The number still travels with the id, and it still says what an id is comparable with: an id derived before
# this line counted records at 4 and 5, one derived after it does not at any number, so the two are not
# comparable even when they carry the same number. That is why ID_DEF moves to 6 rather than staying at 5 - a
# rule change that alters the file set is a new definition, not a silent correction inside an old one.
#
# Definition 5 also retires definition 3's mixing of the product version into the id, and the reason is the one
# that made definition 3 look necessary: on 2026-12-11 LUCID's newest release and its live site carried one id
# under two versions. Mixing the label in does stop that, and it also makes a label-only move mint a new id -
# 1.0.152 and 1.0.153 both carrying vc7d738d is the harmless direction, and a rule that refuses it would be
# wrong. An id identifies bytes; a number that moves over identical bytes is a label, not a build.
#
# IDS ARE NOT COMPARABLE ACROSS THIS LINE. Every id computed before definition 5 counted the records and, from
# definition 3 on, mixed the version in; every id after it does neither, so one tree can carry two ids that
# differ only by this rule. A stamp records the number it was computed under (version.json's id_def), and a
# comparison across two numbers is not a drift.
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
# The same fact can arrive as an environment variable, because a built served tree has several callers -
# the payload chain, the stamp assertions, the bytes guard - and each of them would otherwise need its own
# flag. BUILD_ID_FILELIST names the SOURCE tree whose git holds the file list; the bytes still come from
# --from-tree. Without this a built tree is refused by every caller that was not told separately.
if not FILE_LIST_FROM and os.environ.get("BUILD_ID_FILELIST"):
    FILE_LIST_FROM = os.environ["BUILD_ID_FILELIST"]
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


def _is_provenance_record(rel):
    """A record that describes a pack, not the pack: <packs>/provenance/<locale>.provenance.json.

    Every definition leaves these out of the id (see the comment on ID_DEF): a record describes a pack, it is
    not bytes a page runs, and gating that on the number left it in at 4. The test is the path's shape, so no
    product declares anything and no shipped page can be excluded by a name somebody typed.
    """
    parts = rel.replace(os.sep, "/").split("/")
    return len(parts) >= 2 and parts[-2] == "provenance" and parts[-1].endswith(".provenance.json")


def _excluded(rel, patterns):
    return _match(rel, patterns)


def _version_sources(webdir, product):
    """Where a tree's version can honestly be read: its own files first, then what sits beside it.

    The id mixes the product version into the hash of the bytes, so WHERE the version is read decides the id.
    Until 2026-12-21 the desk package beside the tree came first, which meant the id of a tree depended on a
    file outside that tree - and on 2026-12-21 that produced a refusal nobody could explain: asked for CORTEX's
    id, this tool looked in /tmp/orion/cortex/cortex/desk-src/package.json, a path with the product name twice,
    because one half of it was joined from outside and the outside path already ended in the product name.
    CORTEX could not be given an id at all while cortex/site-src/package.json sat in the tree carrying 5.162.16.

    So the order is now: the tree's own version.json, then the tree's own package.json, then the desk package
    beside it. A version document that exists but carries no version falls through - that empty file is a real
    state, written by a payload pack that does not own the number.

    The desk package stays in the list because it is what the stamp writes version.json FROM, and a tree that
    has been stamped but not yet written keeps its number there. It is last now, so it can only answer when the
    tree has no version of its own to give.
    """
    # PACKAGE.JSON IS THE AUTHORITY; VERSION.JSON IS OUTPUT. version.json is what the stamp WRITES, and it is
    # gitignored in every tree that has one, so reading it first made the id depend on a file the repository
    # does not carry. Measured 2026-12-29 on cortex/site-src: with a stale version.json (5.162.41, written by
    # an older stamp) the derivation gave v419ee3682b11; with version.json absent - a fresh clone - it gave
    # v125da7e8b5c4, which is what the carriers in the tree and the live host both serve. The stamped clone was
    # the wrong one, and it was wrong because the id was read out of a stamp instead of out of the package.
    out = []
    # THE PRODUCT TABLE NAMES THE AUTHORITY: products.json's version_from is the package.json that owns the
    # number, and it is read first. For CORTEX that is cortex/site-src/package.json while the served directory
    # is cortex/site-src/public, so a package.json looked for inside the served directory is not there at all -
    # the declaration is the only thing that knows where the number lives.
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        declared = (json.load(open(os.path.join(here, "products.json"), encoding="utf-8")).get(product or "") or {}).get("version_from") or ""
    except Exception:  # noqa: BLE001 - an unreadable table falls through to the files beside the tree
        declared = ""
    # THE DECLARED AUTHORITY IS A PATH IN THIS REPOSITORY, SO IT ONLY ANSWERS FOR THIS REPOSITORY'S OWN TREES.
    # Read as an absolute path it answered for a COPY of a tree too, and that broke the property the room's
    # pointer test exists for: the room's authority is alhayat-room/app/version.json, its page label lives in
    # that file, and deriving a copy of app/ took the label from the repository's copy instead of the one in
    # front of it - so moving the label moved nothing (measured 2026-12-29, tests/build-id-pointer-label.mjs:
    # v42de47d7eec5 before and after). A tree outside this checkout is derived from its own files.
    # three levels up from tools/release/build-id.py: the file, its directory, tools/, and then the repository
    repo_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    if declared:
        declared_abs = declared if os.path.isabs(declared) else os.path.join(repo_root, declared)
        wd = os.path.abspath(webdir)
        # AND IT ANSWERS ONLY FOR THE TREE IT DECLARES. version_from is the SITE's package - cortex/site-src/
        # package.json - while the product also builds cortex/desk-src/app, whose own number is 5.162.35 and whose
        # carriers say v5c98658cc005. Reading the site's authority for the desk tree stamped the site's version
        # into the desktop shell, so the build wrote four carriers the repository does not hold and build-id-
        # invariant's "the build is the committed tree, twice" went red on a correct commit (measured 2026-12-29).
        # The declaration applies to a tree it sits in, or beside in the same source directory - not to a sibling
        # tree that carries its own number.
        if os.path.exists(declared_abs) and wd.startswith(repo_root + os.sep) and (
                declared_abs.startswith(wd + os.sep) or declared_abs.startswith(os.path.dirname(wd) + os.sep)):
            out.append(declared_abs)
    out += [os.path.join(webdir, "package.json"), os.path.join(webdir, "version.json")]
    for d in (os.path.abspath(FILE_LIST_FROM) if FILE_LIST_FROM else None,
              os.path.dirname(os.path.abspath(webdir))):
        if d:
            cand = os.path.join(d, "package.json")
            if os.path.exists(cand):
                out.append(cand)
    try:
        here = os.path.dirname(os.path.abspath(__file__))
        products = json.load(open(os.path.join(here, "products.json"), encoding="utf-8"))
        body = products.get(product) if product else None
        desktop = (body or {}).get("desktop") or {}
        desk = desktop.get("dir") or ""
        if desk:
            out.append(os.path.join(os.path.dirname(os.path.abspath(webdir)), desk, "package.json"))
    except Exception:
        pass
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
    use_width_for_tree(webdir, spec)
    if spec.get("fingerprint"):
        return _fingerprint_id(webdir, spec)
    # No exclusion list. A file in the served tree is left out of the id only when git does not track it, which
    # _walk_roots already enforces - the product's "excluded" entry is still read by nothing here on purpose, so
    # a lane cannot put a shipped file back outside the id by adding a pattern to products.json.
    d = definition or spec.get("id_def") or ID_DEF
    files = _walk_roots([webdir], ".", [], def_n=d)
    # THE POINTER IS NOT PAGE BYTES. apk.json says which bytes a cut published, so it is data the site serves,
    # not part of the page: a page's identity must not move because a pointer was written beside it, or the
    # pointer workflow's deploy collides with the served id under an unchanged label on every release.
    skip_names = {str(n) for n in (spec.get("not_page_bytes") or [])}
    if skip_names:
        files = [(rel, path) for rel, path in files
                 if os.path.basename(rel.replace(os.sep, "/")) not in skip_names]
    if not files:
        sys.exit("FAIL: the web tree %s holds no files, so it has no id" % webdir)
    base = _hash_files(files, spec)
    if 3 <= d < 5:
        # The version has to come from a source the STAMP DOES NOT WRITE, or the id depends on itself one
        # level up: the stamp writes web/version.json from the desk package beside the tree, so reading the
        # version back out of version.json made every stamp move the id (LUCID web deploy 48806724027, three
        # invariant cases, all the same cause). The desk package.json is the source; version.json is only the
        # fallback for a tree pulled back from a live site, where no package exists and the two already agree.
        ver = ""
        for cand in _version_sources(webdir, product):
            try:
                doc = json.load(open(cand, encoding="utf-8")) or {}
                # A version document can carry two numbers. "version" is the app's - for the room it is the
                # APK's versionName, moved by the Android publish - and "webVersion" is the label the page
                # itself carries. The id names the PAGE, so the label mixed in here is webVersion whenever the
                # document has one; a document with only "version" is read as before, which is every other
                # product today.
                #
                # Measured 2026-12-16: the 1.5.20 APK publish wrote the pointer into alhayat-room/app/version.json
                # and moved its "version" from 1.5.18 to 1.5.20, and that alone took the room's web tree from
                # vaa9248f to v9e0a206 while the site served vaa9248f under the same 1.5.20 label. The deploy
                # refused on the collision and the feed sat on main while no phone was offered the release. The
                # pointer is data the site serves; the page's bytes had not moved, so its id must not move either.
                ver = str(doc.get("webVersion") or doc.get("version") or "").strip()
            except Exception:
                ver = ""
            if ver:
                break
        if not ver:
            # The candidates, not only the verdict. On 2026-12-15 this refused in CI while the same call
            # succeeded by hand, and the message named neither path it had looked in, so the next hour went
            # into guessing which of the two was different. A refusal that lists what it tried is evidence;
            # one that says only what it did not find is another run.
            tried = ", ".join("%s (%s)" % (c, "no such file" if not os.path.exists(c) else "no version field")
                              for c in _version_sources(webdir, product))
            sys.exit("FAIL: no readable version beside %s (desk package or version.json), so its definition-%d id "
                     "cannot be derived. Looked in: %s" % (webdir, d, tried))
        mixed = hashlib.sha256((base + "\0" + ver).encode("utf-8")).hexdigest()
        return "v" + mixed[:CONTENT_ID_HEX]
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
    # eon keeps a per-product blank rule, and the generic id-shape pass does not replace it: the literal it
    # blanks is var VER='...', which is a version string, not a v-plus-seven-hex id. Blanking by shape cannot
    # see it, so deleting this would make eon's id depend on the version literal it writes into its own tree.
    # Every other product's list is empty, which is exactly the state the shape rule exists to make safe.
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
    # THE FALLBACK IS THE DECLARATION TOO. It was a literal 8, so a fingerprint block that named no width
    # derived eight hex while content-id.json said twelve - which is exactly how eon's web release cut refused
    # twice on 2026-12-27: the zip's version.json said build a76bb431204e and the tag would have been named
    # va76bb431.
    return str(fp.get("prefix") or "") + h.hexdigest()[: int(fp.get("hex") or CONTENT_ID_HEX)]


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
    use_width_for_tree(webdir)
    files = _walk_roots([webdir], ".", None, ["_*"])
    if not files:
        # A product that ships no host config has no server bytes to identify. "none" is a value, not a
        # blank: a guard reading the pair can tell "this product has none" from "nobody computed it".
        return "none"
    h = hashlib.sha256()
    for rel, path in sorted(files):
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(open(path, "rb").read()).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:CONTENT_ID_HEX]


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


def _walk_roots(roots, repo_root, excluded, include=None, def_n=0):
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
                if _excluded(rel, excluded) or _is_provenance_record(rel):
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
                    if _excluded(rel, excluded) or _is_provenance_record(rel):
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
            if _excluded(rel, excluded) or _is_provenance_record(rel):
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


# The shape of a build id, and the one place every hashed file is normalised through it. A product's id is
# "v" and seven hex digits; any token of that shape in any hashed file is a stamp, wherever it sits and
# whatever the product declared. Enumerating fields per product is what lets a carrier arrive unnoticed:
# measured 2026-12-15, eon was the only product with a blank rule and every other product's list was empty,
# so the next product to write its id into a new file would have made the derivation depend on its own stamp
# and gone red with nothing to fix. Blanking the shape instead of the field cannot have that gap.
#
# The trade, deliberate: this also blanks a literal of that shape that is NOT a stamp. ident-web/build.mjs
# carries v0000000, a constant, and blanking it makes the id blind to that one literal changing. Measured
# 2026-12-15, it moved IDENT's id from vb064e65 to vc171b8c the moment this rule arrived, and that is the
# cost accepted: an id blind to one constant is cheaper than a rule an undeclared carrier can defeat, and
# --audit-normalisation below names every token this blanks, so the blind spot is printed rather than silent.
# THE TOKEN'S WIDTH IS THE DECLARATION TOO. Typed as seven, a twelve-hex id was not blanked whole - the scan
# matched its first seven characters and left the remaining five in the hash, so an id could never agree with
# the bytes that carry it.
ID_TOKEN = _id_token(CONTENT_ID_HEX)


def _normalise(rel, data, spec):
    """One hashed file's bytes with every id-bearing token blanked. The hash and the audit both call this,
    so what the audit reports is what the derivation actually does."""
    data = ID_TOKEN.sub(b"vID", data)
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
        # Out whole, like version.json, and for the same reason: the stamp generates the document end to end.
        # Field-blanking it (its build value, then its 64-hex hashes) still left its STRUCTURE in the id - the
        # list of files and how many - and that list is a walk of the disk, so it described the machine rather
        # than the commit. Measured 2026-12-14: the committed CORTEX tree derived v1bf74d5 on the machine that
        # stamped it (268 files, the 104 generated i18n packs included) and v8c7048a in a fresh clone (164,
        # the tracked files only), and every deploy refused at guard-build-stamp. Nothing goes unchecked by
        # this: the manifest is a claim about the tree, and tools/live-web/check-manifest-hashes.mjs is what
        # checks that claim against the bytes, which a hash of the manifest could never do.
        data = b"vID"
    if os.path.basename(rel) == "index.html":
        meta = (spec.get("meta") or "build").replace("-", r"\-")
        data = re.sub((r'(<meta name="(?:build|' + meta + r')" content=")[^"]*(")').encode(), rb"\1vID\2", data)
        data = re.sub(rb'((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))\?v=[0-9a-z]+', rb"\1?v=vID", data)
    return data

def _hash_files(files, spec):
    h = hashlib.sha256()
    for rel, path in sorted(files):
        data = _normalise(rel, open(path, "rb").read(), spec)
        h.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(data).hexdigest().encode("ascii") + b"\0")
    return "v" + h.hexdigest()[:CONTENT_ID_HEX]


def audit_normalisation(webdir, product):
    """Every id-shaped token in a hashed tree that the normalisation does NOT blank.

    The carrier comparison cannot see this: it asks whether a tree carries the id its bytes derive, and a
    token that survives normalisation is part of the derivation, so the two agree while the id depends on a
    stamp. This walks the same files the id is derived from, runs the same _normalise, and reports what is
    left. Exit 0 when nothing is left, 1 when a token survives, 3 when the tree holds no files.
    """
    spec = _spec_for(product) if product else product_spec
    use_width_for_tree(webdir)
    files = _walk_roots([webdir], ".", [])
    if not files:
        print("NOT MEASURED: %s holds no tracked files, so there is nothing to audit" % webdir)
        return 3
    left = []
    for rel, path in sorted(files):
        normalised = _normalise(rel, open(path, "rb").read(), spec)
        found = sorted({t.decode("ascii") for t in ID_TOKEN.findall(normalised)})
        if found:
            left.append((rel, found[:5]))
    if left:
        print("FAIL: %d file(s) in %s carry an id-shaped token the normalisation does not blank, so the id depends on a stamp:" % (len(left), webdir))
        for rel, toks in left[:20]:
            print("  %s  %s" % (rel, ", ".join(toks)))
        return 1
    print("ok: every id-shaped token in %s is blanked before it is hashed (%d files)" % (webdir, len(files)))
    return 0


def audit_fleet(root):
    """The audit over every product that claims a content-addressed id, from products.json.

    Driven by the declaration rather than by a list in the workflow: a product that flips content_addressed
    is audited the next time this runs, and a tree whose owner repository is not checked out is reported as
    not measured instead of passing quietly.
    """
    import json as _json
    prods = _json.load(open(os.path.join(root, "tools", "release", "products.json")))
    rc = 0
    measured = not_here = 0
    for name in sorted(prods):
        if name.startswith("_"):
            continue
        web = (prods[name] or {}).get("web") or {}
        build = web.get("build") or {}
        if not build.get("content_addressed"):
            continue
        for rel in build.get("served") or []:
            d = os.path.join(root, rel)
            if not os.path.isdir(d):
                print("NOT MEASURED: %s served root %s is not in this checkout" % (name, rel))
                not_here += 1
                continue
            print("-- %s (%s)" % (name, rel))
            r = audit_normalisation(d, name)
            measured += 1
            if r == 1:
                rc = 1
    print("audit: %d tree(s) measured, %d not in this checkout" % (measured, not_here))
    return rc


def _audit_self_test():
    """Two cases, and the first is a planted failure the audit must refuse.

    The audit reads the same walk and the same normaliser as the id, so the only way it can fail on a real
    tree is if the normalisation stops covering a token - which is exactly the edit a future lane makes and
    nobody notices. The failure case narrows ID_TOKEN for the length of one call, which is the smallest
    change that reproduces that edit without adding a knob the product could be run with.
    """
    import tempfile, subprocess
    fails = 0
    def ok(m):
        print("PASS self-test: " + m)
    def bad(m):
        nonlocal fails
        fails += 1
        print("SELF-TEST FAIL: " + m)
    def tree(body):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "tree"))
        open(os.path.join(d, "tree", "page.html"), "w").write(body)
        subprocess.run(["git", "-C", os.path.join(d, "tree"), "init", "-q"], check=False)
        subprocess.run(["git", "-C", os.path.join(d, "tree"), "add", "-A"], check=False)
        return d, os.path.join(d, "tree")
    d, t = tree('<meta name="build" content="vabc123456789">\n')
    rc = audit_normalisation(t, None)
    ok("a stamped page passes: the token is blanked before it is hashed") if rc == 0 else bad("a stamped page wanted 0, got %d" % rc)
    real = globals()["_normalise"]
    narrow = re.compile(rb'(?<![\w.-])v[0-9a-f]{9}(?![\w.-])')
    def stops_covering(rel, data, spec):
        # the edit this guards against: the normaliser stops blanking a shape the audit still looks for
        return narrow.sub(b"vID", data)
    globals()["_normalise"] = stops_covering
    try:
        rc = audit_normalisation(t, None)
    finally:
        globals()["_normalise"] = real
    ok("the audit refuses a tree when the rule stops covering the id shape") if rc == 1 else bad("wanted 1, got %d" % rc)
    return 0 if not fails else 1


def _id_width_self_test():
    """Every path in this file derives twelve hex, and none of them can quietly go back to seven.

    The defect this exists for: content-id.json declared 12 on 2026-12-27 and this file kept slicing 7, so
    a product that bumped a version shipped a 7-hex id under a 12-hex declaration (measured on e0669719:
    alhayat-room derived v3e85444). A fixture that only checked the declaration would have passed the whole
    time, so the checks below are about the DERIVATIONS, not the number they are supposed to read.
    """
    fails = 0
    ROOT_FOR_TEST = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

    def ok(m):
        print("PASS id-width: " + m)

    def bad(m):
        nonlocal fails
        print("FAIL id-width: " + m)
        fails += 1

    if CONTENT_ID_HEX >= 12:
        ok("the one declaration reads %d hex" % CONTENT_ID_HEX)
    else:
        bad("the one declaration reads %d hex; twelve is the floor this derivation ships at" % CONTENT_ID_HEX)

    # No derivation may slice a literal. A number typed beside a hash is how the two numbers drifted apart.
    src = open(os.path.abspath(__file__), encoding="utf-8").read()
    literals = re.findall(r'"v"\s*\+\s*[A-Za-z_][A-Za-z0-9_.]*\[\s*:\s*(\d+)\s*\]'
                          r'|hexdigest\(\)\[\s*:\s*(\d+)\s*\]', src)
    short = sorted({int(a or b) for a, b in literals if int(a or b) < CONTENT_ID_HEX})
    if short:
        bad("this file still slices a literal width of %s, which is below the declared %d" % (short, CONTENT_ID_HEX))
    else:
        ok("no derivation slices a literal narrower than the declaration")

    d = deploy_id("buildvalue", "servervalue")
    if re.fullmatch(r"v[0-9a-f]{%d}" % CONTENT_ID_HEX, d):
        ok("the deploy id is %d hex (%s)" % (CONTENT_ID_HEX, d))
    else:
        bad("the deploy id is %r, not v plus %d hex" % (d, CONTENT_ID_HEX))

    # A real derivation, through the real product table, on a tree this test builds.
    import tempfile
    import subprocess
    with tempfile.TemporaryDirectory() as t:
        open(os.path.join(t, "_worker.js"), "w").write("export default {}\n")
        open(os.path.join(t, "index.html"), "w").write("<!doctype html>\n")
        # the file list comes from git in this tool, so the fixture is a work tree, not a directory
        for cmd in (["git", "init", "-q", "."], ["git", "add", "."],
                    ["git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "fixture"]):
            subprocess.run(cmd, cwd=t, capture_output=True)
        out = subprocess.run([sys.executable, os.path.abspath(__file__), "eon", "--server-of", t],
                             capture_output=True, text=True)
        got = (out.stdout or "").strip()
        if re.fullmatch(r"v[0-9a-f]{%d}" % CONTENT_ID_HEX, got):
            ok("--server-of derives %d hex (%s)" % (CONTENT_ID_HEX, got))
        else:
            bad("--server-of derived %r (stderr: %s)" % (got, (out.stderr or "").strip()[:200]))

    # THE DECLARED AUTHORITY ANSWERS ONLY FOR ITS OWN TREE. cortex declares cortex/site-src/package.json, and the
    # product also builds cortex/desk-src/app, whose own number is different. Reading the site's package for the
    # desk tree stamped the site's version into the desktop shell and the build wrote four carriers the repository
    # does not hold (measured 2026-12-29, build-id-invariant "the build is the committed tree, twice").
    site_sources = _version_sources(os.path.join(ROOT_FOR_TEST, "cortex", "site-src", "public"), "cortex")
    desk_sources = _version_sources(os.path.join(ROOT_FOR_TEST, "cortex", "desk-src", "app"), "cortex")
    if site_sources and site_sources[0].endswith(os.path.join("cortex", "site-src", "package.json")):
        ok("the site tree reads the declared authority first")
    else:
        bad("the site tree did not read its declared authority first (%r)" % (site_sources[:1],))
    if desk_sources and desk_sources[0].startswith(os.path.join(ROOT_FOR_TEST, "cortex", "desk-src", "app")):
        ok("the desk tree reads its own number, not the site's declaration")
    else:
        bad("the desk tree read the site's declared authority (%r) - that stamps the site's version into the shell"
            % (desk_sources[:1],))

    # THE WIDTH IS THE PRODUCT'S, NOT THE FLEET'S. These three used to assert one number for everything, which
    # is how lucid - recorded at seven - derived twelve while its own record said seven, and the check that
    # compares a tree with its record had nothing to compare against. They assert the resolved width now.
    for product, want in sorted(PRODUCT_WIDTHS.items()):
        if width_for(product) != want:
            bad("%s is recorded at %d hex and the derivation resolves %d" % (product, want, width_for(product)))
        else:
            ok("%s resolves its recorded width, %d hex" % (product, want))
    if width_for("a-product-the-record-does-not-name") != CONTENT_ID_HEX:
        bad("a product the record does not name did not fall back to the declared default")
    else:
        ok("a product the record does not name falls back to the declared %d hex" % CONTENT_ID_HEX)
    # The token shape follows the product: a seven-hex product's id must be blanked whole, not matched to seven
    # characters of a twelve-hex one and left with five behind.
    saved_width = CONTENT_ID_HEX
    try:
        use_width_for("lucid")
        if CONTENT_ID_HEX != width_for("lucid"):
            bad("resolving lucid left the module width at %d" % CONTENT_ID_HEX)
        seven = "v" + "a" * CONTENT_ID_HEX
        if not ID_TOKEN.fullmatch(seven.encode()):
            bad("the token no longer matches a %d-hex id after the width moved" % CONTENT_ID_HEX)
        else:
            ok("the token is rebuilt at the resolved width (%d hex)" % CONTENT_ID_HEX)
    finally:
        globals()["CONTENT_ID_HEX"] = saved_width
        globals()["ID_TOKEN"] = _id_token(saved_width)
    return 0 if not fails else 1


def deploy_id(build, server):
    """The id a deployment serves: the served bytes and the shipped worker code, under their own name.

    This is the third name and never "build id" widened. A build id and a deploy id are different facts -
    the served page can stay put while the worker changes, which is exactly the door that made a
    functions-only deploy invisible. LUCID compares build ids because that is all it declares; FORGE
    compares deploy ids because its deployment is a page and a worker.
    """
    h = hashlib.sha256(("served:" + build + "\0worker:" + server + "\0").encode("utf-8"))
    return "v" + h.hexdigest()[:CONTENT_ID_HEX]


def _spec_for(product):
    """The product's declaration, with the module's globals set to it, or exit saying what it lacks."""
    global product_name, product_spec
    product_name = product
    product_spec = _spec(product)
    use_width_for(product)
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
    # shared reader so one implementation checks all the derived markers. It is
    # tools/release/read-build-id.mjs, not stamp-id.mjs: that file writes the id
    # now, and the pointer mode went with the rewrite on 2026-12-22 (07d7556eb).
    reader = os.path.join(os.path.dirname(os.path.abspath(__file__)), "read-build-id.mjs")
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
if len(sys.argv) == 3 and sys.argv[2] == "--resolved-def":
    # THE DEFINITION THIS PRODUCT IS ACTUALLY STAMPED UNDER, not the tool's newest one. A product's
    # products.json entry declares its id_def and _walk_roots resolves exactly that (definition or
    # spec.id_def or ID_DEF); --current-def answers a different question, "what is the newest definition
    # this tool knows", and the two stopped being the same number on 2026-12-22 when ID_DEF moved to 5
    # for PRISM alone. LUCID's web deploy compared its declaration (4) against --current-def (5) and
    # refused every deploy with "which definition stamped this build cannot be answered", while its own
    # derivation was definition 4 and its id was a definition-4 id. A guard that asks the wrong question
    # reports a fault that is not there, so this flag answers the one the guard needs.
    _products = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "products.json"), encoding="utf-8"))
    _p = sys.argv[1]
    if _p not in _products:
        sys.exit("FAIL: products.json has no %s entry" % _p)
    _spec = ((_products[_p].get("web") or {}).get("build") or {})
    print(_spec.get("id_def") or ID_DEF)
    sys.exit(0)
if len(sys.argv) == 3 and sys.argv[2] == "--current-def":
    print(ID_DEF)
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--server-of":
    print(server_id(sys.argv[3], sys.argv[1]))
    sys.exit(0)
if len(sys.argv) == 4 and sys.argv[2] == "--audit-normalisation":
    sys.exit(audit_normalisation(sys.argv[3], sys.argv[1]))
if len(sys.argv) == 3 and sys.argv[1] == "--audit-fleet":
    sys.exit(audit_fleet(sys.argv[2]))
if len(sys.argv) == 2 and sys.argv[1] == "--id-width-self-test":
    sys.exit(_id_width_self_test())
if len(sys.argv) == 2 and sys.argv[1] == "--audit-self-test":
    sys.exit(_audit_self_test())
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
    print("v" + commit[:CONTENT_ID_HEX])
    sys.exit(0)
if len(sys.argv) != 3:
    sys.exit("usage: build-id.py <product> <url-or-path> | <product> --published-pointer <url-or-dir> | <product> --from-tree <webdir> [--def N] | <product> --from-roots <repo-root> | <product> --server-of <webdir> | <product> --pair-of <webdir> | <product> --current-def | <product> --resolved-def")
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
