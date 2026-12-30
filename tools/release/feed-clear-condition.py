#!/usr/bin/env python3
"""Does the mark-clearing job run, for each shape a run can have?

Why this file exists. The clear job in downloads-page.yml is gated by one `if:` expression, and that
expression has now been wrong twice in the same direction - both times a clause that could not be true in
the run that mattered:

  1. `needs.mark.result == 'success'` was required, and in a WRITER run the mark job is skipped by design, so
     the job that clears was skipped by the very run that answers the most marks. Measured 2026-12-30: 21
     marks standing, 14 older than 24 hours, the oldest 46 hours.
  2. The same clause also meant a mark written by a dispatch that FAILED could never be cleared by anything:
     its writer's mark job never succeeded, so nothing satisfied the condition on that mark's behalf.

An expression is not something a run proves once and then stops needing proof for. This reads the line out
of the workflow and evaluates it over the shapes that exist, so a clause that cannot be true is a failing
case rather than a queue that grows quietly.

A row whose `wanted` is None is UNMEASURED, and it is printed as such rather than counted as a pass. It is a
shape this table cannot answer from here - whether the run can exist at all is a fact about the mark job, not
about this expression - and a table with a named hole is honest where a table with an assumed cell is what
keeps biting us. Filling one means asking the lane that owns the mark job, then giving the row a wanted.

    python3 tools/release/feed-clear-condition.py
    python3 tools/release/feed-clear-condition.py --self-test

Exit 0 every shape behaves, 1 one does not (named), 3 the expression could not be read.
"""
import re
import sys
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "downloads-page.yml"

# The shapes a run can take. `uploaded` is the deploy job's output; `mark` and `decide` are job results as
# GitHub reports them, including the `skipped` a writer's mark job carries by design.
SHAPES = [
    # name, uploaded, mark, decide, wanted, why
    ("writer that uploaded, its own mark job skipped by design", "yes", "skipped", "success", True,
     "the run that answers the most marks is a writer, and its mark job is skipped by design"),
    ("arrival that generated and uploaded", "yes", "success", "success", True,
     "it read the marks and generated, so it clears up to the newest it saw"),
    ("arrival that generated and uploaded, over a mark whose WRITER failed", "yes", "failure", "success", True,
     "the mark is a request: whoever answers it clears it, whatever the run that wrote it did with itself"),
    ("arrival that decided not to generate", "", "success", "skipped", True,
     "it answered nothing, so it takes back only its own claim, and the step bounds that with --only"),
    ("arrival that decided not to generate, over a mark whose writer failed", "", "failure", "skipped", True,
     "same as above: the skip path clears this run's own mark and nothing else"),
    ("run that neither uploaded nor skipped its decide", "", "success", "success", False,
     "it answered nothing and may not clear anything"),
    ("run whose mark job failed and which never uploaded", "", "failure", "success", False,
     "no generation, no claim of its own - nothing to clear, and nothing may be taken back"),
    # THE CELL THIS TABLE CANNOT FILL FROM HERE, NAMED RATHER THAN ASSUMED. If a run can take a mark and then
    # have `decide` SUCCEED while choosing not to generate - the feed is already up to date, which is an
    # ordinary arrival - then it took a mark, answered nothing, and is not the skip path, so its own mark is
    # never cleared. That is the accumulation shape this whole file exists for, one case narrower. Whether the
    # shape is reachable is a fact about the mark job, not about this expression: ask the lane that owns it,
    # and when the answer comes back give this row a `wanted` instead of a question.
    ("a run that took a mark and whose decide succeeded without generating", "", "success", "success", None,
     "UNMEASURED: reachability unknown from here. If it is reachable, this run took a mark, answered nothing, "
     "is not the skip path, and its own mark is never cleared - ask the mark job's lane whether decide can "
     "succeed with run=false while a mark stands, and which path releases it"),
]


def read_condition():
    text = WORKFLOW.read_text()
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("if:") and "needs.deploy.outputs.uploaded" in s:
            return s[len("if:"):].strip()
    return None


def evaluate(expr, uploaded, mark, decide):
    """Translate the GitHub expression into python, for exactly the contexts this job has."""
    py = expr
    # GitHub's operators are not python's, and a translator that forgets one fails with a SyntaxError that
    # looks like a broken expression rather than a broken translation.
    py = py.replace("&&", " and ").replace("||", " or ")
    py = py.replace("always()", "True")
    py = py.replace("needs.deploy.outputs.uploaded", f"{uploaded!r}")
    py = py.replace("needs.mark.result", f"{mark!r}")
    py = py.replace("needs.decide.result", f"{decide!r}")
    # A bare `needs.X.outputs.Y` with no comparison is truthiness in GitHub's language too.
    if "!" in py or "?" in py or "${{" in py:
        raise ValueError("the expression carries syntax this evaluator does not translate: " + expr)
    return bool(eval(py, {"__builtins__": {}}, {}))


def main():
    expr = read_condition()
    if not expr:
        print("COULD-NOT-RUN: no `if:` naming needs.deploy.outputs.uploaded was found in "
              f"{WORKFLOW}, so the clear condition was not measured")
        return 3
    print(f"condition: {expr}")
    bad = 0
    unmeasured = 0
    for name, uploaded, mark, decide, wanted, why in SHAPES:
        try:
            got = evaluate(expr, uploaded, mark, decide)
        except Exception as e:  # noqa: BLE001 - a translation failure is a could-not-run, not a verdict
            print(f"COULD-NOT-RUN: {name}: {e}")
            return 3
        if wanted is None:
            unmeasured += 1
            print(f"  UNMEASURED {name}: this expression runs={got}, and what it should do is not known here - {why}")
            continue
        ok = got == wanted
        print(f"  {'ok  ' if ok else 'FAIL'} {name}: runs={got}, wanted={wanted} - {why}")
        if not ok:
            bad += 1
    measured = len(SHAPES) - unmeasured
    line = f"{measured - bad} of {measured} shape(s) as intended"
    if unmeasured:
        line += f", {unmeasured} unmeasured and named above rather than counted"
    print(line)
    return 1 if bad else 0


def self_test():
    """The evaluator itself must be able to say no, or its passes mean nothing."""
    failures = []
    expr = read_condition()
    if not expr:
        print("self-test FAIL: the condition could not be read")
        return 1
    # 1. the live expression: a mark whose writer failed, answered by a run that uploaded
    if not evaluate(expr, "yes", "failure", "success"):
        failures.append("the live expression does not clear a mark whose writer failed")
    # 2. a planted expression with the old clause: the same shape must be refused
    planted = "always() && (needs.deploy.outputs.uploaded == 'yes' || needs.mark.result == 'success' || needs.decide.result == 'skipped')"
    if evaluate(planted, "", "failure", "success"):
        failures.append("a planted expression with the old clause still clears a failed writer's mark")
    # 3. and a shape that must be refused by the live expression
    if evaluate(expr, "", "success", "success"):
        failures.append("the live expression clears a run that neither uploaded nor skipped")
    for f in failures:
        print("self-test FAIL:", f)
    print("self-test: the evaluator says no to a clause that cannot be true" if not failures else "self-test: FAILED")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(self_test() if "--self-test" in sys.argv else main())
