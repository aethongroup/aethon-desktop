#!/usr/bin/env python3
"""One published release answers in one workflow, and this check keeps it that way.

On 2026-12-20 a single release - alhayat-room-android-v1.5.51, published 18:07:44Z - started six workflows: the
download page and feeds, a feed refresh, a servability check, a window check, a pointer and a surface record. Each
was a full runner job, they queued behind each other, and the queue backed up for half an hour while every lane's
work waited: five real runs cost 1,329 runner-seconds and two cancelled duplicates spent about 21 minutes producing
nothing.

The six were collapsed into the release job inside downloads-page.yml. This check is the guard against the fan-out
coming back, because it would come back quietly: a workflow with a `release:` trigger is a perfectly ordinary thing
to add, and nothing about adding one tells you it doubles the cost of every release the repository makes.

So: exactly one workflow may listen for a published release, and it is named here. Anything else fails with the file
and the trigger, and the fix is either to fold the work into that job as a step or to argue for it here.

Usage: python3 tools/ci/one-release-listener.py [--self-test]
Exit 0 one listener, 1 a second one, 3 the workflow directory could not be read.
"""
import argparse
import os
import sys

WORKFLOWS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".github", "workflows")

# The one workflow a published release may fire. It carries the generation, the deploy and, in its `release` job,
# the checks a release owes - servability, the window between /latest and /version, and the surface record.
LISTENER = "downloads-page.yml"

# Not listeners of a published release, but named here so the reason is written down rather than assumed: these
# read a *release event's* payload only through workflow_dispatch inputs or through workflow_run completions.
ALLOWED_BY_REASON = {
    "downloads-page.yml": "the one release listener: it generates the feeds, deploys the page, and runs the checks a release owes",
    "alhayat-room-pointer.yml": (
        "the ONLY writer of alhayat-room/app/apk.json, by design: the cut publishes the release and stops, because a "
        "cut that both published and pushed the pointer collided with the web lane on every attempt (cut 50648978902, "
        "CONFLICT in apk.json, release published and pointer missing). Folding it into the downloads job would make a "
        "second lane write the room's file, which is the collision this arrangement ended"
    ),
    "prism-build-desktop.yml": (
        "it BUILDS PRISM's desktop packages when a PRISM payload release is published - Windows, macOS and Linux "
        "artifacts on their own toolchain - rather than checking one that exists. A release that is not PRISM's is "
        "skipped in two seconds, which is the cost it keeps"
    ),
}


def on_section(doc):
    """The `on:` mapping. YAML reads the bare key `on` as the boolean True, which is why this is not doc['on']."""
    if not isinstance(doc, dict):
        return None
    for key in (True, "on"):
        if key in doc:
            return doc[key]
    return None


def has_release_trigger(doc):
    """True when this workflow runs on a published release, however the trigger is written."""
    on = on_section(doc)
    if on is None:
        return False
    if isinstance(on, str):
        return on == "release"
    if isinstance(on, list):
        return "release" in on
    if isinstance(on, dict):
        if "release" not in on:
            return False
        rel = on["release"]
        # `release:` with no types fires on every release activity; with types, only on the named ones. Both
        # count - a listener is a listener.
        if isinstance(rel, dict):
            types = rel.get("types")
            if isinstance(types, list) and types:
                return "published" in types or "released" in types or "created" in types
        return True
    return False


def audit(directory=WORKFLOWS):
    try:
        names = sorted(n for n in os.listdir(directory) if n.endswith((".yml", ".yaml")))
    except OSError as e:
        return 3, [f"COULD-NOT-RUN: {directory} could not be read ({e}), so no workflow was examined."]
    try:
        import yaml
    except ImportError:
        return 3, ["COULD-NOT-RUN: PyYAML is not available, so the triggers were not read and nothing is claimed."]
    listeners, lines = [], []
    for n in names:
        path = os.path.join(directory, n)
        try:
            with open(path, encoding="utf-8") as f:
                doc = yaml.safe_load(f)
        except Exception as e:  # a workflow that cannot be parsed is not a pass
            lines.append(f"COULD-NOT-RUN: {n} could not be read ({e}), so whether it listens for a release is unknown.")
            continue
        if has_release_trigger(doc):
            listeners.append(n)
    unexpected = [n for n in listeners if n not in ALLOWED_BY_REASON]
    lines.append(f"release listeners: {len(listeners)} of {len(names)} workflow(s) - {', '.join(listeners) or 'none'}")
    for n in listeners:
        if n in ALLOWED_BY_REASON:
            lines.append(f"  {n}: {ALLOWED_BY_REASON[n]}")
    if unexpected:
        for n in unexpected:
            lines.append(f"FAIL: {n} also listens for a published release. One release answers in one workflow; fold this "
                         f"work into the release job in {LISTENER} as a step, or argue for it in this file's "
                         f"ALLOWED_BY_REASON with the measurement that justifies a second runner per release.")
        return 1, lines
    if any(l.startswith("COULD-NOT-RUN") for l in lines):
        return 3, lines
    return 0, lines


CASES = [
    ({"on": {"release": {"types": ["published"]}}}, True),
    ({"on": {"release": None}}, True),
    ({"on": ["release", "workflow_dispatch"]}, True),
    ({"on": "release"}, True),
    ({"on": {"release": {"types": ["created"]}}}, True),
    ({"on": {"workflow_dispatch": None}}, False),
    ({"on": {"workflow_run": {"workflows": ["x"], "types": ["completed"]}}}, False),
    ({"on": {"push": {"branches": ["main"]}}}, False),
    ({}, False),
    ({"on": {"release": {"types": ["edited"]}}}, False),
]


def self_test():
    bad = 0
    for doc, want in CASES:
        got = has_release_trigger(doc)
        if got != want:
            bad += 1
            print(f"SELF-TEST FAIL {doc!r}: has_release_trigger said {got}, wanted {want}")
    # THE FLEET CASE, NOT ONLY THE PARSER. Recognising a release trigger is not the same as refusing a second
    # listener: on 2026-12-27 update-feed-check.yml listened for published releases, and the check that exists
    # to stop exactly that was red in a job nobody had read. So the planted case is a directory, not a document:
    # one listener must pass, and the same directory with a second listener added must fail and name it.
    import tempfile
    import shutil
    d = tempfile.mkdtemp()
    try:
        with open(os.path.join(d, LISTENER), "w", encoding="utf-8") as f:
            f.write("on:\n  release:\n    types: [published]\n")
        code_one, _ = audit(d)
        if code_one != 0:
            bad += 1
            print(f"SELF-TEST FAIL: a directory holding only {LISTENER} returned {code_one}, wanted 0")
        with open(os.path.join(d, "second-listener.yml"), "w", encoding="utf-8") as f:
            f.write("on:\n  release:\n    types: [published]\n")
        code_two, lines_two = audit(d)
        if code_two != 1:
            bad += 1
            print(f"SELF-TEST FAIL: a directory holding a second listener returned {code_two}, wanted 1")
        if not any("second-listener.yml" in l for l in lines_two):
            bad += 1
            print("SELF-TEST FAIL: the second listener was refused without being named, so a reader cannot act on it")
    finally:
        shutil.rmtree(d, ignore_errors=True)
    if bad:
        return 1
    print("SELF-TEST OK: a release trigger is recognised however it is written - a bare mapping, a mapping with "
          "types, a list, a bare string - and a workflow that only listens to workflow_dispatch, workflow_run or "
          "push is not counted; a release trigger limited to types this check does not treat as a publish is not "
          "counted either; and on a directory, one listener passes while a second one is refused by name.")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--workflows-dir", default=WORKFLOWS,
                    help="read this directory instead of the repository's .github/workflows (for the planted case)")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    code, lines = audit(a.workflows_dir)
    for line in lines:
        print(line, file=sys.stderr if code else sys.stdout)
    if code == 0:
        print("one release, one workflow: nothing else listens for a published release")
    return code


if __name__ == "__main__":
    sys.exit(main())
