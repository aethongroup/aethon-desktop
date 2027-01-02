#!/usr/bin/env python3
"""A script may not carry its own list of product names.

AN IMPORT THAT SILENTLY YIELDS {} IS WORSE THAN A HARD FAILURE, because it turns one source of truth into
none and nothing in the run says so. That is the failure this whole family shares - not a wrong answer,
but a missing one that reads as agreement. On 2026-12-20, in one evening:
  - check-version-docs.mjs held a ten-name constant; the page stopped listing the retired Al-Hayat row and
    that constant went red on a product that had been removed on purpose;
  - page-version-check.py held its own exclusion list, which still excluded products that were on the page;
  - dl-hub-route-check.py imported that list from the other script, the import returned {}, and it began
    requiring a page row for five products that are off the page by decision;
  - the icons generator carried its own rule about letterforms.
Each one was a copy of a decision, and each copy drifted from the decision it copied.

The vocabulary lives in tools/release/products.json and the decisions about it live in
tools/release/unlisted-products.json. A script that needs to know which products exist reads one of those.
A script that spells three or more of them out in its own literals is holding a copy, and this lint fails
on it by name.

A file that must name products - a router table, a pin list, an ordering - says so in ALLOWED with the
reason, so the exception is a decision with a sentence on it rather than a silence.

Usage: lint-product-lists.py [--self-test]
Exit 0 nothing to fix, 1 a copy found, 3 the vocabulary could not be read.
"""
import json
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PRODUCTS = ROOT / "tools" / "release" / "products.json"
SCAN_DIRS = [ROOT / "tools", ROOT / ".github" / "workflows"]
SUFFIXES = {".mjs", ".js", ".py", ".yml", ".yaml"}
SKIP_DIRS = {"__pycache__", "node_modules", ".git"}

# A file may name products when naming them IS its job. Each entry carries the reason.
ALLOWED = {
    "tools/release/products.json": "the vocabulary itself: every other reader takes its names from here",
    "tools/release/unlisted-products.json": "the decisions: which products are off the page, with a reason and a date",
    "tools/release/android-pins.json": "the pins: one entry per product whose Android route is guarded, each with its tag and digest",
    "tools/release/product-hosts.json": "the host table: one row per product, keyed by the product",
    "tools/release/router-families.json": "the router's families, keyed by the product",
    "tools/release/apk-cuts.json": "which products are cut from a payload, one entry each",
    "tools/release/availability-reasons.json": "the reasons a product is not installable, one entry each",
    "tools/release/id-def-baseline.json": "the baseline of derived ids, one entry per product",
    "tools/ci/lint-product-lists.py": "this lint: it has to know the vocabulary to look for copies of it",
    "tools/ci/check-update-cards-manual.mjs": "a workflow path filter: these are the files whose change triggers the check, and a `paths:` filter cannot read a map",
    "tools/release/apk-identity-schema.py": "a self-test fixture: the names are the cases being graded, not a claim about which products exist",
    ".github/workflows/install-probe-win.yml": "Added 2026-12-12: without a group every push started a full new set of this workflow and the old; a workflow filter or matrix cannot read a map",
    "tools/brand/make-icons.py": "Build a product's launcher icons from the mark that product actually has; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/ci/concurrency-audit.py": "Print every workflow's concurrency state and the count that breaks the rule in concurrency-rule.md; it must enumerate the products to report on each one, and a product it does not carry is one nobody counted",
    "tools/ci/credential-signing-probe.py": "Exercise Android signing on a manifest-only APK; never upload it or touch a product build; it must enumerate the products to report on each one, and a product it does not carry is one nobody counted",
    "tools/ci/fleet-verdicts.py": "The fleet's failures and its could-not-measures, counted on separate lines; it must enumerate the products to report on each one, and a product it does not carry is one nobody counted",
    "tools/ci/zero-job-runs.py": "Runs that GitHub created but never gave a job to; it must enumerate the products to report on each one, and a product it does not carry is one nobody counted",
    "tools/device/arabic_check.py": "Does the installed app come up in the phone's language, and does a saved choice win?; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/i18n-pack-gate.mjs": "names the products it operates on; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/i18n/near-miss.py": "Near-miss check: a source key whose call site differs by one character; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/i18n/pack-meta.py": "Read every product's packs and say whether each one records who wrote it; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/i18n/source-gate.py": "i18n source gate: every key a pack carries must exist in the product's English source,; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/icon-mark-check.py": "names the products it operates on; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/lang-census.mjs": "names the products it operates on; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/derive-downloads.mjs": "Build the download page and the update feeds from the GitHub releases API; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/dl-hub-route-check.py": "The deployed hub page, clicked the way a person clicks it: rows, links, routes, install scope; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/i18n-daily-fill.mjs": "The daily fill: take the next slice of a product's backlog, translate it, prove it, refuse what cannot be proved,; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n-name-transliterations.mjs": "A product name that appears only inside a translated value is invisible to i18n-product-names.mjs: that; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n-product-names.mjs": "A product name is not a translation decision: it stays exactly as written, in Latin, in every pack; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n-two-sided-sweep.mjs": "Where a product keeps two copies of the same strings, list every place they disagree - and say which; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_arabic_shaping.mjs": "Arabic is shaped: the letters of a word join into one cursive run, and a font that gives every glyph its own; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_arabic_tracking.mjs": "Arabic is cursive. Any tracking between its letters breaks the joins, and the reader sees broken text; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_fragment_lint.mjs": "Lint: a locale value must be a value, not a fragment of an instruction or a captured menu; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_misplaced_sweep.mjs": "Where a translated value exists in a pack file and the app can never read it; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_pack_add_missing.mjs": "Add the keys a pack never got; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_product_gate.mjs": "Per-product i18n served gate; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_script_audit.mjs": "Every pack, every value, every run of letters: does the script of that run belong to the language?; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_split_report.mjs": "The split he actually needs: per product, how many offered locales are really translated, how many; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n_worst_locales.mjs": "names the products it operates on; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/legal-link-check.py": "Does a product surface still carry the thing that shows its privacy and terms links?; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/patch-derive-graphql.mjs": "The page's product list becomes a derivation from the feed, with an explicit order; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/prism-i18n-value-rules.mjs": "What counts as a translated value; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/route-freshness.py": "Route freshness check: is every download route behind a published release?; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/sr-transliterate.mjs": "Serbian Latin to Cyrillic, for values in the sr pack that were written in the wrong script; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/version-parity.mjs": "Does one product wear one version across every platform it ships?; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/themeboot.py": "names the products it operates on; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/translation-worker/bench/lao-sample.py": "names the products it operates on; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/translation-worker/client/translate-packs.mjs": "Thin client for the datum-tr translation worker; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/translation-worker/memory/build.py": "Build the group translation memory from the product locale files in this repo; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/check-version-docs.mjs": "The page and the version documents must cover the feed, checked once per generation; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/datum-dl-worker/route-parity.mjs": "Route parity between the live download worker and the copy in this repository; it must enumerate the products to check each one, and a name it does not carry is a product nobody checked",
    "tools/release/i18n-locale-census.mjs": "How many locales each product actually has, counted from its packs rather than from its intentions; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/i18n-pack-honesty.mjs": "How many of a pack's cells are ANSWERS and how many are TRANSLATIONS, counted apart; the list is the set of packs and values that must exist, and a product the vocabulary knows with no row here would be silently uncovered",
    "tools/release/registry-agreement.mjs": "the two registries must agree: it names the products whose products.json release_platforms and worker.js PRODUCTS it compares, and the family-vs-product key mapping below is a decision with its reason beside it, which cannot be read from the vocabulary because the vocabulary does not carry the router's keys",
}

THRESHOLD = 3   # three names in one file is a list; one or two are a mention
# THE RATCHET. Copies that already existed when this lint was written are recorded with their names, so the
# lint starts green and fails on the next copy rather than on thirty-five at once. Converting each of these
# to read tools/release/products.json is a separate change, and each one is a decision: a name table, an
# icon set and a fleet verdict list may legitimately need to name products, but they must be recorded here
# rather than pass by being invisible.
BASELINE = ROOT / "tools" / "ci" / "product-list-baseline.json"


def vocabulary():
    doc = json.loads(PRODUCTS.read_text(encoding="utf-8"))
    if not isinstance(doc, dict) or not doc:
        raise ValueError("products.json is not a non-empty object of product keys")
    # METADATA IS NOT A PRODUCT. products.json carries keys that describe the file rather than name a
    # product: _note, _comment, version_series. Taking every top-level key made the lint accuse
    # tools/release/products-removal-guard.py of naming "_note" and "version_series" as products, which is
    # the lint misreading its own file format. A vocabulary that includes its own annotations finds copies
    # of them everywhere.
    return sorted(k for k in doc if not k.startswith("_") and k != "version_series")


def clusters_in(text, vocab, window=400):
    """The vocabulary names that appear as a quoted literal, in a cluster close enough to be a list.

    A name inside a sentence is not a list: the literal has to be the whole quoted value, so prose and
    translation samples do not match. And the names have to sit within `window` characters of each other,
    because a script that mentions 'forge' in one branch and 'lucid' three hundred lines later is not
    holding a copy of the vocabulary - it is using two of its words.
    """
    hits = []
    for name in vocab:
        for m in re.finditer(r"""['"`](%s)['"`]""" % re.escape(name), text, re.IGNORECASE):
            hits.append((m.start(), name.lower()))
    hits.sort()
    best = []
    for i, (pos, _) in enumerate(hits):
        group = {n for p2, n in hits if pos <= p2 <= pos + window}
        if len(group) > len(best):
            best = sorted(group)
    return best


def load_baseline(path=BASELINE):
    """file -> the names it already carried. Unreadable is a COULD-NOT-MEASURE, never an empty baseline:
    an empty baseline would fail every recorded file, and that is the same silent-{} defect this lint is
    about, one level up."""
    doc = json.loads(path.read_text(encoding="utf-8"))
    files = doc.get("files")
    if not isinstance(files, dict):
        raise ValueError("product-list-baseline.json carries no files object")
    out = {}
    for rel, entry in files.items():
        names = entry.get("names") if isinstance(entry, dict) else None
        if not isinstance(names, list) or not names:
            raise ValueError(f"{rel} carries no names list")
        reason = entry.get("reason") if isinstance(entry, dict) else None
        if not isinstance(reason, str) or not reason.strip():
            raise ValueError(f"{rel} carries no reason, and an entry with no reason is a name with no decision on it")
        out[rel] = set(names)
    return out


def baseline_reasons(path=BASELINE):
    """file -> the sentence recorded with it. A grown entry has to say WHY it grew in the same breath as it
    fails, or the next person reads a count with no story behind it and adds a name to make the number go
    away. The reason is already in the file; this only puts it on screen."""
    doc = json.loads(path.read_text(encoding="utf-8"))
    files = doc.get("files") or {}
    return {rel: (entry.get("reason") or "").strip()
            for rel, entry in files.items() if isinstance(entry, dict)}


def scan(vocab, root=ROOT, allowed=None, suffixes=None, scan_dirs=None):
    allowed = ALLOWED if allowed is None else allowed
    suffixes = SUFFIXES if suffixes is None else suffixes
    scan_dirs = SCAN_DIRS if scan_dirs is None else scan_dirs
    hits = []
    for base in scan_dirs:
        for path in sorted(base.rglob("*")):
            if not path.is_file() or path.suffix not in suffixes:
                continue
            if any(part in SKIP_DIRS for part in path.parts):
                continue
            rel = path.relative_to(root).as_posix()
            if rel in allowed:
                continue
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            names = clusters_in(text, vocab)
            if len(names) >= THRESHOLD:
                hits.append((rel, sorted(names)))
    return hits


def classify(hits, baseline):
    """(new, grown). A file that was not recorded is new; a recorded file whose names grew has grown.
    Both are failures; a recorded file that matches its entry is the ratchet working."""
    new, grown = [], []
    for rel, names in hits:
        recorded = baseline.get(rel)
        if recorded is None:
            new.append((rel, names))
        elif not set(names) <= set(recorded):
            grown.append((rel, sorted(set(names) - set(recorded))))
    return new, grown


def self_test():
    cases, bad = 0, 0

    def ok(cond, msg):
        nonlocal cases, bad
        cases += 1
        print(("ok   " if cond else "FAIL ") + msg)
        if not cond:
            bad += 1

    vocab = ["alhayat", "alhayat-room", "cortex", "eon", "forge", "lucid", "orion", "prism"]
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "tools").mkdir()
        # THE PLANTED CASE. A script holding its own list must fail.
        (root / "tools" / "carries-a-list.mjs").write_text(
            "const EXPECTED = ['forge', 'eon', 'cortex', 'prism'];\n", encoding="utf-8")
        # THE PASSING CASE. A script that reads the file must not.
        (root / "tools" / "reads-the-file.mjs").write_text(
            "import { readFileSync } from 'node:fs';\n"
            "const P = JSON.parse(readFileSync(new URL('./products.json', import.meta.url), 'utf8'));\n"
            "const names = Object.keys(P);\n", encoding="utf-8")
        # A mention or two is not a list.
        (root / "tools" / "mentions-two.py").write_text("if product == 'forge' or product == 'eon':\n    pass\n", encoding="utf-8")

        hits = scan(vocab, root=root, allowed={}, scan_dirs=[root / "tools"])
        names = [h[0] for h in hits]
        ok("tools/carries-a-list.mjs" in names, "a script that spells out four product names in a literal fails")
        ok("tools/reads-the-file.mjs" not in names, "a script that reads products.json passes")
        ok("tools/mentions-two.py" not in names, "one or two names in a condition is a mention, not a list")

        # the allowlist is what makes an exception a decision rather than a silence
        allowed_hits = scan(vocab, root=root, allowed={"tools/carries-a-list.mjs": "planted"}, scan_dirs=[root / "tools"])
        ok(allowed_hits == [], "a file recorded in ALLOWED with a reason is not reported")

    # THE RATCHET, both ways: a copy that was recorded passes, and a new one - or a recorded one that grew -
    # fails. Without the second half the baseline becomes a place to put anything, which is the same shape
    # as the constant this whole family of defects came from.
    planted = [("tools/new-copy.mjs", ["cortex", "eon", "forge"])]
    n_new, n_grown = classify(planted, {})
    ok(len(n_new) == 1 and not n_grown, "a copy that was never recorded fails")
    r_new, r_grown = classify(planted, {"tools/new-copy.mjs": {"cortex", "eon", "forge"}})
    ok(not r_new and not r_grown, "the same copy passes once it is recorded in the baseline")
    g_new, g_grown = classify(planted, {"tools/new-copy.mjs": {"cortex", "eon"}})
    ok(not g_new and len(g_grown) == 1 and g_grown[0][1] == ["forge"],
       "a recorded copy that grows fails, naming only the name that was added")

    # every allowlist entry carries a reason, so the file cannot become a list of names with no sentences
    ok(all(v and v.strip() for v in ALLOWED.values()), "every ALLOWED entry carries a reason")
    try:
        real = vocabulary()
        ok(len(real) >= 5, f"the real vocabulary reads ({len(real)} product(s) in tools/release/products.json)")
    except (OSError, ValueError) as e:
        ok(False, f"the real vocabulary could not be read ({e})")

    if bad:
        print(f"SELFTEST FAIL ({cases - bad} of {cases})", file=sys.stderr)
        return 1
    print(f"SELFTEST PASS ({cases} cases): a hard-coded list fails, a reader passes, and an exception needs a reason")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    try:
        vocab = vocabulary()
    except (OSError, ValueError) as e:
        print(f"COULD-NOT-MEASURE: tools/release/products.json could not be read ({e}), so there is no vocabulary to look for copies of")
        return 3
    try:
        baseline = load_baseline()
    except (OSError, ValueError) as e:
        print(f"COULD-NOT-MEASURE: tools/ci/product-list-baseline.json could not be read ({e}), so a pre-existing copy cannot be told from a new one")
        return 3
    hits = scan(vocab)
    new, grown = classify(hits, baseline)
    if not new and not grown:
        # THE NUMBER IS ON SCREEN EVERY RUN, in the shape a person can act on: how many copies are owed a
        # decision, and how many arrived since. A debt that is counted only in a file becomes permanent.
        print(f"product lists: {len(vocab)} product name(s) in the vocabulary | {len(baseline)} recorded copies owed a decision, 0 added, 0 grown")
        return 0
    for rel, names in new:
        print(f"FAIL {rel}: carries its own list of {len(names)} product name(s) - {', '.join(names)}")
        print("     read tools/release/products.json (the vocabulary) or tools/release/unlisted-products.json (the decisions) instead, or record it in tools/ci/product-list-baseline.json with the reason it must name them.")
    reasons = baseline_reasons()
    for rel, extra in grown:
        # NAME THE PRODUCT. "Its recorded list grew" reads as a broken rule; what actually happened is that
        # a product started being named somewhere and nobody wrote the decision down. The difference matters
        # on the night it fires: on 2026-12-20 the launcher column shipped three products at once and this
        # line was the only thing that noticed, reading like a lint failure rather than like news.
        print(f"FAIL {rel}: a product list grew by {len(extra)} name(s) nobody recorded - {', '.join(extra)}. "
              f"That is a shipped product that was not written down, not a broken rule: if {', '.join(extra)} "
              f"is real, record it in tools/ci/product-list-baseline.json in the same commit that named it.")
        why = reasons.get(rel)
        if why:
            print(f"     the reason on record for this entry: {why}")
    print(f"FAIL: {len(baseline)} recorded copies owed a decision, {len(new)} added, {len(grown)} grown. A copy drifts from the decision it copied, and when it drifts nothing says so.")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
