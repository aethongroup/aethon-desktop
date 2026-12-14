#!/usr/bin/env python3
"""Every step in every workflow is a step GitHub can run, and no key is written twice.

Why this exists. On 2026-12-14 a script inserted a step into thirteen workflows and, in seven of them, put
it between a step's `uses:` and that step's `with:` - so the original step ended up with `run` and `with`
and no `uses`, and GitHub refused the whole file. PyYAML loaded all seven happily: it is valid YAML and
invalid Actions, which is why the parse-level check that was run called them clean. The check that was
claimed - "every inserted step is a step with a run" - passed because the inserted step WAS a valid step;
the damaged one was the step beside it, and nothing looked at that.

So the assertion is about the shape of every step, not about the one that was just written:
  - exactly one of `uses` or `run` is present;
  - `with` appears only on a step that has `uses`;
  - `name`, `env`, `if`, `id` and friends may appear on either.

A second shape, found the same day from the other side: a duplicated key. An insertion that landed between
a checkout step's `uses:` and its `with:` left that step with two `with:` keys, and PyYAML reads a duplicate
as the last one and says nothing - so the file was valid YAML, invalid Actions, and GitHub refused it with a
zero-job run. Two files went out that way (redline-android-lang.yml, alhayat-android-publish.yml) after every
parsing check had passed them. So duplicates are a failure here too, at every level of every file.

Exit 0 when every step is well-formed and no key is duplicated, 1 with each offending file/job/step named, 3
when a file cannot be read as YAML at all (that is a different fault and is said as such).
"""
import glob
import os
import sys
import tempfile

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

class _NoDuplicates(yaml.SafeLoader):
    """PyYAML silently keeps the last of two identical keys. GitHub refuses the file instead."""

    def construct_mapping(self, node, deep=False):
        seen = {}
        for key_node, _ in node.value:
            key = key_node.value if hasattr(key_node, "value") else None
            if key in seen:
                self.duplicate_keys.append((key, key_node.start_mark.line + 1))
            seen[key] = True
        return super().construct_mapping(node, deep=deep)


STEP_ONLY_USES = {"uses"}
STEP_ONLY_RUN = {"run"}


SELF_TEST_CASES = [
    ("with and no uses - the shape that broke seven workflows on 2026-12-14", 1, """
name: planted
on: [push]
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: Check out
        uses: actions/checkout@v4
      - name: The harness
        with:
          ref: abc
        run: echo hi
"""),
    ("both uses and run on one step", 1, """
name: planted
on: [push]
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: Both
        uses: actions/checkout@v4
        run: echo hi
"""),
    ("neither uses nor run", 1, """
name: planted
on: [push]
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: Nothing
"""),
    ("a key written twice in one step - valid YAML, invalid workflow", 1, """
name: planted
on: [push]
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: Check out
        uses: actions/checkout@v4
      - uses: actions/checkout@v4
        with:
          ref: abc
        with:
          path: harness
"""),
    ("a uses step with with, and a run step beside it", 0, """
name: planted
on: [push]
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: Check out
        uses: actions/checkout@v4
        with:
          ref: abc
      - name: The harness
        shell: bash
        run: echo hi
"""),
]


def self_test():
    """The check has to be able to fail. Each case is a whole file, not a snippet of one: the defect this
    lint was written for was a file that loaded as YAML and was refused by GitHub, and a snippet cannot
    show that."""
    failed = 0
    with tempfile.TemporaryDirectory() as d:
        for i, (why, want, body) in enumerate(SELF_TEST_CASES):
            path = os.path.join(d, "case%d.yml" % i)
            open(path, "w").write(body)
            got = main([path])
            ok = got == want
            print("%s %s (exit %d, wanted %d)" % ("PASS" if ok else "FAIL", why, got, want))
            failed += 0 if ok else 1
    if failed:
        print("%d self-test case(s) did not behave - the check cannot be trusted until they do" % failed)
        return 1
    print("all %d self-test cases behave" % len(SELF_TEST_CASES))
    return 0


def main(argv):
    paths = argv or sorted(glob.glob(".github/workflows/*.yml") + glob.glob(".github/workflows/*.yaml")
                           + glob.glob(".github/actions/*/action.yml"))
    bad = 0
    unreadable = 0
    for p in paths:
        loader = _NoDuplicates(open(p).read())
        loader.duplicate_keys = []
        try:
            doc = loader.get_single_data()
        except Exception as e:  # noqa: BLE001
            print("COULD-NOT-RUN: %s is not readable YAML: %s" % (p, e))
            unreadable += 1
            continue
        finally:
            loader.dispose()
        for key, line in loader.duplicate_keys:
            print("FAIL %s line %d: %r is written twice in the same mapping - GitHub refuses the file, "
                  "and YAML keeps only the last one, so every parse-level check passes it" % (p, line, key))
            bad += 1
        if not isinstance(doc, dict):
            continue
        jobs = doc.get("jobs") or {}
        for job_name, job in jobs.items():
            if not isinstance(job, dict):
                continue
            for i, step in enumerate(job.get("steps") or []):
                if not isinstance(step, dict):
                    print("FAIL %s job %s step %d: not a mapping" % (p, job_name, i + 1))
                    bad += 1
                    continue
                has_uses, has_run = "uses" in step, "run" in step
                label = step.get("name") or step.get("uses") or step.get("run", "")[:40]
                if has_uses and has_run:
                    print("FAIL %s job %s step %d (%s): has both uses and run - GitHub refuses the file"
                          % (p, job_name, i + 1, label))
                    bad += 1
                elif not has_uses and not has_run:
                    print("FAIL %s job %s step %d (%s): has neither uses nor run - GitHub refuses the file"
                          % (p, job_name, i + 1, label))
                    bad += 1
                if "with" in step and not has_uses:
                    print("FAIL %s job %s step %d (%s): has with but no uses - the with belongs to another step"
                          % (p, job_name, i + 1, label))
                    bad += 1
        # composite actions keep their steps under runs.steps
        runs = doc.get("runs")
        if isinstance(runs, dict):
            for i, step in enumerate(runs.get("steps") or []):
                if not isinstance(step, dict):
                    continue
                if ("uses" in step) and ("run" in step):
                    print("FAIL %s action step %d: has both uses and run" % (p, i + 1))
                    bad += 1
                if "with" in step and "uses" not in step:
                    print("FAIL %s action step %d: has with but no uses" % (p, i + 1))
                    bad += 1
    if unreadable:
        return 3
    if bad:
        print("\n%d malformed step(s) across %d file(s). A step is exactly one of uses or run, and with only with uses."
              % (bad, len(set(paths))))
        return 1
    print("every step in %d file(s) is exactly one of uses or run, with only appears with uses, and no key is written twice" % len(paths))
    return 0


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--self-test":
        sys.exit(self_test())
    sys.exit(main(args))
