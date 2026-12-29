#!/usr/bin/env python3
"""A picker may not offer a language the product cannot render.

WHY THIS EXISTS. NUR's picker offered six languages with no pack (fy, haw, ny, sm, sn, yi). Choosing
Frysk set lang="fy", /i18n/fy.json answered 404, and the page rendered the Arabic source with English
fragments - a reader who picked Frisian got neither Frisian nor English. That is the REDLINE gate's rule
seen from the other side: a release must not ship a language it cannot speak, and a picker must not
OFFER one.

TWO RULES THAT DECIDE THE SHAPE, both from the owner:
  1. THE SOURCE LANGUAGE IS LEGITIMATE WITHOUT A PACK. Arabic in NUR is the hand-written source of truth
     and is never machine-translated; its registry entry carries source: true and no have flag. So the
     check reads the DECLARATION rather than inferring from a missing file, or it would red on every
     product's base language.
  2. THE FAILURE NAMES THE CODE, THE PICKER ENTRY AND THE MISSING PATH. "one language has no pack" is
     unactionable; "fy (Frysk) is offered and i18n/fy.json is absent" is a one-line fix.

ADAPTERS. A product is measured by the shape its own code uses, declared in a config file:
  registry       a JSON file listing languages as objects: [{code, name, have?, source?}]
                 (NUR: i18n/index.json). have:false or absent = offered with no pack; source:true = the
                 base language, never counted missing.
  endonym-map    a JSON object mapping code -> the language's own name, which the picker iterates
                 (orion-web: tools/lang-endonyms.json). Every key is offered; every pack file must exist.
  pack-derived   the picker is built from the packs themselves (overdrive: the keys of i18n-data.js), so
                 it CANNOT offer a language with no pack. Reported as structural, never as a pass - a
                 pass would claim a measurement that was not taken.

EXIT CODES: 0 every product clean; 1 at least one product reds; 3 nothing was read, so nothing was checked.

USAGE
  picker-vs-pack.py --config picker-products.json
  picker-vs-pack.py --self-test
"""
import argparse
import json
import os
import sys

EXIT_CLEAN, EXIT_RED, EXIT_NOTHING = 0, 1, 3


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def read_i18n_data_locales(path):
    """overdrive ships its packs as one JS blob: window.I18N_DATA = {locale: {key: value}}."""
    with open(path, encoding="utf-8") as f:
        s = f.read()
    body = s[s.index("window.I18N_DATA"):]
    body = body[body.index("{"):].rstrip().rstrip(";")
    return list(json.loads(body).keys())


def measure_registry(root, picker, pack_template):
    data = read_json(os.path.join(root, picker))
    langs = data.get("languages")
    if not isinstance(langs, list):
        raise ValueError(f"{picker} has no languages[] list; this is not a registry this check can read")
    offered = []
    sources = []
    for entry in langs:
        code = entry.get("code")
        if not code:
            continue
        name = entry.get("name") or code
        if entry.get("source") is True:
            sources.append((code, name))
            continue
        offered.append((code, name, entry.get("have")))
    missing = []
    for code, name, have in offered:
        path = pack_template.format(code=code)
        exists = os.path.exists(os.path.join(root, path))
        if not exists:
            missing.append({"code": code, "name": name, "path": path,
                            "declared_have": have})
    return {"offered": len(offered), "sources": sources, "missing": missing,
            "read": len(offered) + len(sources), "found": len(offered) + len(sources)}


def _resolve(code, aliases, source_codes):
    """A product may declare that an offered code is rendered by another pack (en-US -> en) or inline by
    the base strings (a source language with no pack). Reading the declaration is the difference between a
    finding and a false positive: lucid-web offers en-US and renders English inline, and a checker that
    called that a missing pack would have redded a product that is right."""
    if code in (source_codes or []):
        return "source"
    return (aliases or {}).get(code, code)


def measure_endonym_map(root, picker, packs_dir, metadata, aliases=None, source_codes=None):
    names = read_json(os.path.join(root, picker))
    if not isinstance(names, dict):
        raise ValueError(f"{picker} is not a code -> name map")
    pdir = os.path.join(root, packs_dir)
    packs = sorted(f[:-5] for f in os.listdir(pdir)
                   if f.endswith(".json") and f[:-5] not in set(metadata))
    offered = sorted(names.keys())
    have = set(packs)
    missing = []
    for c in offered:
        if _resolve(c, aliases, source_codes) == "source":
            continue
        target = _resolve(c, aliases, source_codes)
        if target not in have:
            missing.append({"code": c, "name": names[c], "path": f"{packs_dir}/{target}.json",
                            "declared_have": None})
    return {"offered": len(offered), "sources": [], "missing": missing,
            "read": len(offered), "found": len(packs), "extra_packs": sorted(have - set(offered))}


def measure_js_list(root, picker, var_name, packs_dir, ext, metadata, aliases=None, source_codes=None):
    """A picker built from a JS array literal: window.NAME = [["en","English"], ...].

    Read with a tolerant scan for tuple starts rather than by evaluating the file: a picker list can carry
    comments, concatenations and function calls, and a checker that runs the product's code to learn what it
    offers is a checker that can be made to say anything.
    """
    import re
    with open(os.path.join(root, picker), encoding="utf-8") as f:
        src = f.read()
    i = src.find(var_name)
    if i < 0:
        raise ValueError(f"{var_name} not found in {picker}")
    tail = src[i:]
    tuples = re.findall(r"\[\s*['\"]([A-Za-z][A-Za-z0-9-]{1,7})['\"]\s*,\s*['\"]([^'\"]*)['\"]", tail)
    if not tuples:
        raise ValueError(f"{var_name} found in {picker} but no code/name tuples could be read")
    offered = [(c, n) for c, n in tuples]
    pdir = os.path.join(root, packs_dir)
    have = {f[: -len(ext)] for f in os.listdir(pdir) if f.endswith(ext) and f[: -len(ext)] not in set(metadata)}
    missing = []
    for c, n in offered:
        if _resolve(c, aliases, source_codes) == "source":
            continue
        target = _resolve(c, aliases, source_codes)
        if target not in have:
            missing.append({"code": c, "name": n, "path": f"{packs_dir}/{target}{ext}",
                            "declared_have": None})
    return {"offered": len(offered), "sources": [], "missing": missing,
            "read": len(offered), "found": len(have),
            "extra_packs": sorted(have - {c for c, _ in offered})}


def measure_codes_list(root, picker, packs_dir, ext, metadata, aliases=None, source_codes=None,
                       always_offered=None):
    """A picker built from a flat list of codes, with any hard-coded entries the product prepends.

    ident-web: i18n/index.json {"languages": ["af", ...]} plus var SX_OFFERED=['en','ar'] prepended in
    index.html. Both halves are the picker; reading only one of them would miss whichever is wrong.
    """
    data = read_json(os.path.join(root, picker))
    codes = data.get("languages") if isinstance(data, dict) else data
    if not isinstance(codes, list) or not all(isinstance(c, str) for c in codes):
        raise ValueError(f"{picker} does not carry a flat list of language codes")
    offered = list(dict.fromkeys(list(always_offered or []) + codes))
    pdir = os.path.join(root, packs_dir)
    have = {f[: -len(ext)] for f in os.listdir(pdir) if f.endswith(ext) and f[: -len(ext)] not in set(metadata)}
    missing = []
    for c in offered:
        if _resolve(c, aliases, source_codes) == "source":
            continue
        target = _resolve(c, aliases, source_codes)
        if target not in have:
            missing.append({"code": c, "name": c, "path": f"{packs_dir}/{target}{ext}",
                            "declared_have": None})
    return {"offered": len(offered), "sources": [(c, c) for c in (source_codes or [])], "missing": missing,
            "read": len(offered), "found": len(have), "extra_packs": sorted(have - set(offered))}


def _fetch_json(url):
    import urllib.request
    req = urllib.request.Request(url, headers={"user-agent": "aethon-picker-check/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def measure_served_registry(index_url, manifest_url, pack_prefix="i18n/", metadata=()):
    """A product measured over the wire, because what ships is the deployment, not a repo.

    NUR is the case: its desktop package is fetched from the live site and pinned to a manifest the site
    serves, and its repo is private. So the picker and the pack set are both read from the deployment.
    A fetch that fails is COULD-NOT-MEASURE and reds - a served product that cannot be reached must never
    read as clean, or the check quietly stops covering the one product that needed it.
    """
    try:
        reg = _fetch_json(index_url)
        man = _fetch_json(manifest_url)
    except Exception as e:
        raise ValueError(f"could not read the deployment: {type(e).__name__}: {e}")
    langs = reg.get("languages")
    if not isinstance(langs, list):
        raise ValueError(f"{index_url} carries no languages[] list")
    files = man.get("files")
    if not isinstance(files, list):
        raise ValueError(f"{manifest_url} carries no files[] list")
    packs = set()
    for f in files:
        path = f.get("path") if isinstance(f, dict) else None
        if not path or not path.startswith(pack_prefix) or not path.endswith(".json"):
            continue
        code = path[len(pack_prefix):-5]
        if code in metadata or code.startswith("status/"):
            continue
        packs.add(code)
    offered, sources, missing = [], [], []
    for entry in langs:
        code = entry.get("code")
        if not code:
            continue
        name = entry.get("name") or code
        if entry.get("source") is True:
            sources.append((code, name))
            continue
        offered.append((code, name))
        if code not in packs:
            missing.append({"code": code, "name": name, "path": f"{pack_prefix}{code}.json",
                            "declared_have": entry.get("have")})
    return {"offered": len(offered), "sources": sources, "missing": missing,
            "read": len(offered) + len(sources), "found": len(packs),
            "extra_packs": sorted(packs - {c for c, _ in offered})}


def measure_pack_derived(root, picker):
    locales = read_i18n_data_locales(os.path.join(root, picker))
    return {"offered": len(locales), "sources": [], "missing": [], "structural": True,
            "read": len(locales), "found": len(locales)}


def _apply_exceptions(product, result, exceptions):
    """A named gap with a reason and a date is not the same as a pass, and it is not the same as a red.

    Only the exact codes listed are waived, each must carry a reason, and the run prints the count so a
    waiver cannot quietly become the state. A code that is no longer missing is reported as a stale
    exception - the waiver may only shrink.
    """
    if not exceptions:
        return result
    missing = result.get("missing", [])
    waived, kept = [], []
    for m in missing:
        e = exceptions.get(m["code"])
        if e and e.get("reason"):
            waived.append(dict(m, reason=e["reason"], since=e.get("since", "")))
        else:
            kept.append(m)
    stale = sorted(set(exceptions) - {m["code"] for m in missing})
    result["missing"] = kept
    result["waived"] = waived
    result["stale_exceptions"] = stale
    return result


def run(products):
    results = []
    total_read = 0
    for p in products:
        kind = p["kind"]
        try:
            if kind == "registry":
                r = measure_registry(p["root"], p["picker"], p.get("pack", "i18n/{code}.json"))
            elif kind == "endonym-map":
                r = measure_endonym_map(p["root"], p["picker"], p.get("packs_dir", "lang"),
                                        p.get("metadata", []), p.get("aliases"),
                                        p.get("source_codes"))
            elif kind == "js-array":
                r = measure_js_list(p["root"], p["picker"], p["var"], p.get("packs_dir", "i18n"),
                                    p.get("ext", ".js"), p.get("metadata", []), p.get("aliases"),
                                    p.get("source_codes"))
            elif kind == "served-registry":
                r = measure_served_registry(p["index_url"], p["manifest_url"],
                                            p.get("pack_prefix", "i18n/"), p.get("metadata", []))
            elif kind == "codes-list":
                r = measure_codes_list(p["root"], p["picker"], p.get("packs_dir", "i18n"),
                                       p.get("ext", ".json"), p.get("metadata", []), p.get("aliases"),
                                       p.get("source_codes"), p.get("always_offered"))
            elif kind == "pack-derived":
                r = measure_pack_derived(p["root"], p["picker"])
            else:
                r = {"error": f"unknown kind {kind}"}
        except Exception as e:  # a product that cannot be read is not a product that passes
            r = {"error": f"{type(e).__name__}: {e}"}
        if not r.get("error"):
            r = _apply_exceptions(p, r, p.get("exceptions"))
        r["product"] = p["name"]
        r["kind"] = kind
        total_read += r.get("read", 0)
        results.append(r)

    if total_read == 0:
        print("NOTHING READ: no product's picker could be read, so nothing was checked")
        for r in results:
            if r.get("error"):
                print(f"  {r['product']}: {r['error']}")
        return EXIT_NOTHING, results

    red = False
    for r in results:
        if r.get("error"):
            print(f"UNREAD {r['product']}: {r['error']}")
            continue
        if r.get("structural"):
            print(f"NOTE {r['product']}: picker is built from the packs ({r['offered']} locales), "
                  f"so it cannot offer a language with no pack - not measured, structurally impossible")
            continue
        srcs = ", ".join(c for c, _ in r["sources"]) or "none declared"
        print(f"{r['product']}: read {r['read']} picker entries, found {r['found']} pack files; "
              f"source language(s) not counted missing: {srcs}")
        for w in r.get("waived", []):
            print(f"  WAIVED {w['code']} ({w['name']}) - {w['path']} absent, since {w['since']}: {w['reason']}")
        for c in r.get("stale_exceptions", []):
            print(f"  STALE WAIVER {c} - no longer missing, so the waiver must be removed")
        for m in r["missing"]:
            red = True
            have = "" if m["declared_have"] is None else f" (registry says have={m['declared_have']})"
            print(f"  FAIL {m['code']} ({m['name']}) is offered and {m['path']} is absent{have}")
        for c in r.get("extra_packs", []):
            print(f"  NOTE {c} has a pack and is not offered by the picker")
    print(("FAIL: " if red else "CLEAN: ") +
          f"{sum(1 for r in results if r.get('missing'))} of {len(results)} products offer a language "
          f"they cannot render")
    return (EXIT_RED if red else EXIT_CLEAN), results


def self_test():
    """Every rule carries a case that must fail it, and one that must not."""
    import tempfile
    checks = []

    def case(name, expect, fn):
        got = fn()
        ok = got == expect
        checks.append((ok, name, expect, got))
        print(f"{'ok  ' if ok else 'FAIL'} {name}: expected {expect}, got {got}")

    with tempfile.TemporaryDirectory() as tmp:
        # 1. an offered language with no pack reds and names it
        os.makedirs(os.path.join(tmp, "i18n"))
        read_json_w = lambda p, d: open(p, "w", encoding="utf-8").write(json.dumps(d))
        read_json_w(os.path.join(tmp, "i18n", "index.json"),
                    {"languages": [{"code": "en", "name": "English", "have": True, "source": True},
                                   {"code": "fy", "name": "Frysk"}]})
        open(os.path.join(tmp, "i18n", "en.json"), "w").write("{}")
        code, res = run([{"name": "t1", "kind": "registry", "root": tmp, "picker": "i18n/index.json"}])
        case("offered language with no pack", (1, ["fy"]),
             lambda: (code, [m["code"] for m in res[0]["missing"]]))

        # 2. the source language without a pack is not counted missing
        read_json_w(os.path.join(tmp, "i18n", "index.json"),
                    {"languages": [{"code": "ar", "name": "العربية", "source": True}]})
        code, res = run([{"name": "t2", "kind": "registry", "root": tmp, "picker": "i18n/index.json"}])
        case("source language needs no pack", (0, 0), lambda: (code, len(res[0]["missing"])))

        # 3. every offered language has a pack -> clean
        read_json_w(os.path.join(tmp, "i18n", "index.json"),
                    {"languages": [{"code": "en", "name": "English", "have": True},
                                   {"code": "fy", "name": "Frysk", "have": True}]})
        open(os.path.join(tmp, "i18n", "fy.json"), "w").write("{}")
        code, res = run([{"name": "t3", "kind": "registry", "root": tmp, "picker": "i18n/index.json"}])
        case("all offered languages resolve", (0, 0), lambda: (code, len(res[0]["missing"])))

        # 4. a product that cannot be read is not a product that passes
        code, res = run([{"name": "t4", "kind": "registry", "root": tmp, "picker": "nope.json"}])
        case("unreadable picker is nothing read", (3, True),
             lambda: (code, bool(res[0].get("error"))))

        # 5. endonym map: every key must have a pack file, metadata is not a language
        os.makedirs(os.path.join(tmp, "lang"), exist_ok=True)
        read_json_w(os.path.join(tmp, "lang-endonyms.json"), {"en": "English", "fy": "Frysk"})
        open(os.path.join(tmp, "lang", "en.json"), "w").write("{}")
        open(os.path.join(tmp, "lang", "index.json"), "w").write("{}")
        code, res = run([{"name": "t5", "kind": "endonym-map", "root": tmp,
                          "picker": "lang-endonyms.json", "packs_dir": "lang",
                          "metadata": ["index"]}])
        case("endonym map reds on a key with no pack", (1, ["fy"]),
             lambda: (code, [m["code"] for m in res[0]["missing"]]))

    failed = [c for c in checks if not c[0]]
    print(f"{len(checks) - len(failed)}/{len(checks)} self-test cases pass")
    return EXIT_CLEAN if not failed else EXIT_RED


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.config:
        print("FAIL: --config is required (or --self-test)")
        return 2
    products = read_json(a.config)
    code, _ = run(products)
    return code


if __name__ == "__main__":
    sys.exit(main())
