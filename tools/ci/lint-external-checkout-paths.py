#!/usr/bin/env python3
"""A path a step reads inside an external checkout must exist in the repository that checkout is of.

Why this exists. redline-desktop-release.yml checks aethongroup/overdrive out with `path: redline` and then
reads `redline/package.json`. Read as a repository path that looks wrong - overdrive has no redline/
directory - and on 2027-01-01 that reading sent a lane to "fix" a workflow that was correct: `redline/` is
the LOCAL directory the checkout lands in, and `redline/package.json` is the checked-out tree's root. The
mistake was one level off, which is the same mistake as a file that is missing from a checkout being taken
for a file missing from main.

lint-referenced-paths-exist.py cannot see this class: the file it is asked about lives in another repository,
so the tree under test says nothing about it. This lint resolves the checkout first and then asks the
external repository - which is the only way to answer the question the step is really asking.

What it reads, and what it cannot:
  - every workflow under .github/workflows
  - every `uses: actions/checkout` step that names a `repository` other than this one and a `path`
  - then every path in that workflow's run blocks that starts with one of those local paths, resolved
    against that checkout's repository at its ref (the workflow's `ref:` input is not known statically, so
    the default branch is used and the answer says so)
A path that does not exist in the external repository is a FAIL naming the workflow, the step, the local
path, the repository and the missing path. A path that exists is printed as checked.

Usage:
  GITHUB_TOKEN=... python3 tools/ci/lint-external-checkout-paths.py
  GITHUB_TOKEN=... python3 tools/ci/lint-external-checkout-paths.py .github/workflows/redline-desktop-release.yml
  python3 tools/ci/lint-external-checkout-paths.py --selftest
Exit: 0 every resolved path exists, 1 one does not, 3 no token or nothing could be measured.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

try:
    import yaml
except ImportError:  # pragma: no cover
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow can be read")
    sys.exit(3)

API = "https://api.github.com"
TOKEN = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
SELF = os.environ.get("GITHUB_REPOSITORY", "aethongroup/aethon-desktop")
CACHE = {}


def api_exists(repo, path):
    """Whether `path` exists at the repository's default branch. Returns (True/False/None, note)."""
    key = (repo, path)
    if key in CACHE:
        return CACHE[key]
    url = API + "/repos/%s/contents/%s" % (repo, path)
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + TOKEN, "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = json.load(r)
        answer = (True, "exists")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            answer = (False, "404 in " + repo)
        else:
            answer = (None, "HTTP %d from %s" % (e.code, repo))
    except Exception as e:  # network, timeout
        answer = (None, "could not read %s: %s" % (repo, e))
    CACHE[key] = answer
    return answer


def resolve_input(value, workflow):
    """`${{ inputs.x }}` becomes the input's declared default, or "" when it has none.

    A repository named by an expression is not unknown to the workflow - it has a default, and the default is
    what a run that names nothing will check out. Without this, every path in the redline workflow resolved
    against the literal string "${{ inputs.repository }}" and the check could measure nothing at all.
    """
    m = re.fullmatch(r"\$\{\{\s*inputs\.([A-Za-z0-9_-]+)\s*\}\}", value.strip())
    if not m:
        return value
    # PyYAML reads the bare key `on` as the boolean True (YAML 1.1), so the trigger map is under True in a
    # parsed workflow. Both keys are asked rather than one, because a file that quotes "on" parses the other way.
    triggers = workflow.get("on") if isinstance(workflow.get("on"), dict) else (workflow.get(True) or {})
    inputs = ((triggers or {}).get("workflow_dispatch") or {}).get("inputs") or {}
    default = (inputs.get(m.group(1)) or {}).get("default")
    return str(default) if default else ""


def produced_paths(workflow, local_paths):
    """Paths the workflow itself writes inside the checkout, which are legitimately absent from the repository.

    A build output is not a missing file. This reads the write positions only - a redirect, mkdir -p, or the
    destination of cp/mv - because anything broader would start guessing, and a lint that guesses is a lint a
    lane turns off.
    """
    written = set()
    for _job, _no, _name, body in run_blocks(workflow):
        for local in local_paths:
            for m in re.finditer(r"(?:>|>>|mkdir -p|cp -a|cp -r|cp|mv)\s+(?:\.\./)?" + re.escape(local) + r"/([A-Za-z0-9_./-]+)", body):
                written.add(m.group(1).rstrip(".,;:)\"'"))
            # a directory written into: any path under it is produced
            for m in re.finditer(r"(?:>|>>|mkdir -p|cp|mv)\s+(?:\.\./)?" + re.escape(local) + r"/([A-Za-z0-9_.-]+)/", body):
                written.add(m.group(1))
    return written


def checkouts(workflow):
    """{local path: repository} for every checkout of another repository that names a path."""
    out = {}
    for job in (workflow.get("jobs") or {}).values():
        for step in (job.get("steps") or []):
            uses = str(step.get("uses") or "")
            if not uses.startswith("actions/checkout"):
                continue
            with_ = step.get("with") or {}
            repo = resolve_input(str(with_.get("repository") or ""), workflow)
            local = str(with_.get("path") or "")
            if repo and local and repo != SELF:
                out[local.strip("./")] = repo
    return out


def run_blocks(workflow):
    for name, job in (workflow.get("jobs") or {}).items():
        for i, step in enumerate(job.get("steps") or [], 1):
            body = step.get("run")
            if isinstance(body, str):
                yield name, i, str(step.get("name") or ""), body


READERS = ("open(", "cat ", "head ", "tail ", "test -f", "--table", "--file", "--report", "cp ", "source ", "bash ")


def references(body, local_paths):
    """Paths in a run block that begin with one of the checkout's local directories AND are being READ.

    The read test is the narrow part on purpose. A path this lint cannot tell the direction of is not this
    lint's question: a build writes redline/out and redline/dist into the checkout, and calling those missing
    files would be the false alarm that makes a lane turn the check off - the same failure the redline
    workflow itself was nearly "fixed" into.
    """
    found = set()
    for local in local_paths:
        pattern = re.compile(r"(?<![\w./-])(?:\.\./)?" + re.escape(local) + r"/([A-Za-z0-9_./-]+)")
        for m in pattern.finditer(body):
            rest = m.group(1).rstrip(".,;:)\"'")
            if not rest or rest.startswith("$") or "*" in rest or "$" in rest:
                continue
            before = body[max(0, m.start() - 60):m.start()]
            if any(r in before for r in READERS):
                found.add(rest)
    return found


def examine(path):
    """(problems, checked) for one workflow file."""
    with open(path, encoding="utf-8") as fh:
        workflow = yaml.safe_load(fh) or {}
    paths = checkouts(workflow)
    problems, checked, unread = [], [], []
    if not paths:
        return problems, checked, unread
    written = produced_paths(workflow, paths.keys())
    for job_name, step_no, step_name, body in run_blocks(workflow):
        for local, repo in paths.items():
            for rest in references(body, [local]):
                if rest.split("/")[0] in written:
                    continue
                exists, note = api_exists(repo, rest)
                where = "%s job %s step %d (%s): %s/%s -> %s" % (os.path.basename(path), job_name, step_no, step_name or "unnamed", local, rest, repo)
                if exists is True:
                    checked.append(where)
                elif exists is False:
                    problems.append(where + " - the file is not there, and the step reads it")
                else:
                    unread.append(where + " - " + note)
    return problems, checked, unread


def main(argv):
    if "--selftest" in argv:
        # The negative case, as a pure function: `path: redline` makes redline/ the checkout's root, so
        # redline/package.json is package.json in that repository and a check that cannot say so is a check
        # that would have made a lane break a correct workflow.
        workflow = {"jobs": {"build": {"steps": [
            {"uses": "actions/checkout@v4", "with": {"repository": "aethongroup/overdrive", "path": "redline"}},
            {"name": "read the version", "run": "V=$(python3 -c \"print(open('redline/package.json'))\")"},
        ]}}}
        paths = checkouts(workflow)
        ok_paths = paths == {"redline": "aethongroup/overdrive"}
        refs = sorted(references("open('redline/package.json') and ../redline/src/ui/i18n-data.js", ["redline"]))
        ok_refs = refs == ["package.json", "src/ui/i18n-data.js"]
        other = {"jobs": {"b": {"steps": [{"uses": "actions/checkout@v4", "with": {"repository": SELF, "path": "x"}}]}}}
        ok_self = checkouts(other) == {}
        failed = 0
        for name, ok in (("a checkout of another repository with a path is resolved to that repository", ok_paths),
                         ("and the paths a step reads inside it are relative to the checkout's root", ok_refs),
                         ("a checkout of this repository is not an external checkout", ok_self)):
            print(("PASS " if ok else "FAIL ") + name + ("" if ok else " -> " + json.dumps([paths, refs])))
            failed += 0 if ok else 1
        if failed:
            print("FAILED: %d case(s)" % failed)
            return 1
        print("SELFTEST: every planted case behaved")
        return 0

    files = [a for a in argv if a.endswith((".yml", ".yaml"))]
    if not files:
        files = sorted(os.path.join(".github", "workflows", f) for f in os.listdir(".github/workflows") if f.endswith((".yml", ".yaml")))
    if not TOKEN:
        print("COULD-NOT-RUN: no GITHUB_TOKEN, so no external repository can be read and nothing is claimed")
        return 3
    problems, checked, unread = [], [], []
    for f in files:
        p, c, u = examine(f)
        problems += p
        checked += c
        unread += u
    for line in checked:
        print("checked: " + line)
    for line in unread:
        print("could-not-measure: " + line)
    for line in problems:
        print("FAIL: " + line)
    print("\n%d path(s) checked against their own repository, %d could not be measured, %d missing" % (len(checked), len(unread), len(problems)))
    if problems:
        print("EXTERNAL-CHECKOUT-PATHS: FAIL - a step reads a file inside an external checkout and that file is not in that repository")
        return 1
    if not checked:
        print("EXTERNAL-CHECKOUT-PATHS: COULD-NOT-MEASURE - no path was resolved to an external repository, so nothing is claimed")
        return 3
    print("EXTERNAL-CHECKOUT-PATHS: PASS - every path a step reads inside an external checkout exists in that repository")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
