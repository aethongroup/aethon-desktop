#!/usr/bin/env python3
"""Every Android leg in a publishing workflow must state what its package is, or be listed as owed.

The baseline in tools/ci/android-identity-baseline.json names the legs that ship a package with no
identity today. It may only shrink: a leg that starts reading assets/build-identity.json back out of the
package and failing when it is missing is removed from it in the same commit, and a new leg fails this
lint the day it is written. The list is printed on every run so nobody has to open the file to know what
is still owed.

The hub is why this exists. On 2026-12-17 it published an APK carrying no version.json, no build meta and
nothing else that said which build it was, while five sibling legs each unzipped build-identity.json and
exited 1 without it. Five of six guarded is a convention, not a rule, and a new leg is written without a
convention.
"""
import glob
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location("android_identity", os.path.join(HERE, "android-identity.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

BASELINE = os.path.join(HERE, "android-identity-baseline.json")


def main():
    with open(BASELINE, encoding="utf-8") as fh:
        baseline = json.load(fh)
    known = {f"{b['workflow']}:{b['job']}" for b in baseline["unchecked"]}
    unchecked = []
    unreadable = []
    for path in sorted(glob.glob(os.path.join(ROOT, ".github/workflows/*.yml"))):
        try:
            rows = mod.check_workflow(path)
        except Exception as e:  # noqa: BLE001 - a workflow that cannot be read is a finding, not a skip
            unreadable.append(f"{os.path.basename(path)}: {e.__class__.__name__}: {str(e).splitlines()[0]}")
            continue
        for wf, job, verdict in rows:
            if verdict == "NO-IDENTITY":
                unchecked.append(f"{wf}:{job}")
    unchecked = sorted(set(unchecked))
    for u in unreadable:
        print(f"  UNREADABLE {u}")
    print(f"android legs that ship a package with no identity: {len(unchecked)}")
    for u in unchecked:
        print(("  known  " if u in known else "  NEW    ") + u)
    new = [u for u in unchecked if u not in known]
    gone = sorted(known - set(unchecked))
    for g in gone:
        print(f"  gone   {g} (guarded now, or no longer publishes - remove it from the baseline)")
    if gone:
        print("FAIL: the baseline names legs that are no longer unguarded. Shrink it in this commit.")
        return 1
    if unreadable:
        print(f"FAIL: {len(unreadable)} workflow(s) cannot be parsed, so whether they ship an anonymous package is unknown")
        return 1
    if new:
        print(f"FAIL: {len(new)} android leg(s) ship a package with no identity: read assets/build-identity.json")
        print("      back out of the package and exit 1 when it is missing, the way LUCID, EON and PRISM do.")
        return 1
    print("PASS: no new unguarded leg, and the baseline still matches the tree")
    return 0


if __name__ == "__main__":
    sys.exit(main())
