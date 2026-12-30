#!/usr/bin/env python3
"""A release workflow may only ask the publish gate about a family that products.json declares.

WHY THIS IS A LINT AND NOT A SENTENCE IN THE GATE. tools/release/publish-platforms.sh already refuses an
undeclared family by name, and that refusal is correct - but it arrives at the END of a release workflow, after
the build has run. On 2026-12-30 that cost PRISM mac a whole run: the dmg built, was probed, and the publish
step refused with "no release platform set is declared for the family 'prism-mac' in tools/release/products.json"
- a family that had been deliberately removed from that file on 2026-12-28, because PRISM's mac ships under
prism-desktop. The workflow and the data had disagreed for two days and the only surface that could see it was
the one that runs last.

So the disagreement is measured here instead, over the tree, before any run: every call to a tool that reads
release_platforms names its family, and every one of those names is looked up. The failure names the file, the
line, the family it asked for, and the closest declared family, because "no such family" without the name the
caller asked for is the message that leaves a lane guessing.

WHAT IS IN SCOPE. The two readers of release_platforms that a workflow names a family for:
  tools/release/publish-platforms.sh  --family <name>   the gate that decides publication
  tools/release/desk-expect.mjs       --family <name>   the desk release's expected-asset check
A workflow that passes no --family is NOT in scope: the gate derives the family from the tag at run time, and
this lint cannot see a tag. Those calls are printed as NOT-MEASURED with their file and line, so the hole is
named rather than silent - and when the gate refuses one of them, the annotation carries the sentence.

WHAT IS DELIBERATELY OUT OF SCOPE. resolve-version.mjs, the android version tools and pick-pair.mjs also take
--family, but for them a family is a TAG SHAPE (nur-android-v, ferry-android, version_order_family), not an
entry in release_platforms. Checking those against this file would red every Android lane on a correct tree,
which is the failure mode this lint exists to prevent, in the other direction.

Exit: 0 every family asked for is declared, 1 a workflow asks for a family that is not declared, 3 something
needed to answer could not be read (a products.json that will not parse, or a --family whose value is a
variable this lint cannot resolve).

Usage: lint-release-families.py [--self-test]
"""
import json
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PRODUCTS = ROOT / "tools" / "release" / "products.json"
WORKFLOWS = ROOT / ".github" / "workflows"

# The tools whose --family argument is a key of release_platforms.
FAMILY_READERS = ("publish-platforms.sh", "desk-expect.mjs")

FAMILY_ARG = re.compile(r"--family[=\s]+(\S+)")


def declared_families(products_path):
    """The families products.json declares. Raises on anything it cannot read."""
    data = json.loads(Path(products_path).read_text(encoding="utf-8"))
    platforms = data.get("release_platforms")
    if not isinstance(platforms, dict):
        raise ValueError("products.json has no release_platforms object")
    return sorted(k for k in platforms if not k.startswith("_"))


def scan(workflows_dir):
    """Every --family a workflow hands to a gate. Returns (named, unresolved).

    named:      [(path, line, tool, family)]
    unresolved: [(path, line, tool, raw)] - a value that is a variable, not a literal.
    """
    named, unresolved = [], []
    for path in sorted(Path(workflows_dir).glob("*.yml")):
        for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            for tool in FAMILY_READERS:
                if tool not in line:
                    continue
                for raw in FAMILY_ARG.findall(line):
                    value = raw.strip().strip('"').strip("'")
                    if value.startswith("$") or "${" in value:
                        unresolved.append((str(path), number, tool, raw))
                    else:
                        named.append((str(path), number, tool, value))
    return named, unresolved


def compare(named, declared):
    """The families asked for that products.json does not declare, with the closest declared name."""
    declared_set = set(declared)
    missing = []
    for path, line, tool, family in named:
        if family in declared_set:
            continue
        # The closest declared family, for the sentence: same first token, or a shared prefix.
        head = family.split("-")[0]
        near = [d for d in declared if d.split("-")[0] == head]
        near.sort(key=lambda d: (-_shared(d, family), d))
        # Up to three, never one: a single "closest" guess for prism-mac would be prism-android by alphabetical
        # luck, and a suggestion that is wrong is worse than a short list a person reads.
        missing.append((path, line, tool, family, near[:3]))
    return missing


def _shared(a, b):
    n = 0
    for x, y in zip(a, b):
        if x != y:
            break
        n += 1
    return n


def report(named, unresolved, missing):
    for path, line, tool, family, near in missing:
        where = path.split("/.github/")[-1]
        print(f"FAIL: {where}:{line} asks {tool} for family '{family}', and tools/release/products.json "
              f"declares no such family.")
        if near:
            print(f"      declared families with the same first name: {', '.join(near)}. A workflow that asks "
                  f"for a family the release table does not carry refuses at publish time, after the build "
                  f"has run.")
        else:
            print("      no declared family shares its first name, so this is a name nothing reads.")
    for path, line, tool, raw in unresolved:
        where = path.split("/.github/")[-1]
        print(f"COULD-NOT-RUN: {where}:{line} asks {tool} for a family this lint cannot resolve ({raw}), "
              f"so whether it is declared was not measured.")
    print(f"release families: {len(named)} call(s) name a family, {len(named) - len(missing)} declared, "
          f"{len(missing)} not declared, {len(unresolved)} not measured")


def self_test():
    """Both directions on a fixture tree, plus the two cannot-look paths."""
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / ".github" / "workflows").mkdir(parents=True)
        products = root / "products.json"
        products.write_text(json.dumps({"release_platforms": {
            "_note": "a note, not a family",
            "prism-desktop": {"platforms": ["mac", "windows", "linux"]},
            "cortex-desktop": {"platforms": ["mac", "windows", "linux"]},
        }}), encoding="utf-8")
        declared = declared_families(products)

        wf = root / ".github" / "workflows" / "ask.yml"
        wf.write_text(
            "          bash tools/release/publish-platforms.sh \"$TAG\" --family prism-desktop\n"
            "          node tools/release/desk-expect.mjs --family cortex-desktop --assets /tmp/a.json\n",
            encoding="utf-8")
        named, unresolved = scan(root / ".github" / "workflows")
        got = compare(named, declared)
        if named and not got and not unresolved:
            print(f"ok   a declared family passes ({len(named)} call(s) read)")
        else:
            print(f"FAIL a declared family was flagged: {got} unresolved={unresolved}")
            bad += 1

        wf.write_text("          bash tools/release/publish-platforms.sh \"$TAG\" --family prism-mac\n",
                      encoding="utf-8")
        named, unresolved = scan(root / ".github" / "workflows")
        got = compare(named, declared)
        if len(got) == 1 and got[0][3] == "prism-mac" and "prism-desktop" in (got[0][4] or []):
            print("ok   an undeclared family is caught by name, with the closest declared one beside it")
        else:
            print(f"FAIL prism-mac was not caught as prism-mac: {got}")
            bad += 1

        wf.write_text("          bash tools/release/publish-platforms.sh \"$TAG\" --family \"$FAMILY\"\n",
                      encoding="utf-8")
        named, unresolved = scan(root / ".github" / "workflows")
        if not named and len(unresolved) == 1:
            print("ok   a family this lint cannot resolve is reported, not passed as green")
        else:
            print(f"FAIL a variable family was not reported as unmeasured: named={named} unresolved={unresolved}")
            bad += 1

        # A tool that takes --family for a TAG SHAPE must not be read as a release family.
        wf.write_text("            --family nur-android-v --apk \"$APK\" --scheme minor100\n", encoding="utf-8")
        named, unresolved = scan(root / ".github" / "workflows")
        if not named and not unresolved:
            print("ok   an android tag-shape family is out of scope and not flagged")
        else:
            print(f"FAIL an android tag-shape family was read as a release family: {named} {unresolved}")
            bad += 1

        products.write_text("{}", encoding="utf-8")
        try:
            declared_families(products)
            print("FAIL products.json with no release_platforms did not raise")
            bad += 1
        except ValueError:
            print("ok   a products.json with no release_platforms is a cannot-look, not an empty vocabulary")

    print("self-test: " + ("all cases behaved" if bad == 0 else f"{bad} case(s) misbehaved"))
    return 0 if bad == 0 else 1


def main():
    if "--self-test" in sys.argv:
        return self_test()
    try:
        declared = declared_families(PRODUCTS)
    except (OSError, ValueError) as exc:
        print(f"COULD-NOT-RUN: tools/release/products.json could not be read ({exc}), so whether any workflow "
              f"asks for a declared family was not measured.")
        return 3
    named, unresolved = scan(WORKFLOWS)
    missing = compare(named, declared)
    report(named, unresolved, missing)
    if missing:
        return 1
    if unresolved:
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
