#!/usr/bin/env python3
"""Every generated tree in this repository is in the table, and every row in the table is a tree.

WHY THIS EXISTS. On 2026-12-27 a title change landed in cortex/site-src/public/index.html without the build that
produces it, and the deploy went red at "The tree is the build of its own source". The guard was right; the rule it
enforces was written down nowhere, and the answer to "which patches must carry a build" is not a rule about patches
but a table of trees. A table nothing verifies goes stale the first time someone adds a fifth tree, and then it is
worse than no table because it reads as complete - so this check SEARCHES for the trees rather than trusting the
file, and it fails in both directions: a tree missing from the table, and a row naming a tree that no longer exists.

Usage: lint-generated-trees.py [--root DIR] [--table FILE] [--self-test]
Exit: 0 the table and the repository agree; 1 they do not; 3 could not measure.
"""
import argparse
import json
import os
import sys

# A PREFIX, NOT THREE EXACT NAMES. The first version of this list was ("build.mjs", "build.cjs", "build.py") and
# it missed sentrix-engine/port, whose generator is build-port.py - the same defect as a hardcoded list of trees,
# one level down. Every candidate found this way is recorded in the table, as a generated tree or as excluded
# with the reason, so a new one is a row with a decision rather than an absence.
BUILD_SCRIPT_PREFIX = "build"
BUILD_SCRIPT_SUFFIXES = (".mjs", ".cjs", ".py")
SKIP_DIRS = {".git", "node_modules", "dist", "build", ".next", "vendor"}


def discover(root):
    """Directories holding a build script, found by looking rather than by trusting a list."""
    found = set()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        rel = os.path.relpath(dirpath, root)
        depth = 0 if rel == "." else rel.count(os.sep) + 1
        if depth > 3:
            dirnames[:] = []
            continue
        for name in filenames:
            if name.startswith(BUILD_SCRIPT_PREFIX) and name.endswith(BUILD_SCRIPT_SUFFIXES):
                found.add(rel if rel != "." else ".")
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--table", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "generated-trees.json"))
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()

    if a.self_test:
        import json as _json
        import tempfile
        ok = True
        with tempfile.TemporaryDirectory() as tmp:
            # A FIXTURE TREE, NOT THIS REPOSITORY'S TABLE. The first version of this self-test copied the real
            # table into a temp directory and then discovered trees there, so every real row read as stale and
            # the case proved nothing about the case it was testing.
            table = os.path.join(tmp, "generated-trees.json")
            os.makedirs(os.path.join(tmp, "kept"))
            open(os.path.join(tmp, "kept", "build.mjs"), "w").write("// build\n")
            _json.dump({"trees": [{"tree": "kept", "regenerates": "node kept/build.mjs", "refused_by": "the fixture"}]},
                       open(table, "w"))

            os.makedirs(os.path.join(tmp, "newthing"))
            open(os.path.join(tmp, "newthing", "build.mjs"), "w").write("// build\n")
            rc, out = run(tmp, table)
            if rc != 1 or "newthing" not in out:
                print(f"FAIL: a generated tree that is not in the table was not refused (exit {rc}):\n{out}")
                ok = False
            else:
                print("PASS: a generated tree that is not in the table is refused, and named")
            os.remove(os.path.join(tmp, "newthing", "build.mjs"))
            os.rmdir(os.path.join(tmp, "newthing"))
            rc, out = run(tmp, table)
            if rc != 0:
                print(f"FAIL: with every tree recorded the check still failed (exit {rc}):\n{out}")
                ok = False
            else:
                print("PASS: with every tree recorded, the check passes")

            doc = _json.load(open(table))
            doc["trees"].append({"tree": "gone/tree", "regenerates": "x", "refused_by": "y"})
            _json.dump(doc, open(table, "w"))
            rc, out = run(tmp, table)
            if rc != 1 or "gone/tree" not in out:
                print(f"FAIL: a row naming a tree that no longer exists was not refused (exit {rc}):\n{out}")
                ok = False
            else:
                print("PASS: a row naming a tree that no longer exists is refused, and named")
        print(f"self-test: {'PASS' if ok else 'FAIL'}")
        return 0 if ok else 1

    rc, out = run(a.root, a.table)
    sys.stdout.write(out)
    return rc


def run(root, table_path):
    if not os.path.exists(table_path):
        return 3, f"COULD-NOT-RUN: no table at {table_path}, so which trees are generated is not recorded anywhere\n"
    try:
        doc = json.load(open(table_path))
    except Exception as exc:
        return 3, f"COULD-NOT-RUN: {table_path} could not be read as JSON ({exc})\n"
    rows = doc.get("trees")
    if not isinstance(rows, list):
        return 3, f"COULD-NOT-RUN: {table_path} has no 'trees' list, so the table says nothing\n"
    recorded = {r.get("tree") for r in rows if isinstance(r, dict)}
    found = discover(root)
    missing = sorted(t for t in found if t not in recorded)
    stale = sorted(t for t in recorded if t and t not in found)
    out = [f"{len(found)} generated tree(s) found, {len(recorded)} recorded"]
    for r in sorted(rows, key=lambda x: str(x.get("tree"))):
        if isinstance(r, dict):
            out.append(f"  {r.get('tree')}: {r.get('regenerates')}  [refused by: {r.get('refused_by')}]")
    for t in missing:
        out.append(f"FAIL: {t} holds a build script and is not in the table - add it with the command that regenerates it and the place a stale one is refused, or the next patch to it will not know it must carry a build")
    for t in stale:
        out.append(f"FAIL: the table names {t} and no build script is there - a row for a tree that no longer exists reads as a guard that is not there")
    if missing or stale:
        out.append(f"FAIL: {len(missing)} unrecorded tree(s), {len(stale)} stale row(s)")
        return 1, "\n".join(out) + "\n"
    return 0, "\n".join(out) + "\n"


if __name__ == "__main__":
    sys.exit(main())
