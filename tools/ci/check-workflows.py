#!/usr/bin/env python3
"""Refuse a workflow file GitHub will refuse.

Twice tonight a workflow was pushed with invalid YAML and GitHub answered with a run that has no job at all -
which reads exactly like a run still sitting in the queue. One was an indented comment inside a `run: |`
block; the other class this catches is a duplicate key, which PyYAML accepts silently and GitHub rejects.

  check-workflows.py [file ...]      no arguments: every .github/workflows/*.yml in this repository
Exit 0 every file parses, 1 a file GitHub would refuse, 3 nothing to check or nothing that could carry the
refusal to the run's annotation.

Every refusal opens with `FAIL [<rule>] <file>: `, and the rule slug is stable. That slug is the whole
point: a planted case that only asks "did it refuse" is satisfied by any rule that happens to fire first,
so on 2026-12-21 the fixture proving the secret-guard rule was being refused by the checkout rule and the
step could not have caught a guard regression at all. tools/ci/expect-refusal.sh takes a slug and fails
the step unless that rule is the one that refused.

It also refuses a job-level `if:` that reads `matrix`. That file parses as YAML and GitHub still refuses it:
the matrix context is not offered to jobs.<job_id>.if, so on 2026-12-21 a sweep carrying
`if: ${{ inputs.only == '' || inputs.only == matrix.label }}` went red on every push as
"<path> / No jobs were run", 0.0s, five times, and this check passed each time because the file was
valid YAML. A parse check cannot see an expression GitHub will not evaluate; this one rule can.

It also refuses a job that runs a repo script without ever checking the repository out: the script is not in
the workspace, and the runner's exit 127 reads like a missing file rather than a missing checkout.

It also refuses a secret-guard assertion whose `if:` is broader than the guarded read it asserts on: on a
proving run the read is skipped, so the assertion has nothing to assert and no checkout to run from, and the
run goes red at exit 127 for a step that was never needed. Measured on 2026-12-21 in cortex-desk-584.yml.

It also refuses a job whose `needs:` names a job that is not in the file, or a cycle of them. Both are valid
YAML and both make GitHub refuse the file: the run appears named after its path with no job in it, and a dispatch
answers 422. Measured on 2026-12-25, i18n-fleet-sweep.yml kept `needs: mint` after its mint job was deleted.

It also refuses a step that empties the working tree unless it is the last step of its job. On 2026-12-19 the
CORTEX 5.87.7 Windows job ran its evidence-branch step (`git checkout --orphan`, `git rm -rf .`) and then the
secret-guard assertion after it, which found no tools/ci/require-secret.sh to run and died at exit 127 - on a
finished installer whose every product check had passed. Reordering fixes that run and nothing else: the trap is
that a step which can delete the tree is one line from whatever anyone appends. So the rule is structural, the
evidence branch belongs in its own job, and this refuses the shape instead of relying on a comment saying so.
"""
import glob
import os
import re
import sys

try:
    import yaml
except ImportError:
    print("CANNOT MEASURE: PyYAML is not installed, so no workflow was checked")
    sys.exit(3)


class Strict(yaml.SafeLoader):
    """A loader that refuses a duplicate key instead of keeping the last one."""


def _no_duplicates(loader, node, deep=False):
    seen = set()
    for key_node, _ in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in seen:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping", node.start_mark,
                "found a duplicate key %r - GitHub refuses the workflow, and a parser that keeps the last one "
                "would say it is fine" % (key,), key_node.start_mark)
        seen.add(key)
    return yaml.SafeLoader.construct_mapping(loader, node, deep)


Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _no_duplicates)

# THE RETIRED CLASS. A dispatch-only one-off that a parameterised workflow replaced is not a live release lane,
# and reporting it as one turns a real finding into 115 lines of noise that hide the next real one. Measured
# 2026-12-25: 115 files carry a publish job that runs a repo script with no checkout, every one of them is
# dispatch-only, and the newest ran on 2026-12-08 - none of them is an outage waiting to happen.
#
# The list is generated (tools/ci/retire-workflows.py) and it is not a place findings go to die: an entry whose
# file changed by one byte, or that gained a trigger other than workflow_dispatch, is no longer retired and is
# judged exactly as before. A list entry with no file behind it is refused too, so the list cannot outlive the
# tree it describes.
import hashlib
import json

RETIRED_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'retired-workflows.json')
RETIRED = {}
try:
    with open(RETIRED_PATH, encoding='utf-8') as _fh:
        RETIRED = {e['path']: e for e in json.load(_fh).get('entries', [])}
except FileNotFoundError:
    RETIRED = {}
except Exception as _e:
    print('CANNOT MEASURE: %s could not be read (%s), so the retired list was not applied' % (RETIRED_PATH, _e))
    sys.exit(3)


def live_triggers(doc):
    """The `on:` keys that make a workflow start by itself."""
    on = doc.get('on') if isinstance(doc, dict) else None
    if on is None and isinstance(doc, dict):
        on = doc.get(True)
    if isinstance(on, str):
        return [] if on in ('workflow_dispatch', 'workflow_call') else [on]
    if isinstance(on, list):
        return [str(k) for k in on if str(k) not in ('workflow_dispatch', 'workflow_call')]
    if isinstance(on, dict):
        return [str(k) for k in on.keys() if str(k) not in ('workflow_dispatch', 'workflow_call')]
    return []


def retired_state(path, doc, rel):
    """None when this file is not retired any more, otherwise the entry."""
    entry = RETIRED.get(rel)
    if not entry:
        return None
    try:
        now = hashlib.sha256(open(path, 'rb').read()).hexdigest()
    except OSError:
        return None
    if now != entry.get('sha256'):
        return None                        # the file changed: judge it normally
    if live_triggers(doc):
        return None                        # it can start by itself again: judge it normally
    return entry


# What empties a working tree. `git rm -rf .` and `git checkout --orphan` are the pair that produced the 127;
# `git clean -fd` and a bare `rm -rf .` are the same act written three other ways, so all of them count.
TREE_WIPE = re.compile(r"git\s+rm\s+-rf\s+[.\"']|git\s+checkout\s+--orphan|git\s+clean\s+-[a-z]*f|rm\s+-rf?\s+[.\"'](\s|$)")



# A JOB THAT NEEDS A JOB WHICH DOES NOT EXIST IS A FILE GITHUB WILL NOT LOAD. It is valid YAML, it is a
# perfectly good string to PyYAML, and every other rule here reads it without complaint - but GitHub
# refuses the whole file, so the run appears named after its path with no job in it and a dispatch
# answers 422. Measured 2026-12-25 on i18n-fleet-sweep.yml: the mint job was removed and `needs: mint`
# stayed, which cost the sweep its ability to start at all. The same rule refuses a cycle, because two
# jobs that need each other are a graph GitHub cannot order and refuses the same way.
def job_graph(doc):
    """[(job, 'unknown'|'cycle', detail)] for every needs: that names no job, and every cycle."""
    jobs = doc.get("jobs") or {}
    if not isinstance(jobs, dict):
        return []
    found = []
    for job_name, job in jobs.items():
        needs = (job or {}).get("needs") if isinstance(job, dict) else None
        if needs is None:
            continue
        if isinstance(needs, str):
            needs = [needs]
        if not isinstance(needs, list):
            found.append((job_name, "unknown", "needs: is neither a job name nor a list of them"))
            continue
        for n in needs:
            if str(n) not in jobs:
                found.append((job_name, "unknown", str(n)))
    # cycles: depth-first over the graph the needs: lines describe
    state = {}

    def visit(n, trail):
        if state.get(n) == "done":
            return
        if state.get(n) == "open":
            cycle = trail[trail.index(n):] + [n] if n in trail else trail + [n]
            found.append((n, "cycle", " -> ".join(cycle)))
            return
        state[n] = "open"
        job = jobs.get(n)
        needs = (job or {}).get("needs") if isinstance(job, dict) else None
        if isinstance(needs, str):
            needs = [needs]
        for m in needs or []:
            if str(m) in jobs:
                visit(str(m), trail + [n])
        state[n] = "done"

    for n in jobs:
        visit(str(n), [])
    seen, uniq = set(), []
    for item in found:
        if item not in seen:
            seen.add(item)
            uniq.append(item)
    return uniq


def wipe_after_wipe(doc):
    """[(job, wiping step, the steps that follow it)] for every step list where a wipe is not last."""
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        steps = (job or {}).get("steps") or []
        if not isinstance(steps, list):
            continue
        last = -1
        for i, step in enumerate(steps):
            if isinstance(step, dict) and TREE_WIPE.search(str(step.get("run", ""))):
                last = i
        if last >= 0 and last != len(steps) - 1:
            following = [str((s or {}).get("name") or (s or {}).get("uses") or "unnamed step")
                         for s in steps[last + 1:]]
            found.append((job_name, str(steps[last].get("name") or "unnamed step"), following))
    return found


# What GitHub does not offer to jobs.<job_id>.if. The matrix case reached production on 2026-12-21 and cost
# five zero-job runs on every push; the others are the same fault waiting: a file that is valid YAML and that
# GitHub refuses when it compiles the expression, which then produces a run named after the path with no job
# in it. Each names what to use instead, because "this is wrong" is only half an answer at 3am.
#   matrix  - filter the matrix itself (a plan job that emits it, then fromJson), or move the test to a step
#   secrets - put the value in env: on the job or the step and test env there, or gate inside the step
#   env     - env is not available at job level; move the test onto the step, where env is available
#   steps   - a job's if runs before any step exists; use needs.<job>.outputs for a previous job's answer
#   job     - a job's if runs before the job's own name/status exist; use github or inputs
#   runner  - the runner is not chosen yet when the job's if is evaluated; use a step-level if
JOB_IF_FORBIDDEN = {
    "matrix": "filter the matrix itself (a plan job that emits it, then fromJson), or move the test onto the step",
    "secrets": "put the value in env: on the job and test env inside the step, or use inputs",
    "env": "env is not available at job level; move the test onto the step, where env is available",
    "steps": "a job's if runs before any step exists; use needs.<job>.outputs for an earlier job's answer",
    "job": "a job's if runs before its own status exists; use github or inputs",
    "runner": "the runner is not chosen yet when the job's if is evaluated; use a step-level if",
}
CONTEXT_IN_EXPR = re.compile(r"\b(matrix|secrets|env|steps|job|runner)\s*[.\[]")


def context_outside_its_place(doc):
    """[(job, context, the if expression)] for every job-level if that reads a context GitHub refuses there."""
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        expr = job.get("if")
        if not isinstance(expr, str):
            continue
        for m in CONTEXT_IN_EXPR.finditer(expr):
            found.append((job_name, m.group(1), expr.strip()))
    return found



# An assertion that runs when nothing was read reports a failure that is not one. On 2026-12-21 the CORTEX
# 5.87.10 publish job asserted RELEASE_TOKEN had been read through the guard with `if: always()`, while both
# the guarded read and the checkout the script lives in are gated on inputs.publish. A publish=false run -
# the one a proving build uses - therefore ran `bash tools/ci/require-secret.sh` against a file that was not
# on disk and died at exit 127, turning a run whose build had passed every check red for a step that had
# nothing to assert. The build job in the same file already carried the right condition.
GUARDED_READ = re.compile(r"require-secret\.sh\s+([A-Z][A-Z0-9_]{2,})\b")
ALWAYS = ("", "always()")


def _cond(step):
    c = step.get("if")
    return "" if c is None else str(c).strip()


def guard_assert_mismatch(doc):
    """[(job, assert step, its condition, the read's condition)] where the assertion is broader than the read."""
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        reads = {}
        for step in (job.get("steps") or []):
            if not isinstance(step, dict):
                continue
            run = str(step.get("run") or "")
            if "--assert-guarded" in run:
                continue
            m = GUARDED_READ.search(run)
            if m and "--why" in run:
                reads.setdefault(m.group(1), _cond(step))
        for step in (job.get("steps") or []):
            if not isinstance(step, dict):
                continue
            run = str(step.get("run") or "")
            if "--assert-guarded" not in run:
                continue
            cond = _cond(step)
            if cond not in ALWAYS:
                continue
            narrower = {k: v for k, v in reads.items() if v not in ALWAYS}
            if narrower:
                found.append((job_name, str(step.get("name") or "unnamed step"), cond,
                              ", ".join("%s on `%s`" % (k, v) for k, v in narrower.items())))
    return found



# A job with no checkout that calls a repo script fails at 127 with a message that reads like a missing file
# rather than a missing workspace. On 2026-12-21 the FORGE publish job refused at tools/release/publish-platforms.sh
# and left forge-desktop-v1.0.50 a draft, and ten prism publish jobs carried the same shape. The fix is the rule
# already written in tools/release/gate-lessons.md: in a job that stages artifacts the checkout goes first and the
# downloads go after it, because actions/checkout cleans the workspace by default.
REPO_SCRIPT_CALL = re.compile(r"^\s*(?:bash|sh|\./)\s+tools/[A-Za-z0-9_./-]+\.(?:sh|py|mjs)\b", re.M)


def script_without_checkout(doc):
    """[(job, first script it calls)] for every job that runs a repo script and never checks the repo out."""
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        steps = job.get("steps") or []
        if any(isinstance(s, dict) and str(s.get("uses", "")).startswith("actions/checkout") for s in steps):
            continue
        for step in steps:
            if not isinstance(step, dict):
                continue
            m = REPO_SCRIPT_CALL.search(str(step.get("run") or ""))
            if m:
                found.append((job_name, m.group(0).strip()))
                break
    return found


PLACEHOLDER_PATTERNS = [
    # A TOOL'S OWN PLACEHOLDER IS NOT A LINE OF A WORKFLOW. Measured 2026-12-23: eon-android-build.yml carried
    # "  [main frame content truncated to preserve nested frames. Use find or scroll for more.]" inside the shell
    # block of a step. GitHub refused the file, the run lasted 0.0 seconds with no job in it, and the only record
    # was "No jobs were run" - a shape that reads like a run still queued. actionlint caught that one only because
    # the placeholder happened to break YAML; a placeholder that parses would have shipped and done something
    # stranger, so this refuses the text itself rather than relying on a parser noticing.
    (re.compile(r"\[[^\]\n]*(?:content truncated|truncated to preserve|scroll for more|output truncated)[^\]\n]*\]", re.I),
     "a tool's truncation placeholder"),
    (re.compile(r"^\s*(?:\.\.\.|…)\s*$"), "a bare ellipsis where a line of the script should be"),
    # Only a COMMENT counts. A script may legitimately print or quote the word - a product's own text can carry
    # "TODO" - and a rule that refused that would be a rule people work around instead of reading.
    (re.compile(r"^\s*#\s*(?:TODO|FIXME|XXX)\b", re.I), "a TODO/FIXME marker left in a script a runner executes"),
]


def with_mapping(doc):
    """[(job, step, key)] for a value under a step's `with:` that is a mapping or a list.

    THIS IS THE RULE THAT WOULD HAVE CAUGHT 2027-01-02. Two workflows were pushed that morning with the one value their
    gate needed passed as `env: {APK: ...}` inside the composite action's `with:`. That is valid YAML, it is not a
    string, and GitHub refuses the entire workflow file for it. The symptom is a run named after the file's path, no job
    in it, 0s, on every push - which reads exactly like a queue, and nothing is failing, so nothing is even asking to be
    read. It went unnoticed behind a second, real defect: the frames step was 21,845 characters against the 21,000 cap,
    and removing the cap changed nothing because this refusal sat behind it.

    `with:` carries a map of input name to STRING. A nested map is not an input, it is a shape GitHub will not compile,
    and it is exactly what a person writes when they want to hand a step one value.
    """
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        for step in job.get("steps") or []:
            if not isinstance(step, dict):
                continue
            with_ = step.get("with")
            if not isinstance(with_, dict):
                continue
            for key, value in with_.items():
                if isinstance(value, (dict, list)):
                    found.append((job_name, str(step.get("name") or step.get("uses") or "(unnamed step)"), str(key)))
    return found


def placeholder_text(doc):
    """[(job, step, line number, line, what it is)] for editor and tool placeholders left in a step's script."""
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        for step in job.get("steps") or []:
            if not isinstance(step, dict):
                continue
            label = str(step.get("name") or "(unnamed step)")
            for i, line in enumerate(str(step.get("run") or "").split("\n"), 1):
                for rex, what in PLACEHOLDER_PATTERNS:
                    if rex.search(line):
                        found.append((job_name, label, i, line.strip()[:140], what))
                        break
    return found


files = sys.argv[1:] or sorted(glob.glob(".github/workflows/*.yml") + glob.glob(".github/workflows/*.yaml"))
if not files:
    print("NOT RUN: no workflow files to check")
    sys.exit(3)

refused_lines = []


def fail(line):
    """Print a refusal and remember it, so the run's annotation can carry the same sentence.

    Every refusal in this file goes through here. A print that skipped it would be a refusal visible only in
    the log, which is the shape this function exists to end.
    """
    print(line)
    refused_lines.append(line)


# THE ANNOTATION IS THE ONLY PART OF A REFUSAL THAT REACHES A PHONE, so the writer that makes it is imported
# before the first file is judged. If it cannot be imported, this checker exits 3 with a named reason and prints
# no verdict at all: a refusal that lands in a log and shows up on the run as "Process completed with exit code 1"
# is the defect tools/ci/annotate.py exists to remove, and printing the verdict anyway would repeat it.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    from annotate import error as annotate_error
except Exception as _e:
    print("CANNOT MEASURE: tools/ci/annotate.py could not be imported (%s), so a refusal here could not reach "
          "the run's annotation. No verdict is reported." % _e)
    sys.exit(3)

bad = 0
for f in files:
    # A PATH THAT IS NOT IN THE TREE IS ITS OWN FINDING, NOT A CRASH. A caller can hand this checker a list
    # (a diff, a manifest, a lane's own file) and a list goes stale: on 2026-12-25 a push that deleted a
    # workflow on purpose was passed the deleted path, and this loop died inside open() with exit 123 and a
    # message about a missing file - which reads as a broken workflow rather than a stale list. It says what
    # it is now, and it says it once per path.
    if not os.path.exists(f):
        bad += 1
        fail("FAIL [absent] %s: listed but absent from the tree, so this checker was handed a path that is not a file" % f)
        continue
    try:
        doc = yaml.load(open(f, encoding="utf-8"), Loader=Strict)
    except Exception as e:
        bad += 1
        msg = str(e).replace("\n", " ")
        fail("FAIL [parse] %s: %s" % (f, msg[:400]))
        continue
    # A workflow with no jobs is refused by GitHub too, and it is the shape that produced the silent run.
    if not isinstance(doc, dict) or not doc.get("jobs"):
        bad += 1
        fail("FAIL [no-jobs] %s: no jobs block, so GitHub would accept the file and never run a job" % f)
        continue
    nested = with_mapping(doc)
    if nested:
        bad += 1
        for job_name, step_name, key in nested:
            fail("FAIL [with-mapping] %s: job %s step \"%s\" passes `%s:` under `with:` as a mapping or a list. "
                  "`with:` carries input name to string, and GitHub refuses the WHOLE workflow file for a nested value: "
                  "every push produces a run named after the path with no job in it, at 0s, which reads like a queue "
                  "and fails nothing, so nothing asks to be read. Measured 2027-01-02 on majlis-android.yml and "
                  "alhayat-room-android-published-frames.yml. Pass the value as a string - an argument to the script, "
                  "or an input the action declares - and keep the mapping out of `with:`."
                  % (f, job_name, step_name, key))
        continue
    placeholders = placeholder_text(doc)
    if placeholders:
        bad += 1
        for job_name, step_name, lineno, line, what in placeholders:
            fail("FAIL [placeholder] %s: job %s step \"%s\" line %d of its script is %s: %s"
                  % (f, job_name, step_name, lineno, what, line))
        continue
    misused = context_outside_its_place(doc)
    if misused:
        bad += 1
        for job_name, ctx, expr in misused:
            fail("FAIL [job-if-context] %s: job %s has a job-level if that reads the %s context (%s). GitHub does not offer %s to "
                  "jobs.<job_id>.if, so the file is refused when GitHub compiles it and every push produces a run "
                  "named after the path with no job in it - the 2026-12-21 sweep did exactly that five times. %s."
                  % (f, job_name, ctx, expr[:120], ctx, JOB_IF_FORBIDDEN.get(ctx, "move the test onto the step")))
        continue
    mismatched = guard_assert_mismatch(doc)
    if mismatched:
        bad += 1
        for job_name, step_name, cond, read_cond in mismatched:
            fail("FAIL [secret-guard-broader-than-read] %s: job %s asserts a secret was read through the guard (\"%s\") with `if: %s`, while "
                  "the read it asserts on runs %s. A run where that read is skipped - the proving run every "
                  "workflow is expected to offer - then executes the assertion with nothing to assert and no "
                  "checkout to run the script from, which is exit 127 on a build that passed everything. "
                  "Gate the assertion exactly like the read it asserts on: `if: always() && <the read's "
                  "condition>`." % (f, job_name, step_name, cond or "nothing", read_cond))
        continue
    scriptless = script_without_checkout(doc)
    if scriptless:
        entry = retired_state(f, doc, f if f.startswith('.github/') else '.github/workflows/' + os.path.basename(f))
        if entry is not None:
            # NOT A FAILURE, AND NOT SILENT EITHER. The numbers travel with the sentence so the class can be
            # decided by a person in one reading: what replaced it, when it last ran, and that nothing here
            # starts on its own.
            print("RETIRED [%s] %s: %d job(s) run a repo script with no checkout, and that is not fixed "
                  "because this file is retired - superseded by %s, last run %s (%s), triggers %s. "
                  "Nothing starts it by itself. Not counted as a failure; it stops being retired the moment "
                  "its bytes change or it gains a trigger."
                  % (entry.get('family', 'retired'), f, len(scriptless), entry.get('superseded_by', 'nothing named'),
                     entry.get('last_run') or 'never', entry.get('conclusion') or '-',
                     ', '.join(entry.get('triggers') or []) or 'none'))
            continue
        bad += 1
        for job_name, call in scriptless:
            fail("FAIL [repo-script-without-checkout] %s: job %s runs `%s` but never checks the repository out, so the script is not in the "
                  "workspace and the step dies at exit 127 with a message that reads like a missing file. "
                  "The FORGE publish job did exactly that on 2026-12-21 and left forge-desktop-v1.0.50 a draft. "
                  "Add actions/checkout@v4 as the FIRST step - before any artifact download, because the "
                  "checkout cleans the workspace and would delete what was downloaded." % (f, job_name, call))
        continue
    graph = job_graph(doc)
    if graph:
        bad += 1
        for job_name, kind, detail in graph:
            if kind == "unknown":
                fail("FAIL [needs-names-no-job] %s: job %s needs `%s`, and no job of that name exists in this file. "
                      "GitHub refuses the whole file rather than the job, so every run appears named after its path "
                      "with no job in it and a dispatch answers 422 - the shape that made i18n-fleet-sweep.yml "
                      "unloadable on 2026-12-25 after its mint job was removed and `needs: mint` stayed. Remove the "
                      "needs:, or restore the job it names." % (f, job_name, detail))
            else:
                fail("FAIL [needs-cycle] %s: jobs need each other in a cycle (%s). GitHub cannot order that graph and "
                      "refuses the file, so no job in it ever runs. Break the cycle - a job that needs its own "
                      "descendant has to be split or merged." % (f, detail))
        continue
    wipes = wipe_after_wipe(doc)
    if wipes:
        bad += 1
        for job_name, step_name, following in wipes:
            fail("FAIL [steps-after-tree-wipe] %s: job %s runs \"%s\", which empties the working tree, and %d step(s) follow it (%s). "
                  "Anything after that step runs in a tree that is not there any more - the CORTEX 5.87.7 "
                  "Windows job died at exit 127 that way with a finished installer. Move the wiping step to "
                  "the end of its job, or give it its own job."
                  % (f, job_name, step_name, len(following), ", ".join(following)))
        continue
    print("ok   %s" % f)

# A LIST ENTRY WITH NO FILE IS A LIST THAT OUTLIVED THE TREE IT DESCRIBES, and it would sit there quietly
# excusing a name that no longer exists while a new file of the same name is judged normally - the two facts
# never meeting. Refused, so the list is regenerated instead of trusted.
REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for rel in sorted(RETIRED):
    # MEASURED FROM THE REPOSITORY, NOT FROM WHEREVER THE CALLER STANDS. Measured 2026-12-30: run from a scratch
    # directory with an absolute path, this loop named all 61 retired workflows as "not in the tree" and refused a
    # correct tree - a gate red on a correct commit, which is a defect in the gate.
    if not os.path.exists(os.path.join(REPO_ROOT, rel)):
        bad += 1
        fail("FAIL [retired-list-stale] %s: on the retired list and not in the tree, so the list is older than "
              "the files it describes. Run tools/ci/retire-workflows.py and commit what it writes." % rel)

# THE ANNOTATION CARRIES THE SENTENCE. Measured 2026-12-30 on the keystore-check job: the run's only annotation
# was "Process completed with exit code 123" - xargs maps any failure to 123 - so the one line that named the
# refused file and the rule sat 623 lines into a log nobody opens to find it. GitHub renders a line beginning
# with ::error:: as an annotation on the run, so the refusal is printed twice on purpose: once as the log line
# the fixtures grep by slug, and once as the annotation a person sees without opening anything.
for line in refused_lines:
    # `FAIL [<rule>] <file>: <sentence>` - the rule becomes the annotation's title so a phone shows which gate
    # spoke, and the file plus sentence become its message, which is the part that used to stay in the log.
    rule, _, rest = line.partition("] ")
    rule = rule.replace("FAIL [", "").strip() or "workflow-refused"
    annotate_error(rule, rest or line)
# The count line stays the log's LAST line: an annotation printed after it would become the tail a reader's eye
# lands on, and the count is the one line that says how much of the tree was judged.
print("%d file(s) checked, %d refused" % (len(files), bad))
sys.exit(1 if bad else 0)
