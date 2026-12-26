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

--check NOW REQUIRES BOTH HALVES. Until 2026-12-26 the text was a named pending state, printed with its count and
allowed to pass, because the library's books carried no isolation marks and a red that is guaranteed until another
lane finishes is a red nobody reads. The library moved the same 84,934 marks into its own books on 2026-12-26
(42,467 LRI and 42,467 PDI, reached independently and agreeing exactly), the copy was regenerated in that commit,
and from that commit a text difference is a FAIL - the copy is generated from the library, and disagreeing with its
source is the one thing this gate refuses. Two verdicts still print on two lines: TEXT and MATERIAL.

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

    # TWO VERDICTS, NOT ONE. The material is this gate's whole reason to exist and it must be zero today. The text is
    # a debt another lane is paying: the library's books do not carry the isolation marks yet, and a red that is
    # guaranteed until that lane finishes is a red nobody reads. So the text is a named pending state with a count,
    # and it becomes required in the same commit that regenerates the copy - not before.
    fatal = []
    text_books = []
    text_lines = 0

    def differing_strings(a, b, path=""):
        n = 0
        if isinstance(a, str) and isinstance(b, str):
            return 0 if a == b else 1
        if isinstance(a, list) and isinstance(b, list):
            for i in range(max(len(a), len(b))):
                n += differing_strings(a[i] if i < len(a) else None, b[i] if i < len(b) else None)
            return n
        if isinstance(a, dict) and isinstance(b, dict):
            for k in set(a) | set(b):
                n += differing_strings(a.get(k), b.get(k))
            return n
        return 0 if a == b else 1

    for i in sorted(src, key=int):
        name, d = src[i]
        if i not in dst:
            fatal.append("book %s is in the library and not in the room" % i)
            continue
        here = load(os.path.join(BOOKS, dst[i]))
        if str(here.get("material")) != str(d.get("material")):
            fatal.append("book %s: material %r in the room, %r in the library" % (i, here.get("material"), d.get("material")))
        n = differing_strings({k: v for k, v in here.items() if k != "material"},
                              {k: v for k, v in d.items() if k != "material"})
        if n:
            text_books.append(i)
            text_lines += n
    for i in sorted(set(dst) - set(src), key=int):
        fatal.append("book %s is in the room and not in the library" % i)

    mat = load(MATERIALS)
    auto = mat.get("auto") or {}
    want_auto = {i: src[i][1]["material"] for i in src}
    if {k: v for k, v in auto.items()} != want_auto:
        fatal.append("materials.json auto map disagrees with the library's books")

    cat = load(CATALOGUE)
    rows = cat.get("books") or []
    cat_drift = [r.get("id") for r in rows if str(r.get("material")) != str(want_auto.get(str(r.get("id"))))]
    if cat_drift:
        fatal.append("catalogue.json disagrees on material for %d book(s): %s"
                     % (len(cat_drift), ", ".join(str(x) for x in cat_drift[:8])))

    if a.check:
        for d in fatal:
            print("FAIL: " + d)
        # BOTH HALVES ARE REQUIRED NOW, AND THEY ARE STILL TWO VERDICTS ON TWO LINES.
        # The text was a named debt while the library's books carried no isolation marks: 84,934 of them live in this
        # copy and a twenty-line test showed they are load-bearing, so a verbatim copy would have reordered real
        # lines. On 2026-12-26 the library moved the same 84,934 into its own books - 42,467 LRI and 42,467 PDI,
        # reached by an independent route and agreeing exactly - so the copy was regenerated in that commit and this
        # half became required in it. It is a fault now, not a debt: the copy is generated from the library, and a
        # copy that disagrees with its source is the one thing this gate exists to refuse.
        if text_books:
            print("TEXT: FAIL - %d line(s) across %d book(s) differ from the library (%s). The copy is generated from "
                  "the library's books, so a difference here means it was not regenerated after the source moved: run "
                  "this script without --check."
                  % (text_lines, len(text_books), ", ".join(text_books[:8]) + ("..." if len(text_books) > 8 else "")))
            for b in text_books[:8]:
                print("FAIL: book %s: its text differs from the library's" % b)
            if len(text_books) > 8:
                print("FAIL: and %d more book(s) whose text differs" % (len(text_books) - 8))
        else:
            print("TEXT: PASS - the marks and the text match the library on all %d books" % len(src))
        if fatal:
            print("\nMATERIAL: %d fault(s). The material is this gate's reason to exist and must be zero." % len(fatal))
            return 1
        print("MATERIAL: PASS - the room's books, materials.json and catalogue.json agree with the library on all %d books"
              % len(src))
        if text_books:
            return 1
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
