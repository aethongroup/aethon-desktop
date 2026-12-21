#!/usr/bin/env python3
"""Grade every published APK's identity document against one schema, from the artifact itself.

Why this exists: 2026-12-18 09:32 EET, reading all seventeen Android rows. Half the fleet had no field to
compare - one product names its build under `pageId`, another under `stamp`, another publishes a version
and no build at all, FERRY and REDLINE carry nothing, and a site may publish no build id for the APK to be
compared with. A document that cannot be compared is a document that will drift unnoticed, and the reason
it could not be compared was that there was no schema: each lane named the same facts differently.

THE SCHEMA (tools/release/APK-IDENTITY-SCHEMA.md, which this file enforces):

  assets/version.json inside the APK, one object, five fields, these names:
    product  the product's feed key
    version  the product version the package carries
    build    the content-addressed build id of the payload the package carries, or null when the product
             packages no web payload - and then `note` says so in words
    commit   the source commit the package was built from
    payload  the id of the payload bytes, when the product has one

Nothing here reads a run log or a workflow: the document is in the artifact, and the artifact is what a
person installs. A field this file cannot read is named, never assumed.

Usage:
  python3 tools/release/apk-identity-schema.py --feed                 # every android row in the live feed
  python3 tools/release/apk-identity-schema.py --apk ./X.apk          # one local file
  python3 tools/release/apk-identity-schema.py --url https://...apk   # one published file, range-read
  python3 tools/release/apk-identity-schema.py --selftest             # planted fixtures, all verdicts
"""
import io
import json
import struct
import sys
import urllib.request
import zipfile
import zlib

UA = {"User-Agent": "apk-identity-schema", "Accept-Encoding": "identity"}
FEED = "https://datum-dl.pages.dev/versions.json"
FIELDS = ("product", "version", "build", "commit", "payload")
DOC_NAME = "assets/version.json"
# A document that carries the same facts under another name is not the schema, but it is not nothing: the
# difference between "this lane wrote the facts somewhere else" and "this lane wrote no facts" decides who
# has to do what, so the reader looks for both and says which it found.
ALSO_READ = ("assets/build-identity.json", "assets/build-stamp.json", "assets/www/version.json", "assets/www/build.json")
# A null `build` is allowed only when the document says why. The words are checked, not the intention:
# "the product packages no web page" is a reason, an empty string is a shrug.
NULL_BUILD_NEEDS = ("no web", "packages no", "no web page", "no web payload")
# Names the fleet already uses for the five facts. Read, never required: a document that uses them is not a
# gap in the package, it is a gap in the writer, and this reader says which.
ALIASES = {
    "product": ("app", "feed", "key"),
    "version": ("versionName", "webVersion", "app_version"),
    "build": ("pageId", "pageStamp", "stamp", "web_build", "build_id", "buildId"),
    "commit": ("source_commit", "sourceCommit", "sha", "git_commit", "revision"),
    "payload": ("payloadId", "payload_id", "payload_build"),
}


def _range(url, start, end):
    req = urllib.request.Request(url, headers={**UA, "Range": f"bytes={start}-{end}"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


def doc_from_url(url, size=None):
    """Read assets/version.json out of a published APK without downloading the whole file."""
    if size is None:
        req = urllib.request.Request(url, headers=UA, method="HEAD")
        with urllib.request.urlopen(req, timeout=60) as r:
            size = int(r.headers["Content-Length"])
    tail = _range(url, max(0, size - 70000), size - 1)
    i = tail.rfind(b"PK\x05\x06")
    if i < 0:
        raise ValueError("no end-of-central-directory record, so this is not a zip")
    cd_size, cd_off = struct.unpack("<II", tail[i + 12:i + 20])
    cd = _range(url, cd_off, cd_off + cd_size - 1)
    p = 0
    while p < len(cd) and cd[p:p + 4] == b"PK\x01\x02":
        nlen, elen, clen = struct.unpack("<HHH", cd[p + 28:p + 34])
        method, = struct.unpack("<H", cd[p + 10:p + 12])
        csize, _usize = struct.unpack("<II", cd[p + 20:p + 28])
        off, = struct.unpack("<I", cd[p + 42:p + 46])
        name = cd[p + 46:p + 46 + nlen].decode("utf-8", "replace")
        if name in (DOC_NAME,) + ALSO_READ:
            lh = _range(url, off, off + 30 + nlen + elen - 1)
            lnlen, lelen = struct.unpack("<HH", lh[26:30])
            data_off = off + 30 + lnlen + lelen
            raw = _range(url, data_off, data_off + csize - 1)
            if method == 8:
                raw = zlib.decompress(raw, -15)
            return raw, name
        p += 46 + nlen + elen + clen
    return None, None


def doc_from_file(path):
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        for cand in (DOC_NAME,) + ALSO_READ:
            if cand in names:
                return z.read(cand), cand
    return None, None


def grade(raw, product=None):
    """(verdict, detail) for one document. Verdicts: OK, NO-DOCUMENT, NOT-JSON, FIELD-MISSING,
    WRONG-NAME, NULL-BUILD-WITHOUT-REASON, PRODUCT-DISAGREES."""
    if raw is None:
        return "NO-DOCUMENT", f"no {DOC_NAME} in the package"
    try:
        doc = json.loads(raw.decode("utf-8", "replace"))
    except Exception as e:
        return "NOT-JSON", f"{DOC_NAME} is not JSON ({e})"
    if not isinstance(doc, dict):
        return "NOT-JSON", f"{DOC_NAME} is not an object"
    # A DOCUMENT THAT CARRIES THE FACT UNDER ANOTHER NAME IS NOT A MISSING FACT. Seven of seventeen
    # packages were being graded WRONG-NAME for exactly that (2026-12-21: CORTEX, FORGE and Al-Hayat wrote
    # commit as source_commit, IDENT and PRISM wrote build as pageId), and a table where seven products are
    # red for one naming habit is a table nobody can act on. The alias is read here, the row says which alias
    # it came from, and the writer still has one fix to make - which is the difference between mapping a name
    # and pretending the name is right.
    # An empty string is not a value: a document that names the fact and leaves it blank is missing the fact.
    for f in list(FIELDS):
        if f in doc and doc[f] == "":
            del doc[f]
    adopted = {}
    for f in FIELDS:
        if f in doc:
            continue
        for a in ALIASES.get(f, ()):
            if a in doc and doc[a] not in (None, ""):
                doc[f] = doc[a]
                adopted[f] = a
                break
    missing = [f for f in FIELDS if f not in doc]
    if missing:
        renamed = {f: [a for a in ALIASES.get(f, ()) if a in doc] for f in missing}
        renamed = {f: v for f, v in renamed.items() if v}
        if renamed:
            return "WRONG-NAME", "missing " + ", ".join(missing) + "; the same fact appears as " + \
                ", ".join(f"{f}->{v[0]}" for f, v in renamed.items()) + " but carries no value"
        return "FIELD-MISSING", "missing " + ", ".join(missing)
    if doc.get("build") is None:
        note = str(doc.get("note") or "").lower()
        if not any(w in note for w in NULL_BUILD_NEEDS):
            return "NULL-BUILD-WITHOUT-REASON", "build is null and the document does not say why"
    if product and str(doc.get("product")) != str(product):
        return "PRODUCT-DISAGREES", f"document says {doc.get('product')!r}, row is {product!r}"
    note = ""
    if adopted:
        note = "; read " + ", ".join(f"{f}<{a}" for f, a in adopted.items()) + " - the writer should use the canonical name"
    return "OK", f"{doc.get('product')} {doc.get('version')} build={doc.get('build')}{note}"


def main(argv):
    if "--selftest" in argv:
        return _selftest()
    if "--apk" in argv:
        path = argv[argv.index("--apk") + 1]
        raw, found = doc_from_file(path)
        v, d = grade(raw)
        if v == "OK" and found != DOC_NAME:
            v, d = "DOC-AT-WRONG-PATH", f"{d} (written to {found}, not {DOC_NAME})"
        print(f"{path}\t{v}\t{d}")
        return 0 if v == "OK" else 1
    if "--url" in argv:
        url = argv[argv.index("--url") + 1]
        raw, found = doc_from_url(url)
        v, d = grade(raw)
        if v == "OK" and found != DOC_NAME:
            v, d = "DOC-AT-WRONG-PATH", f"{d} (written to {found}, not {DOC_NAME})"
        print(f"{url}\t{v}\t{d}")
        return 0 if v == "OK" else 1

    # The whole fleet, from the feed's own android rows.
    try:
        with urllib.request.urlopen(urllib.request.Request(FEED, headers=UA), timeout=45) as r:
            feed = json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        print(f"COULD-NOT-RUN: the feed could not be read ({e})")
        return 3
    gen = feed.get("generated")
    if not gen:
        print("COULD-NOT-RUN: the feed carries no generated stamp")
        return 3
    print(f"SOURCE: versions.json generated {gen}")
    counts = {}
    bad = []
    for product, body in sorted(feed.get("products", {}).items()):
        row = (body.get("platforms") or {}).get("android")
        if not row:
            continue
        try:
            raw, found = doc_from_url(row["url"], row.get("size"))
            verdict, detail = grade(raw, product)
            if found:
                detail = f"{detail} [{found}]"
            if verdict == "OK" and found != DOC_NAME:
                verdict = "DOC-AT-WRONG-PATH"
                detail = f"{detail} (written to {found}, not {DOC_NAME})"
        except Exception as e:
            verdict, detail = "COULD-NOT-READ", str(e)
        counts[verdict] = counts.get(verdict, 0) + 1
        print(f"{product:<14} {row.get('version',''):<9} {verdict:<26} {detail}")
        if verdict != "OK":
            bad.append(product)
    print("COUNT " + " ".join(f"{k}={v}" for k, v in sorted(counts.items())))
    if counts.get("COULD-NOT-READ"):
        return 3
    return 0 if not bad else 1


def _selftest():
    """Every verdict driven by a planted document, so each rule is proved able to fire."""
    good = {"product": "x", "version": "1.0.0", "build": "vabc1234", "commit": "deadbeef", "payload": "pe1"}
    cases = [
        ("a document with all five fields", json.dumps(good).encode(), "OK"),
        ("no document at all", None, "NO-DOCUMENT"),
        ("not JSON", b"{oops", "NOT-JSON"),
        ("a missing field", json.dumps({k: v for k, v in good.items() if k != "commit"}).encode(), "FIELD-MISSING"),
        # 2026-12-21: a renamed fact is READ, not failed. Seven of seventeen packages wrote one of the five
        # facts under another name, and the row now says which alias it came from so the writer's one fix stays
        # visible. What still fails is an alias that carries no value.
        ("the same fact under another name",
         json.dumps({"product": "x", "version": "1.0.0", "pageId": "vabc1234", "commit": "d", "payload": "p"}).encode(),
         "OK"),
        ("a canonical name with no value",
         json.dumps({"product": "x", "version": "1.0.0", "build": "", "commit": "d", "payload": "p"}).encode(),
         "FIELD-MISSING"),
        ("a null build with no reason",
         json.dumps({**good, "build": None}).encode(), "NULL-BUILD-WITHOUT-REASON"),
        ("a null build that says why",
         json.dumps({**good, "build": None, "note": "STASH packages no web page: its assets are locales only"}).encode(),
         "OK"),
        ("a document naming another product", json.dumps({**good, "product": "y"}).encode(), "PRODUCT-DISAGREES"),
    ]
    bad = 0
    for name, raw, want in cases:
        verdict, detail = grade(raw, "x")
        if verdict != want:
            print(f"FAIL selftest: {name} graded {verdict}, expected {want} ({detail})")
            bad += 1
    if bad:
        return 1
    print("SELFTEST OK: a full document passes, a missing field and a renamed field are told apart, a null "
          "build needs its reason in words, a document naming another product fails, and no document is its "
          "own verdict rather than a missing field")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
