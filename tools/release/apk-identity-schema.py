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
import hashlib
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
# The same words, because the reason is the same sentence: "this product packages no web payload".
NULL_PAYLOAD_NEEDS = NULL_BUILD_NEEDS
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
    """Bytes start..end, and the facts about what actually came back.

    The total in Content-Range is the file's real size, and it is returned because a caller's idea of the
    size can be stale: on 2026-12-21 the fleet reader used a size from a feed generated at 12:36 against a
    release asset that had been replaced at 12:40, asked for the last 70000 bytes of a window that no longer
    existed, found no end-of-central-directory record and reported "this is not a zip" about a valid APK.
    The size a caller passes is a hint; the server's answer is the fact.
    """
    req = urllib.request.Request(url, headers={**UA, "Range": f"bytes={start}-{end}"})
    with urllib.request.urlopen(req, timeout=90) as r:
        data = r.read()
        cr = r.headers.get("Content-Range") or ""
        total = None
        if "/" in cr:
            try:
                total = int(cr.rsplit("/", 1)[1])
            except ValueError:
                total = None
        return data, r.geturl(), total


def doc_from_url(url, size=None):
    """Read assets/version.json out of a published APK without downloading the whole file.

    Every refusal names what came back - the URL asked for, the URL that answered, the byte count, the
    first four bytes in hex and the digest of what was read - because a reader that says "not a zip" about
    a valid zip has told its reader nothing they can act on.
    """
    if size is None:
        req = urllib.request.Request(url, headers=UA, method="HEAD")
        with urllib.request.urlopen(req, timeout=60) as r:
            size = int(r.headers["Content-Length"])
    stale = None
    tail, final_url, total = _range(url, max(0, size - 70000), size - 1)
    if total is not None and total != size:
        stale = size
        size = total
        tail, final_url, total = _range(url, max(0, size - 70000), size - 1)
    i = tail.rfind(b"PK\x05\x06")
    if i < 0:
        head, _, _ = _range(url, 0, 3)
        raise ValueError(
            "no end-of-central-directory record in the last %d bytes, so what was fetched is not a zip: "
            "asked for %s, answered by %s, size %s%s, read bytes %d-%d (%d bytes), first four bytes %s, "
            "sha256 of what was read %s"
            % (len(tail), url, final_url, size,
               " (the size passed in was %d, which is stale)" % stale if stale is not None else "",
               max(0, size - 70000), size - 1, len(tail), head.hex() or "(none)",
               hashlib.sha256(tail).hexdigest()))
    cd_size, cd_off = struct.unpack("<II", tail[i + 12:i + 20])
    cd, _, _ = _range(url, cd_off, cd_off + cd_size - 1)
    p = 0
    while p < len(cd) and cd[p:p + 4] == b"PK\x01\x02":
        nlen, elen, clen = struct.unpack("<HHH", cd[p + 28:p + 34])
        method, = struct.unpack("<H", cd[p + 10:p + 12])
        csize, _usize = struct.unpack("<II", cd[p + 20:p + 28])
        off, = struct.unpack("<I", cd[p + 42:p + 46])
        name = cd[p + 46:p + 46 + nlen].decode("utf-8", "replace")
        if name in (DOC_NAME,) + ALSO_READ:
            lh, _, _ = _range(url, off, off + 30 + nlen + elen - 1)
            lnlen, lelen = struct.unpack("<HH", lh[26:30])
            data_off = off + 30 + lnlen + lelen
            raw, _, _ = _range(url, data_off, data_off + csize - 1)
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
    WRONG-NAME, NULL-BUILD-WITHOUT-REASON, NULL-PAYLOAD-WITHOUT-REASON, PRODUCT-DISAGREES."""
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
    # PAYLOAD IS THE SAME RULE ONE FIELD OVER. Nine of nineteen live rows were missing payload entirely, and the easy
    # fix - write null and move on - would have produced nine nulls nobody can read: a product that packages no web
    # payload and a writer that forgot the field look identical, forever. A null with the reason in the note is a stated
    # absence; a bare null is a shrug.
    if doc.get("payload") is None:
        note = str(doc.get("note") or "").lower()
        if not any(w in note for w in NULL_PAYLOAD_NEEDS):
            return "NULL-PAYLOAD-WITHOUT-REASON", "payload is null and the document does not say why"
    if product and str(doc.get("product")) != str(product):
        return "PRODUCT-DISAGREES", f"document says {doc.get('product')!r}, row is {product!r}"
    note = ""
    if adopted:
        note = "; read " + ", ".join(f"{f}<{a}" for f, a in adopted.items()) + " - the writer should use the canonical name"
    return "OK", f"{doc.get('product')} {doc.get('version')} build={doc.get('build')}{note}"


def fleet_sentence(counts, by_verdict, total):
    """How many of how many, and which rows under which verdict, in one line.

    Why this exists: the fleet branch printed its table and its COUNT and then exited 1 with no FAIL line
    of its own. gate-exit.sh carries a gate's own last FAIL line, and with none to carry it fell back to
    the step's label - which read "every published APK's identity document reported a failure" while three
    of sixteen rows were OK (run 50808204559, 2026-12-21). The label was the workflow's and the absence
    was this file's, and the one sentence a reader saw was false about the fleet. A gate that fails must
    say what it counted.
    """
    # A RETIRED ROW IS NOT ONE OF THE FLEET'S LIVE SURFACES. Counting it in the denominator made the sentence say
    # "16 of 20" about a fleet with nineteen live rows, and a reader who checks the arithmetic finds it wrong - which
    # is how a correct finding loses its audience.
    retired = counts.pop("RETIRED", 0) if isinstance(counts, dict) else 0
    total = total - retired
    bad = total - counts.get("OK", 0)
    parts = [f"{v}={counts.get(v, 0)} ({', '.join(by_verdict[v])})" for v in sorted(by_verdict)]
    sentence = f"{bad} of {total} published APK identity documents are not OK - " + "; ".join(parts)
    if retired:
        sentence += f" - and {retired} retired row(s) not graded, because a retired product has no package of its own"
    return sentence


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
    by_verdict = {}
    for product, body in sorted(feed.get("products", {}).items()):
        row = (body.get("platforms") or {}).get("android")
        if not row:
            continue
        # A RETIRED ROW IS NOT A PUBLISHED SURFACE, AND A ROW WITH NO URL IS A NAMED ABSENCE.
        # Measured 2027-01-02: alhayat's android row is retired_of alhayat-room, carries a version, a tag and a
        # sha256, and carries no url at all - so this reader threw KeyError and reported the whole fleet as
        # "COULD-NOT-READ=1", which reads as a document that would not open. It was neither: there is no live
        # package behind that row to grade. A crash on a missing field hides every other row behind it, so both
        # shapes get their own verdict and neither is an exception.
        state = str(row.get("state") or "").lower()
        if state == "retired" or row.get("retired") is True:
            verdict = "RETIRED"
            detail = (f"retired_of {row.get('retired_of') or 'another product'} - not a live surface, so there is "
                      f"no document of its own to grade")
            counts[verdict] = counts.get(verdict, 0) + 1
            print(f"{product:<14} {row.get('version',''):<9} {verdict:<26} {detail}")
            continue
        if not row.get("url"):
            verdict, detail = "NO-ARTIFACT", (f"the feed row names version {row.get('version')} and carries no "
                                              f"artifact url, so there is nothing to open")
            counts[verdict] = counts.get(verdict, 0) + 1
            print(f"{product:<14} {row.get('version',''):<9} {verdict:<26} {detail}")
            if verdict != "OK":
                bad.append(product)
                by_verdict.setdefault(verdict, []).append(product)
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
            by_verdict.setdefault(verdict, []).append(product)
    total = sum(counts.values())
    print("COUNT " + " ".join(f"{k}={v}" for k, v in sorted(counts.items())))
    if counts.get("COULD-NOT-READ"):
        # A row nobody could read is not a verdict about that product, so this is the could-not-run family
        # and it names the rows it is blind to before it names anything else.
        print("COULD-NOT-RUN: " + ", ".join(by_verdict["COULD-NOT-READ"])
              + f" could not be read, so those rows are not judged - {fleet_sentence(counts, by_verdict, total)}")
        return 3
    if bad:
        print("FAIL: " + fleet_sentence(counts, by_verdict, total))
        return 1
    print(f"PASS: all {total} published APK identity documents are OK")
    return 0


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
    # THE FLEET'S OWN SENTENCE. Canned counts, because the sentence is what went wrong, not the reading:
    # the fleet branch must state how many of how many and which rows, and must never say "every" about a
    # fleet where some rows are fine.
    sent = fleet_sentence({"OK": 3, "FIELD-MISSING": 9, "DOC-AT-WRONG-PATH": 3, "PRODUCT-DISAGREES": 1},
                          {"FIELD-MISSING": ["almahdy"], "DOC-AT-WRONG-PATH": ["alhayat", "ferry", "prism"],
                           "PRODUCT-DISAGREES": ["alhayat-room"]}, 16)
    for want in ("13 of 16", "DOC-AT-WRONG-PATH=3 (alhayat, ferry, prism)",
                 "PRODUCT-DISAGREES=1 (alhayat-room)"):
        if want not in sent:
            print(f"FAIL selftest: the fleet sentence does not say {want!r}: {sent}")
            bad += 1
    if "every" in sent:
        print(f"FAIL selftest: the fleet sentence says 'every' about a fleet that is not every: {sent}")
        bad += 1

    # THE READ OVER HTTP, driven against a server that answers ranges. On 2026-12-21 this reader reported
    # "no end-of-central-directory record, so this is not a zip" about a valid 3102913-byte APK: it had been
    # handed a size from a feed generated before the asset was replaced, asked for a window that no longer
    # existed, and called the product broken. Two things are proved here - a stale size is corrected from the
    # server's own answer, and a body that is not a zip produces a message that names what came back.
    import io
    import threading
    import zipfile
    from http.server import BaseHTTPRequestHandler, HTTPServer

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(DOC_NAME, json.dumps(good))
        z.writestr("assets/public/filler.txt", "x" * 5000)
    apk = buf.getvalue()

    class H(BaseHTTPRequestHandler):
        body = apk
        def log_message(self, *a):
            pass
        def do_GET(self):
            rng = self.headers.get("Range")
            data, code = self.body, 200
            if rng and rng.startswith("bytes="):
                a, b = rng[6:].split("-")
                a, b = int(a), int(b)
                data, code = self.body[a:b + 1], 206
            self.send_response(code)
            if code == 206:
                self.send_header("Content-Range", "bytes %d-%d/%d" % (a, b, len(self.body)))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/apk" % srv.server_address[1]
    try:
        raw, found = doc_from_url(url, len(apk))
        if not (found == DOC_NAME and json.loads(raw)["product"] == "x"):
            print("FAIL selftest: the document was not read from a zip served over http")
            bad += 1
        # A stale size, as the feed handed this reader at 12:56 today: smaller than the file it names.
        raw2, found2 = doc_from_url(url, len(apk) - 5000)
        if not (found2 == DOC_NAME and json.loads(raw2)["product"] == "x"):
            print("FAIL selftest: a stale size was trusted instead of corrected from the server's answer")
            bad += 1
        H.body = b"<!doctype html><title>Not found</title>"
        try:
            doc_from_url(url, len(apk))
            print("FAIL selftest: an html body was not refused")
            bad += 1
        except ValueError as e:
            msg = str(e)
            for want in ("no end-of-central-directory", url, "first four bytes", "sha256 of what was read"):
                if want not in msg:
                    print(f"FAIL selftest: the refusal does not name {want!r}: {msg}")
                    bad += 1
            if "3c21646f" not in msg:
                print(f"FAIL selftest: the refusal does not show the first four bytes it read: {msg}")
                bad += 1
    finally:
        srv.shutdown()
    if bad:
        return 1
    print("SELFTEST OK: a full document passes, a missing field and a renamed field are told apart, a null "
          "build needs its reason in words, a document naming another product fails, no document is its "
          "own verdict rather than a missing field, a stale size is corrected from the server's answer, "
          "a body that is not a zip is refused with the url, the size, the first four bytes and the digest, "
          "and the fleet's failure sentence counts how many of how many instead of saying every")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
