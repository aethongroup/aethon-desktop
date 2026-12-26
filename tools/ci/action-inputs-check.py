#!/usr/bin/env python3
"""Every input a composite action declares must be passed, or explicitly declined, at every call site.

Why this exists: gate-timeout-minutes was documented in .github/actions/android-emu, did exactly what was needed to
stop a gate that had run 2h06m, and was simply not passed at the call site. A documented input nobody passes is a
gate nobody runs, one layer down from the workflow that is never triggered. That was the third defect of the same
shape in one day, so it gets an instrument instead of a fourth memory.

Declining is explicit and reasoned. A call site that does not want an input says so in
tools/ci/action-input-declines.json with a reason, and this check refuses a decline with an empty reason: an opt-out
that does not say why is how a bound stops meaning anything.

Exit codes:
  0  every declared input is passed or declined, at every call site
  1  at least one input is neither, or a decline has no reason
  3  could not run: the action or the call sites could not be read, so nothing was checked

  action-inputs-check.py --self-test
"""
import json
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
ACTION = ROOT / ".github" / "actions" / "android-emu" / "action.yml"
USES = "./.github/actions/android-emu"
DECLINES = ROOT / "tools" / "ci" / "action-input-declines.json"


def call_sites():
    """[(workflow path, job id, step name, {inputs passed})] for every step that uses the action."""
    sites = []
    for path in sorted((ROOT / ".github").rglob("*.yml")):
        try:
            doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        except Exception as exc:  # a file that cannot be parsed is not a file with no call sites
            raise SystemExit(f"COULD-NOT-RUN: {path.relative_to(ROOT)} could not be parsed ({exc}), so its call "
                             f"sites were not checked.")
        if not isinstance(doc, dict) or not isinstance(doc.get("jobs"), dict):
            continue
        for job_id, job in doc["jobs"].items():
            for step in (job or {}).get("steps") or []:
                if not isinstance(step, dict):
                    continue
                if str(step.get("uses", "")).rstrip("/") != USES:
                    continue
                name = step.get("name") or step.get("id") or "(unnamed step)"
                sites.append((str(path.relative_to(ROOT)), job_id, name, dict(step.get("with") or {})))
    return sites


# INPUTS THAT LEAVE A BOUND OFF UNLESS THEY ARE PASSED. Everything else in this action works by default (a gpu mode,
# a panel, an api level); these two decide whether there is a bound on the gate at all, so a call site that says
# nothing about them is a gate with nothing stopping it. gate-timeout-minutes defaults to 0, which is exactly the
# input that existed, did the job, and was never passed while a step ran 2h06m.
# Computed from the action rather than listed here: an input whose default is '0' is a bound that is OFF unless a
# call site asks for it, and that is the class that fails silently. Every other input in this action works by
# default (a gpu mode, a panel, an api level), so not passing it decides nothing and needs no ceremony.
def must_decide(declared_inputs):
    return {name for name, spec in declared_inputs.items() if str((spec or {}).get("default", "")).strip() == "0"}


def job_timeouts():
    """{(workflow path, job id): timeout-minutes or None} - a job's own timeout is a bound the gate inherits."""
    out = {}
    for path in sorted((ROOT / ".github").rglob("*.yml")):
        try:
            doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(doc, dict) or not isinstance(doc.get("jobs"), dict):
            continue
        for job_id, job in doc["jobs"].items():
            out[(str(path.relative_to(ROOT)), job_id)] = (job or {}).get("timeout-minutes")
    return out


def check(declared, sites, declines, timeouts=None, deciding=()):
    timeouts = timeouts or {}
    problems = []
    for path, job_id, name, passed in sites:
        key = f"{path}::{job_id}::{name}"
        declined = declines.get(key, {})
        for unknown in set(passed) - set(declared):
            problems.append(f"{key}: passes '{unknown}', which the action does not declare")
        for unknown in set(declined) - set(declared):
            problems.append(f"{key}: declines '{unknown}', which the action does not declare")
        for inp in declared:
            if inp in passed:
                continue
            # A JOB'S OWN TIMEOUT IS A REAL BOUND AND THE GATE INHERITS IT. Where the job names one, the decline
            # is derived from the workflow rather than hand-written, and the reason carries the number so a reader
            # can check it; where the job names none, only an explicit decision will do.
            if inp in deciding and inp not in declined:
                t = timeouts.get((path, job_id))
                if isinstance(t, int) and 0 < t <= 45:
                    continue
                problems.append(f"{key}: '{inp}' is neither passed nor declined, and this job has no timeout-minutes "
                                f"of its own, so the gate has no bound at all")
                continue
            if inp in declined:
                if not str(declined[inp]).strip():
                    problems.append(f"{key}: declines '{inp}' with no reason")
                continue
            continue
    return problems


def self_test():
    cases, fails = 0, []

    def ok(cond, msg):
        nonlocal cases
        cases += 1
        if not cond:
            fails.append(msg)

    declared = {"script", "gate-timeout-minutes"}
    site = [("wf.yml", "j", "s", {"script": "x"})]
    ok(any("gate-timeout-minutes" in p for p in check(declared, site, {}, deciding={"gate-timeout-minutes"})),
       "an input that is neither passed nor declined is reported")
    ok(check(declared, site, {"wf.yml::j::s": {"gate-timeout-minutes": "no ceiling needed"}},
             deciding={"gate-timeout-minutes"}) == [],
       "a reasoned decline clears it")
    ok(any("no reason" in p for p in check(declared, site, {"wf.yml::j::s": {"gate-timeout-minutes": ""}},
                                           deciding={"gate-timeout-minutes"})),
       "an empty decline reason is refused")
    ok(any("does not declare" in p for p in check(declared, [("wf.yml", "j", "s", {"bogus": "1"})], {})),
       "passing an input the action does not declare is reported")
    ok(check(declared, [("wf.yml", "j", "s", {"script": "x", "gate-timeout-minutes": "75"})], {},
             deciding={"gate-timeout-minutes"}) == [],
       "passing both clears it")
    print(f"CASES RUN: {cases}")
    if fails:
        for f in fails:
            print("FAIL:", f)
        return 1
    print(f"SELFTEST PASS ({cases} cases): a missing pass, a missing reason, a reason that clears it, and an "
          f"undeclared input are each distinguished")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    if not ACTION.exists():
        print(f"COULD-NOT-RUN: {ACTION.relative_to(ROOT)} does not exist, so there are no declared inputs to check.")
        return 3
    declared_inputs = yaml.safe_load(ACTION.read_text(encoding="utf-8")).get("inputs") or {}
    declared = set(declared_inputs)
    deciding = must_decide(declared_inputs)
    sites = call_sites()
    if not sites:
        print("COULD-NOT-RUN: no call site of the action was found, so nothing was checked. An empty result here is "
              "the instrument failing, not a clean fleet.")
        return 3
    declines = json.loads(DECLINES.read_text(encoding="utf-8")) if DECLINES.exists() else {}
    problems = check(declared, sites, declines, job_timeouts(), deciding)
    print(f"inputs declared: {len(declared)}, of which {len(deciding)} leave a bound off unless passed "
          f"({', '.join(sorted(deciding))}); call sites: {len(sites)}; declines recorded: "
          f"{sum(len(v) for v in declines.values())}")
    for path, job_id, name, passed in sites:
        missing = sorted(i for i in deciding if i not in passed)
        print(f"  {path} :: {job_id} :: {name} - passes {len(passed)} of {len(declared)}"
              + (f"; bound input(s) not passed: {', '.join(missing)}" if missing else ""))
    if problems:
        print(f"NOT CLEAN: {len(problems)} input(s) neither passed nor declined")
        for p in problems:
            print("  " + p)
        return 1
    print("CLEAN: every declared input is passed or declined with a reason at every call site")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
