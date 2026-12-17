#!/usr/bin/env python3
"""A workflow key that appears twice is a workflow GitHub will not load.

Every YAML parser in the chain - safe_load here, actionlint, the editor - keeps the last of two identical
keys and says nothing. GitHub refuses the file outright: runs 50023105892 and 50023136593 on 2026-12-17 were
zero-job, 0.0-second runs named by their path instead of by the workflow, because .github/workflows/
datum-hub.yml declared `env:` twice in one step (BUILD_ID in the first, the three signing secrets in the
second). Nothing failed; nothing ran.

So this reads every workflow with a loader that REFUSES a duplicate key instead of resolving it.

usage: lint-duplicate-workflow-keys.py [--self-test]
exit: 0 no duplicates / 1 duplicates found (each named) / 3 could not look
"""
import glob
import os
import sys

try:
    import yaml
except ImportError:  # pragma: no cover
    print("COULD-NOT-RUN: pyyaml is not installed, so no workflow could be read")
    sys.exit(3)


class _Strict(yaml.SafeLoader):
    """SafeLoader that refuses a duplicate key rather than keeping the last one."""


def _construct_mapping(loader, node, deep=False):
    seen = {}
    for key_node, _ in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in seen:
            # BOTH lines, not just the second: the fix is to merge the two, and a log that names one of them
            # makes the reader open the file to find the other.
            raise ValueError("duplicate key %r at line %d, already given at line %d"
                             % (key, key_node.start_mark.line + 1, seen[key]))
        seen[key] = key_node.start_mark.line + 1
    return yaml.SafeLoader.construct_mapping(loader, node, deep)


_Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _construct_mapping)


class Unparseable(Exception):
    """A document this check cannot read, which is a fact about the file and not a pass."""


def check_text(text, name="<text>"):
    """Returns a list of findings: [] means the document has no duplicate key.

    A document that will not parse raises Unparseable rather than returning []. This used to return an empty
    list with the comment "somebody else's red", which is only true while something else in the chain parses
    every workflow - lint-workflow-shell.py does today. The day that changes, this check would go quiet on a
    broken file, which is the shape we keep finding: green because blind. So it says so itself.
    """
    try:
        yaml.load(text, Loader=_Strict)
        return []
    except ValueError as e:
        return ["%s: %s" % (name, e)]
    except yaml.YAMLError as e:
        raise Unparseable("%s does not parse (%s), so whether it carries a duplicate key was not measured"
                          % (name, str(e).splitlines()[0] if str(e) else "no reason given"))


def self_test():
    cases = [
        ("two env keys in one step",
         "jobs:\n  a:\n    steps:\n      - name: x\n        env:\n          A: 1\n        working-directory: d\n        env:\n          B: 2\n        run: echo\n",
         1),
        ("the same key twice in a mapping",
         "a:\n  k: 1\n  k: 2\n",
         1),
        ("one env key, two variables",
         "jobs:\n  a:\n    steps:\n      - name: x\n        working-directory: d\n        env:\n          A: 1\n          B: 2\n        run: echo\n",
         0),
        ("the same name in two different steps is fine",
         "jobs:\n  a:\n    steps:\n      - name: x\n        env:\n          A: 1\n        run: echo\n      - name: x\n        env:\n          A: 1\n        run: echo\n",
         0),
    ]
    bad = 0
    for label, text, want in cases:
        got = len(check_text(text))
        ok = got == want
        print("%s self-test: %s -> %d finding(s) (wanted %d)" % ("PASS" if ok else "FAIL", label, got, want))
        if not ok:
            bad += 1
    # A document that will not parse is named, not passed. This is the case that used to return [].
    try:
        check_text("a: [unclosed\n", "planted.yml")
        print("FAIL self-test: a document that does not parse was reported as having no duplicate key")
        bad += 1
    except Unparseable as e:
        ok = "planted.yml" in str(e) and "not measured" in str(e)
        print("%s self-test: a document that does not parse is named and not measured (%s)"
              % ("PASS" if ok else "FAIL", str(e)[:60]))
        if not ok:
            bad += 1
    cases_total = len(cases) + 1
    print("self-test: %d of %d cases correct" % (cases_total - bad, cases_total))
    return 0 if bad == 0 else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
    files = sorted(glob.glob(os.path.join(".github", "workflows", "*.yml")) +
                   glob.glob(os.path.join(".github", "workflows", "*.yaml")))
    if not files:
        print("COULD-NOT-RUN: no workflow files were found under .github/workflows, so nothing was read")
        return 3
    findings = []
    for f in files:
        try:
            findings.extend(check_text(open(f, encoding="utf-8").read(), f))
        except OSError as e:
            print("COULD-NOT-RUN: %s could not be read (%s)" % (f, e))
            return 3
        except Unparseable as e:
            print("COULD-NOT-RUN: %s" % e)
            return 3
    for line in findings:
        print("DUPLICATE KEY: " + line)
    if findings:
        print("A duplicate key is a workflow GitHub will not load: it is a zero-job run, not a red.")
        return 1
    print("no workflow carries a duplicate key (%d file(s) read)" % len(files))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
