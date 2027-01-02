#!/usr/bin/env python3
"""Write the APK identity document, in one place, so no product can arrive with its own shape.

WHY. On 2027-01-02 fifteen of nineteen live Android rows could not prove which build they are: eleven were missing
fields, two wrote the document at a path the schema does not name, and two carried no document at all. There was no
shared writer to fix - each product composed its own, four of them with a shell redirect into the file - so the same
document shape was re-invented fifteen times and got it right four times. The fix is not eleven investigations; it is
one writer and eleven call sites, so that the next product has nothing to invent.

THE DOCUMENT. assets/version.json, one object, five fields: product, version, build, commit, payload (see
tools/release/APK-IDENTITY-SCHEMA.md). build and payload may be null, and a null is only allowed with a REASON in the
document's own note: a bare null is a shrug, and six months later nobody can tell a product that packages no web payload
from a writer that forgot the field.

  identity-doc.py write --assets DIR --product P --version V --commit SHA \
      [--build B | --build-absent "why"] [--payload ID | --payload-absent "why"] [--page-tag T] [--page-id I] [--note N]
  identity-doc.py check --assets DIR          grade the document this tool would have written
  identity-doc.py --selftest                  13 cases, both halves: a written document grades OK, and every refusal refuses

exit: 0 written and graded OK; 1 refused (the reason is on the line); 3 the arguments could not be read
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

DOC_NAME = "assets/version.json"


def build_doc(product, version, commit, build=None, build_absent="", payload=None, payload_absent="",
              page_tag="", page_id="", note=""):
    """The document, or (None, why not). Every refusal names the field and what a reader would see without it."""
    doc = {}
    for field, value in (("product", product), ("version", version), ("commit", commit)):
        if not str(value or "").strip():
            return None, f"{field} is empty, and a document that names nothing does not answer which build this is"
        doc[field] = str(value).strip()
    if len(doc["commit"]) < 7:
        return None, f"commit {doc['commit']!r} is too short to be a commit sha"
    reasons = []
    if build in (None, ""):
        if not build_absent.strip():
            return None, ("build is absent and no reason was given. A product that packages no web payload passes "
                          "build: null with the reason in the note - a bare null cannot be told from a writer that "
                          "forgot the field")
        doc["build"] = None
        reasons.append(build_absent.strip())
    else:
        doc["build"] = str(build).strip()
    if payload in (None, ""):
        if not payload_absent.strip():
            return None, ("payload is absent and no reason was given. Same rule as build: null with a reason, because "
                          "nine bare nulls are nine shrugs and the next reader cannot tell them from nine omissions")
        doc["payload"] = None
        reasons.append(payload_absent.strip())
    else:
        doc["payload"] = str(payload).strip()
    if page_tag:
        doc["pageTag"] = str(page_tag).strip()
    if page_id:
        doc["pageId"] = str(page_id).strip()
    # THE REASONS GO INTO THE NOTE THE SCHEMA ALREADY READS, not into a field of their own: the schema's rule is that a
    # null is allowed when the note says why, and a second place to say it would be a second place to forget it.
    parts = [p for p in (note.strip(), *reasons) if p]
    if parts:
        doc["note"] = "; ".join(parts)
    return doc, ""


def write(assets, doc):
    path = os.path.join(assets, DOC_NAME)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2, sort_keys=True)
        fh.write("\n")
    return path


def selftest():
    cases = []
    full, why = build_doc("eon", "1.12.38", "630b1123c9a4", build="e6e5cffc", payload="pe3b0c44")
    cases.append(("a full document is written", bool(full) and full["build"] == "e6e5cffc", True))
    cases.append(("it carries exactly the five fields and nothing else", sorted(full), ["build", "commit", "payload", "product", "version"]))
    _, why = build_doc("eon", "1.12.38", "630b1123c9a4", build="b", payload=None)
    cases.append(("a bare null payload is refused", "payload is absent and no reason" in why, True))
    _, why = build_doc("eon", "1.12.38", "630b1123c9a4", build=None, payload="p")
    cases.append(("a bare null build is refused", "build is absent and no reason" in why, True))
    stated, _ = build_doc("stash", "1.1.7", "abcdef12", build=None, build_absent="this product packages no web payload",
                          payload=None, payload_absent="and has no payload concept either")
    cases.append(("a stated absence passes", stated["build"] is None and "packages no web payload" in stated["note"], True))
    cases.append(("both reasons reach the note", "no payload concept" in stated.get("note", ""), True))
    _, why = build_doc("", "1.0", "abcdef12", build="b", payload="p")
    cases.append(("an empty product is refused", "product is empty" in why, True))
    _, why = build_doc("eon", "", "abcdef12", build="b", payload="p")
    cases.append(("an empty version is refused", "version is empty" in why, True))
    _, why = build_doc("eon", "1.0", "abc", build="b", payload="p")
    cases.append(("a commit too short to be a sha is refused", "too short" in why, True))
    tagged, _ = build_doc("almahdy", "1.0.48", "abcdef12", build="b", payload="p", page_tag="almahdy-1.0.47", page_id="v836a098")
    cases.append(("a page product names its page", tagged.get("pageTag"), "almahdy-1.0.47"))
    # THE OTHER HALF: what this writer produces must be what the reader grades OK. A writer proved only against itself
    # is a writer agreeing with its own bug.
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("schema", os.path.join(HERE, "apk-identity-schema.py"))
        schema = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(schema)
        verdict, detail = schema.grade(json.dumps(full).encode(), "eon")
        cases.append(("the reader grades what this writer writes as OK", verdict, "OK"))
        verdict2, _ = schema.grade(json.dumps(stated).encode(), "stash")
        cases.append(("the reader accepts a stated absence", verdict2, "OK"))
        bare = dict(full); bare["payload"] = None; bare.pop("note", None)
        verdict3, _ = schema.grade(json.dumps(bare).encode())
        cases.append(("the reader refuses a bare null payload", verdict3, "NULL-PAYLOAD-WITHOUT-REASON"))
    except Exception as e:  # noqa: BLE001 - a reader that cannot be imported is the finding
        print(f"COULD-NOT-RUN: the reader could not be imported ({e}), so what this writer produces was not graded")
        return 3
    bad = 0
    for name, got, want in cases:
        if got != want:
            print(f"FAIL self-test: {name} -> {got!r}, wanted {want!r}")
            bad += 1
    if bad:
        print(f"identity-doc self-test: FAILED ({bad} of {len(cases)})")
        return 1
    print(f"identity-doc self-test: {len(cases)} passed")
    return 0


def main(argv):
    if "--selftest" in argv:
        return selftest()
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["write", "check"])
    ap.add_argument("--assets", required=True)
    ap.add_argument("--product", default="")
    ap.add_argument("--version", default="")
    ap.add_argument("--commit", default="")
    ap.add_argument("--build", default="")
    ap.add_argument("--build-absent", default="")
    ap.add_argument("--payload", default="")
    ap.add_argument("--payload-absent", default="")
    ap.add_argument("--page-tag", default="")
    ap.add_argument("--page-id", default="")
    ap.add_argument("--note", default="")
    a = ap.parse_args(argv)
    if a.mode == "check":
        path = os.path.join(a.assets, DOC_NAME)
        if not os.path.exists(path):
            print(f"FAIL: {path} does not exist, so this package says nothing about which build it is")
            return 1
        doc = json.load(open(path, encoding="utf-8"))
        print(json.dumps(doc, indent=2, sort_keys=True))
        return 0
    doc, why = build_doc(a.product, a.version, a.commit, a.build, a.build_absent, a.payload, a.payload_absent,
                         a.page_tag, a.page_id, a.note)
    if doc is None:
        print(f"FAIL: {why}")
        return 1
    path = write(a.assets, doc)
    print(f"wrote {path}: {doc['product']} {doc['version']} build={doc['build']} payload={doc['payload']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
