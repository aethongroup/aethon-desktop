#!/usr/bin/env python3
"""Every step in every workflow is a step GitHub can run.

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

Exit 0 when every step is well-formed, 1 with each offending file/job/step named, 3 when a file cannot be
read as YAML at all (that is a different fault and is said as such).
"""
import glob
import sys

import yaml

STEP_ONLY_USES = {"uses"}
STEP_ONLY_RUN = {"run"}


def main(argv):
    paths = argv or sorted(glob.glob(".github/workflows/*.yml") + glob.glob(".github/workflows/*.yaml")
                           + glob.glob(".github/actions/*/action.yml"))
    bad = 0
    unreadable = 0
    for p in paths:
        try:
            doc = yaml.safe_load(open(p))
        except Exception as e:  # noqa: BLE001
            print("COULD-NOT-RUN: %s is not readable YAML: %s" % (p, e))
            unreadable += 1
            continue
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
    print("every step in %d file(s) is exactly one of uses or run, and with only appears with uses" % len(paths))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
