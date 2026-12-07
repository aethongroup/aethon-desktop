#!/usr/bin/env python3
"""Build the group translation memory from the product locale files in this repo.

Two layers, kept apart on purpose:
  glossary  - decisions. A term has one agreed rendering per locale, and every product uses it.
  strings   - translations. The same English sentence, rendered per locale.

The memory is the authority a batch reads before it calls the model: a string present here and
passing the cheap guards costs nothing, and only a miss or a refused entry reaches Workers AI.
"""
import json, os, re, glob, collections, sys

ROOTS = {
    "prism": "prism/desk-src/app/i18n",
    "cortex": "cortex/desk-src/app/i18n",
    "forge": "forge-desk-src/app/i18n",
    # ORION's web shell keeps its packs in its own tree, not in this repo; point the build at a
    # checkout with ORION_I18N=/path/to/lang. A missing directory is skipped by the glob.
    "orion": os.environ.get("ORION_I18N", "../orion-web/lang"),
}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")

SCRIPTS = {
    "lo": r"[\u0E80-\u0EFF]", "my": r"[\u1000-\u109F\uAA60-\uAA7F]", "am": r"[\u1200-\u137F]",
    "ka": r"[\u10A0-\u10FF]", "hy": r"[\u0530-\u058F]", "el": r"[\u0370-\u03FF]",
    "ar": r"[\u0600-\u06FF]", "fa": r"[\u0600-\u06FF]", "ur": r"[\u0600-\u06FF]",
    "he": r"[\u0590-\u05FF]", "ru": r"[\u0400-\u04FF]", "uk": r"[\u0400-\u04FF]",
    "bg": r"[\u0400-\u04FF]", "sr": r"[\u0400-\u04FF]", "mk": r"[\u0400-\u04FF]",
    "hi": r"[\u0900-\u097F]", "bn": r"[\u0980-\u09FF]", "ta": r"[\u0B80-\u0BFF]",
    "te": r"[\u0C00-\u0C7F]", "th": r"[\u0E00-\u0E7F]", "km": r"[\u1780-\u17FF]",
    "si": r"[\u0D80-\u0DFF]", "ja": r"[\u3040-\u30FF\u4E00-\u9FFF]", "zh": r"[\u4E00-\u9FFF]",
    "ko": r"[\uAC00-\uD7AF\u1100-\u11FF]",
}
# The brand list is the single exception to the Latin-leftover rule, and it lives here so it stops
# being an exception scattered across every gate.
BRANDS = {"datum", "aethon", "prism", "forge", "cortex", "lucid", "eon", "sentrix", "omniverse",
          "redline", "orion", "android", "windows", "visual", "studio", "developer", "cortex://"}
STATE = ["Off", "On", "Allow", "Enabled", "Disabled"]


def cheap_guard(src, out, loc):
    """The checks a memory hit still runs: no model call, no cost."""
    if not isinstance(out, str) or not out.strip():
        return "empty"
    if out.strip() == src.strip():
        return "identical"
    pat = SCRIPTS.get(loc)
    if pat:
        if not re.search(pat, out):
            return "wrong_script"
        src_words = {w.lower() for w in re.findall(r"[A-Za-z]{2,}", src)}
        left = [w for w in re.findall(r"[A-Za-z]{2,}", out)
                if w.lower() in src_words and w.lower() not in BRANDS]
        if left:
            return "untranslated_fragment"
    return None


def load():
    per = collections.defaultdict(lambda: collections.defaultdict(dict))
    for prod, root in ROOTS.items():
        for f in glob.glob(os.path.join(root, "*.json")):
            loc = os.path.basename(f)[:-5]
            if loc == "en":
                continue
            try:
                d = json.load(open(f, encoding="utf-8"))
            except Exception:
                continue
            for k, v in d.items():
                if isinstance(k, str) and isinstance(v, str) and k.strip() and v.strip():
                    per[loc][k][prod] = v
    return per


def main():
    per = load()
    os.makedirs(OUT, exist_ok=True)
    conflicts = collections.defaultdict(list)
    glossary_conflicts = collections.defaultdict(list)
    totals = collections.Counter()

    glossary_terms = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                 "glossary-terms.json"), encoding="utf-8"))["terms"]

    for loc, strings in sorted(per.items()):
        mem = {}
        for src, by_prod in strings.items():
            values = list(by_prod.values())
            uniq = collections.Counter(values)
            value = uniq.most_common(1)[0][0]
            if len(uniq) > 1:
                conflicts[loc].append({"key": src, "chosen": value, "values": by_prod})
            why = cheap_guard(src, value, loc)
            entry = {"t": value}
            if why:
                entry["refused"] = why
                totals["refused"] += 1
            else:
                totals["served"] += 1
            mem[src] = entry
        gloss = {}
        for term in glossary_terms:
            by_prod = strings.get(term)
            if not by_prod:
                totals["glossary_absent"] += 1
                continue
            uniq = set(by_prod.values())
            if len(uniq) == 1:
                gloss[term] = {"t": next(iter(uniq)), "source": "corpus-consensus"}
                totals["glossary_decided"] += 1
            else:
                glossary_conflicts[loc].append({"term": term, "values": by_prod})
                totals["glossary_conflict"] += 1
        json.dump({"locale": loc, "strings": mem, "glossary": gloss},
                  open(os.path.join(OUT, loc + ".json"), "w", encoding="utf-8"),
                  ensure_ascii=False, sort_keys=True)

    json.dump({"conflicts": conflicts, "glossary_conflicts": glossary_conflicts},
              open(os.path.join(OUT, "_conflicts.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    json.dump(dict(totals), open(os.path.join(OUT, "_summary.json"), "w"), indent=1)
    print(json.dumps(dict(totals), indent=1))
    print("locales:", len(per))
    print("conflicting string keys:", sum(len(v) for v in conflicts.values()))
    print("glossary conflicts:", sum(len(v) for v in glossary_conflicts.values()))


if __name__ == "__main__":
    main()
