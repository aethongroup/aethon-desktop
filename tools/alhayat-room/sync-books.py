#!/usr/bin/env python3
"""Write the room's copy of the books from the library's books, and nothing else.

WHY THIS EXISTS. On 2026-12-26 the room's reader was found reading its material from `lib/materials.json`'s `auto` map
while the library lane wrote the same assignment into `books/<id>.json`. The two copies happened to agree on all 34
books, which is why the reader looked right - and the library lane confirmed that nothing in its tree generates,
writes or even mentions the room, so both sides were hand-kept. Two hand-kept copies of one assignment is why the
disagreement was inevitable rather than unlucky.

So the copy is generated from here. The library's `books/*.json` is the input and the only input:

  * every book file is copied verbatim, which is what carries the content AND the material;
  * `lib/materials.json`'s `auto` map is rewritten to the same id -> material, so a reader that still reads the map
    cannot disagree with a reader that reads the book;
  * `lib/catalogue.json`'s per-book `material` is rewritten to the same value, for the same reason.

It invents nothing: a book that is not in the library is not created here, and no field is added to a book.

    python3 tools/alhayat-room/sync-books.py --from <library>/books
    python3 tools/alhayat-room/sync-books.py --from <library>/books --check   # changes nothing, exits 1 on drift
    python3 tools/alhayat-room/sync-books.py --from <library>/books --material-only

--material-only IS A TRANSITION AND IT EXPIRES. On 2026-12-26 the room's copy carried 84,934 bidi isolates and the
library's carried 440, and a twenty-line test showed the marks are load-bearing: without them book 4 reads
"undefined, null" where the book says "null, undefined", and three lines put a full stop on the wrong side of a Latin
run. So the marks have to be authored in the library, and until they are, a verbatim copy would reorder those lines.
This mode exists so the material rule can land tonight without the text moving by a byte: it writes the material and
nothing else, prints the sha256 of each book's text before and after to show it did not move, and REFUSES to run on a
tree whose text already matches the library's - at which point the mode is dead and the plain copy is the only writer.

Exit 0 written (or already in step), 1 drift found with --check, 3 could-not-run.
"""
import argparse
import hashlib
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
LIB = os.path.join(ROOT, "alhayat-room", "app", "lib")
BOOKS = os.path.join(LIB, "books")
MATERIALS = os.path.join(LIB, "materials.json")
CATALOGUE = os.path.join(LIB, "catalogue.json")


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def dump(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="src", required=True, help="the library's books directory")
    ap.add_argument("--check", action="store_true", help="report drift and change nothing")
    ap.add_argument("--material-only", action="store_true",
                    help="transition: write the material and nothing else, and prove the text did not move")
    a = ap.parse_args()

    if not os.path.isdir(a.src):
        print("COULD-NOT-RUN: %s is not a directory, so there is no library to copy from" % a.src)
        return 3
    if not os.path.isdir(BOOKS):
        print("COULD-NOT-RUN: %s is not in this checkout" % BOOKS)
        return 3

    src = {}
    for name in sorted(os.listdir(a.src)):
        if not name.endswith(".json"):
            continue
        d = load(os.path.join(a.src, name))
        if d.get("id") is None:
            print("COULD-NOT-RUN: %s carries no id, so the copy could not be named after it" % name)
            return 3
        if d.get("material") in (None, ""):
            print("COULD-NOT-RUN: book %s carries no material, and this script does not invent one" % d["id"])
            return 3
        src[str(d["id"])] = (name, d)

    if not src:
        print("COULD-NOT-RUN: no book files in %s" % a.src)
        return 3

    dst = {}
    for name in sorted(os.listdir(BOOKS)):
        if not name.endswith(".json"):
            continue
        d = load(os.path.join(BOOKS, name))
        dst[str(d.get("id", name[:-5]))] = name

    def text_hash(d):
        """Every field except the material, so a hash that matches is a book whose text did not move."""
        body = {k: v for k, v in d.items() if k != "material"}
        return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]

    if a.material_only:
        missing = [i for i in src if i not in dst]
        if missing:
            print("COULD-NOT-RUN: book(s) %s are in the library and not in the room, and this mode creates nothing"
                  % ", ".join(sorted(missing, key=int)))
            return 3
        already = [i for i in src if i in dst
                   and {k: v for k, v in load(os.path.join(BOOKS, dst[i])).items() if k != "material"}
                   == {k: v for k, v in src[i][1].items() if k != "material"}]
        if len(already) == len(src):
            print("FAIL: this tree's books already carry the library's text, so the material is the only thing that "
                  "could differ and --material-only has nothing left to be for. Run it without the flag: the plain "
                  "copy is the one writer.")
            return 1
        changed = 0
        for i in sorted(src, key=int):
            path = os.path.join(BOOKS, dst[i])
            here = load(path)
            before = text_hash(here)
            old = here.get("material")
            want = src[i][1]["material"]
            if str(here.get("material")) == str(want):
                print("book %s: material already %s, nothing written (text %s)" % (i, want, before))
                continue
            here["material"] = want
            dump(path, here)
            after = text_hash(load(path))
            if after != before:
                print("FAIL: book %s text changed while only the material was being written (%s -> %s)"
                      % (i, before, after))
                return 1
            print("book %s: material %s -> %s, text unchanged (%s)" % (i, old, want, after))
            changed += 1
        mat = load(MATERIALS)
        mat["auto"] = {i: src[i][1]["material"] for i in sorted(src, key=int)}
        dump(MATERIALS, mat)
        cat = load(CATALOGUE)
        for r in cat.get("books") or []:
            v = mat["auto"].get(str(r.get("id")))
            if v is not None:
                r["material"] = v
        dump(CATALOGUE, cat)
        print("\n--material-only: %d book(s) changed material, %d already agreed, and every book's text hashed the "
              "same before and after. This mode is a transition: it goes when the library's books carry the marks."
              % (changed, len(src) - changed))
        return 0

    drift = []
    for i in sorted(src, key=int):
        name, d = src[i]
        if i not in dst:
            drift.append("book %s is in the library and not in the room" % i)
            continue
        here = load(os.path.join(BOOKS, dst[i]))
        if here != d:
            drift.append("book %s differs (%s)" % (i, "material %r -> %r" % (here.get("material"), d.get("material"))
                                                   if str(here.get("material")) != str(d.get("material"))
                                                   else "content"))
    for i in sorted(set(dst) - set(src), key=int):
        drift.append("book %s is in the room and not in the library" % i)

    mat = load(MATERIALS)
    auto = mat.get("auto") or {}
    want_auto = {i: src[i][1]["material"] for i in src}
    if {k: v for k, v in auto.items()} != want_auto:
        drift.append("materials.json auto map disagrees with the library's books")

    cat = load(CATALOGUE)
    rows = cat.get("books") or []
    cat_drift = [r.get("id") for r in rows if str(r.get("material")) != str(want_auto.get(str(r.get("id"))))]
    if cat_drift:
        drift.append("catalogue.json disagrees on material for %d book(s): %s"
                     % (len(cat_drift), ", ".join(str(x) for x in cat_drift[:8])))

    if a.check:
        if drift:
            for d in drift:
                print("DRIFT: " + d)
            print("\n%d drift(s). Nothing was changed: --check only looks." % len(drift))
            return 1
        print("PASS: the room's books, materials.json and catalogue.json agree with the library on all %d books" % len(src))
        return 0

    for i in sorted(src, key=int):
        name, d = src[i]
        shutil.copyfile(os.path.join(a.src, name), os.path.join(BOOKS, dst.get(i, name)))
    for i in sorted(set(dst) - set(src), key=int):
        os.remove(os.path.join(BOOKS, dst[i]))
        print("removed book %s: it is not in the library" % i)

    mat["auto"] = {i: src[i][1]["material"] for i in sorted(src, key=int)}
    dump(MATERIALS, mat)

    for r in rows:
        v = mat["auto"].get(str(r.get("id")))
        if v is not None:
            r["material"] = v
    dump(CATALOGUE, cat)

    print("wrote %d book(s) from %s; materials.json auto and catalogue.json material now carry the same assignment"
          % (len(src), a.src))
    return 0


if __name__ == "__main__":
    sys.exit(main())
