#!/usr/bin/env python3
"""The named live-only vars of a Worker, printed as the list live-vars-check.sh takes.

    live-only-vars.py --file alhayat-room/deploy/live-only-vars.json          prints BRIDGE_URL,BRIDGE_KEY,...
    live-only-vars.py --file ... --explain                                    prints each name with its reason
    live-only-vars.py --self-test

WHY A FILE AND A READER RATHER THAN A LIST IN THE WORKFLOW. The rule in live-vars-check.sh is "the live vars
are the declared vars, or the difference has a name", and a name typed inline in a workflow is a name with no
reason beside it: the next person cannot tell an intentional secret from a leftover one, and adding a var is
one comma away from silencing a real drift. So each name carries why it is live-only and the date it was
written down, and this reader refuses the file when either is missing - the run stops with the entry named
rather than passing over a nameless exception.

A name that is NOT in the file still fails the drift check. That is the whole point of naming these: the
check keeps working for every var nobody has thought about yet.
"""
import json
import sys

FIELDS = ("name", "reason", "added")


def load(path):
    with open(path, encoding="utf8") as f:
        doc = json.load(f)
    entries = doc.get("live_only")
    if not isinstance(entries, list):
        raise ValueError("the file carries no live_only list")
    return doc, entries


def validate(entries):
    """Returns (names, problems). Every problem is named, never counted."""
    names, problems = [], []
    for i, e in enumerate(entries):
        if not isinstance(e, dict):
            problems.append("entry %d is not an object" % i)
            continue
        for f in FIELDS:
            if not str(e.get(f) or "").strip():
                problems.append("entry %d (%s) has no %s" % (i, e.get("name") or "unnamed", f))
        added = str(e.get("added") or "")
        if added and not (len(added) == 10 and added[4] == "-" and added[7] == "-"):
            problems.append('entry %d (%s) has added="%s", which is not a YYYY-MM-DD date'
                            % (i, e.get("name") or "unnamed", added))
        name = str(e.get("name") or "").strip()
        if name and name not in names:
            names.append(name)
    return names, problems


def self_test():
    ok = total = 0

    def case(name, want, got):
        nonlocal ok, total
        total += 1
        if got == want:
            ok += 1
            print("PASS self-test: %s" % name)
        else:
            print("FAIL self-test: %s: got %r, wanted %r" % (name, got, want))

    good = [{"name": "A", "reason": "r", "added": "2026-12-27"},
            {"name": "B", "reason": "r", "added": "2026-12-23"}]
    names, problems = validate(good)
    case("a named entry with a reason and a date is accepted", (["A", "B"], []), (names, problems))

    names, problems = validate([{"name": "A", "reason": "", "added": "2026-12-27"}])
    case("an entry with no reason is refused, and named", (["A"], 1), (names, len(problems)))

    names, problems = validate([{"name": "A", "reason": "r", "added": ""}])
    case("an entry with no date is refused", 1, len(problems))

    names, problems = validate([{"name": "A", "reason": "r", "added": "27-12-2026"}])
    case("a date that is not YYYY-MM-DD is refused", 1, len(problems))

    names, problems = validate([{"name": "A", "reason": "r", "added": "2026-12-27"},
                                {"name": "A", "reason": "r2", "added": "2026-12-27"}])
    case("a name written twice is listed once", ["A"], names)

    # The control that matters: a live-only var the file does not name is not in the list, so the drift
    # check still fails on it. This is asserted as a fact about the output, not as an opinion.
    names, _ = validate(good)
    case("a var the file does not name is absent from the list, so it still reds", False, "TURN_KEY_NEW" in names)

    print("self-test: %d/%d" % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
    path = None
    for i, a in enumerate(argv):
        if a == "--file" and i + 1 < len(argv):
            path = argv[i + 1]
    if not path:
        print("usage: live-only-vars.py --file <json> [--explain] | --self-test", file=sys.stderr)
        return 2
    try:
        doc, entries = load(path)
    except (OSError, ValueError) as e:
        print("COULD-NOT-RUN: %s could not be read as a live-only var list (%s), so the drift check has no "
              "allowlist and nothing about the live-only vars was established." % (path, e))
        return 3
    names, problems = validate(entries)
    if problems:
        for p in problems:
            print("FAIL %s: %s - a live-only var needs a reason and the date it was written down, so the "
                  "next person can tell an intentional secret from a leftover one." % (path, p))
        return 1
    if "--explain" in argv:
        for e in entries:
            print("%-16s %s  %s" % (e["name"], e["added"], e["reason"]))
        return 0
    print(",".join(names))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
