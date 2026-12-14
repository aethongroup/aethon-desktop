#!/usr/bin/env python3
"""Every workflow that publishes an APK must install it somewhere or say it did not.

The baseline in tools/ci/apk-install-evidence-baseline.json names the publishers that are silent today.
It may only shrink: a lane that stops publishing, or starts measuring, is removed from it in the same
commit that changes it, and a new silent publisher fails this lint the day it is written. The list is
printed on every run so nobody has to open the file to know what is still owed.
"""
import glob
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location("apk_install_evidence", os.path.join(HERE, "apk-install-evidence.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

BASELINE = os.path.join(HERE, "apk-install-evidence-baseline.json")


def main():
    with open(BASELINE, encoding="utf-8") as fh:
        baseline = json.load(fh)
    known = {f"{b['workflow']}:{b['job']}" for b in baseline["silent"]}
    silent = []
    unreadable = []
    for path in sorted(glob.glob(os.path.join(ROOT, ".github/workflows/*.yml"))):
        try:
            rows = mod.check_workflow(path)
        except Exception as e:  # noqa: BLE001 - a workflow that cannot be read is a finding, not a skip
            # A file that does not parse is a lane that does not run. Counting it as "not a publisher"
            # would hide it, which is how a dead workflow sits in a repo looking like coverage.
            unreadable.append(f"{os.path.basename(path)}: {e.__class__.__name__}: {str(e).splitlines()[0]}")
        for wf, job, verdict in rows:
            if verdict == "SILENT":
                silent.append(f"{wf}:{job}")
    silent = sorted(set(silent))
    for u in unreadable:
        print(f"  UNREADABLE {u}")
    print(f"publishers that publish an APK with no install evidence and no statement: {len(silent)}")
    for s in silent:
        print(("  known  " if s in known else "  NEW    ") + s)
    new = [s for s in silent if s not in known]
    gone = sorted(known - set(silent))
    for g in gone:
        print(f"  gone   {g} (measured now, or no longer publishes - remove it from the baseline)")
    if gone:
        print("FAIL: the baseline names publishers that are no longer silent. Shrink it in this commit.")
        return 1
    if unreadable:
        print(f"FAIL: {len(unreadable)} workflow(s) cannot be parsed, so whether they publish an APK with nothing behind it is unknown")
        return 1
    if new:
        print(f"FAIL: {len(new)} publisher(s) publish an APK with nothing behind it: install it on a device")
        print("      or emulator in the same workflow, or say plainly in the release notes that it was not measured.")
        return 1
    print("PASS: no new silent publisher, and the baseline still matches the tree")
    return 0


if __name__ == "__main__":
    sys.exit(main())
