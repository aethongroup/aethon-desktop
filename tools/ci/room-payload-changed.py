#!/usr/bin/env python3
"""Does this push carry a change the room's deploy would publish?

WHY THIS EXISTS, AND WHY IT IS NOT A PATH LIST. The workflow used to answer this from the paths a push
touched, and the list it watched was `alhayat-room/app/` and `alhayat-room-android-src/`. The job it gates
runs `bash alhayat-room/build.sh` and then wrangler over `alhayat-room/deploy`, so a push that changed only
the build script or only the Worker deployed NOTHING and left the site on the old tree. Measured 2026-12-30
on real commits: aa89fb00c (build.sh's label width, which is inside the worker cache name) and 7e250d399
(`deploy/src/room.js`, the Durable Object) both answered payload=false, and 50 of the last 300 commits
touching those paths carried no app/ path at all.

So the page is decided by CONTENT, not by paths: the tree's own content id (tools/release/build-id.py over
alhayat-room/app, the same derivation build.sh stamps into the page and the worker cache name) against the
`build` field of the document the site actually serves. Same id = this tree is already published; different
id = it is not. That comparison cannot be fooled by a file the list forgot, because it does not read a list.

THE INPUT SET IS CLOSED AGAINST THE SERVED DOCUMENT'S OWN COMMIT, not against a list of paths. The id covers
`alhayat-room/app`; the served bytes also depend on `alhayat-room/build.sh` (it writes the page's meta, the
worker cache name - version + id + label width + a hash of the built files - and the composed version document)
and on `tools/release/content-id.json` (the label width). Measured 2026-12-30: aa89fb00c changed that width and
moved the served bytes without moving the id. So those two are compared against the commit the served document
names - `git diff <served commit>..<head> -- <those two files>`. A path list says what a push touched; this says
whether an input moved after the snapshot the site is serving, which is the question. Extending the ID's own
definition to cover them was the other option and was not taken: the id is what the site stamps and what every
served-versus-committed check compares, so changing its inputs changes an identity the fleet reads, which is a
bigger change than this gate and needs its own decision.

TWO QUESTIONS NOTHING BUT A PATH CAN ANSWER, each with its reason:
  * THE WORKER. `alhayat-room/deploy/` is the Worker and its config, deployed by this same job. What the
    live Worker serves can only be read from its own deployment record, which needs a credential this job
    does not have (main, 2026-12-30: no CF token in the gate). So a change there deploys, by path, and says
    so in its own sentence.
  * THE ANDROID SHELL. `alhayat-room-android-src/` is not served by this deploy at all, but the apk-cut job
    runs only behind it, so a shell change has to reach the deploy job or no package is ever cut.

EVERYTHING UNMEASURED ANSWERS true. A gate that cannot compare must deploy, because the cost of deploying a
tree that was already served is one build and one lineage check that says so, and the cost of skipping a tree
that was not is a site quietly serving yesterday's page.

Usage: room-payload-changed.py --before <sha> --head <sha> [--served-file PATH | --served-url URL]
Exit is always 0: a "no" is an answer, not a failure. The caller reads payload=true|false.
"""
import argparse
import json
import os
import subprocess
import sys
import urllib.request

SERVED_URL = "https://alhayat-room.aethongroup.workers.dev/version/web.json"
TREE = "alhayat-room/app"


def say(payload, reason):
    print("payload=%s" % ("true" if payload else "false"))
    print("room-payload-changed: %s" % reason)


def git_paths(before, head):
    p = subprocess.run(["git", "diff", "--name-only", before, head], capture_output=True, text=True)
    if p.returncode != 0:
        return None
    return [l for l in p.stdout.splitlines() if l.strip()]


def tree_id():
    p = subprocess.run([sys.executable, "tools/release/build-id.py", "alhayat-room", "--from-tree", TREE],
                       capture_output=True, text=True)
    if p.returncode != 0:
        return None, (p.stderr.strip() or p.stdout.strip() or "no output")
    return p.stdout.strip().splitlines()[-1].strip(), ""


def served_build(served_file, served_url):
    try:
        if served_file:
            raw = open(served_file, encoding="utf-8").read()
        else:
            req = urllib.request.Request(served_url, headers={"User-Agent": "room-payload-changed"})
            with urllib.request.urlopen(req, timeout=20) as r:
                raw = r.read().decode("utf-8", "replace")
        doc = json.loads(raw)
    except Exception as e:
        return None, "the served document could not be read (%s)" % e
    b = str(doc.get("build") or "").strip()
    if not b:
        return None, "the served document carries no build field, so there is nothing to compare this tree with"
    return b, ""


def _served_doc(served_file, served_url):
    try:
        if served_file:
            return json.loads(open(served_file, encoding="utf-8").read())
        req = urllib.request.Request(served_url, headers={"User-Agent": "room-payload-changed"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8", "replace"))
    except Exception:
        return None


def served_commit(served_file, served_url):
    doc = _served_doc(served_file, served_url) or {}
    return str(doc.get("commit") or "").strip()


# THE VERSION DOCUMENT IS AN INPUT THE ID CANNOT SEE, AND IT IS THE ONE THAT MADE THIS GATE LIE. Measured 2026-12-30:
# f11f42825 moved alhayat-room/app/version.json from 1.5.347 to 1.5.348 and touched nothing else. The content id is
# derived over alhayat-room/app but not over the number, so the tree answered "the site already serves this tree" and
# every deploy job skipped - a version bump that publishes nothing, while the served document keeps the old number and
# no APK cut is ever dispatched behind it. The number is what the page, the feed and the cut all read, so a move in it
# is a publishable change like build.sh and content-id.json are.
INPUTS_OUTSIDE_THE_TREE = ("alhayat-room/build.sh", "tools/release/content-id.json", "alhayat-room/app/version.json")


def have_commit(commit):
    return subprocess.run(["git", "cat-file", "-e", "%s^{commit}" % commit], capture_output=True).returncode == 0


def fetch_commit(commit):
    """Ask the remote for the one commit the served document names.

    WITHOUT THIS THE CLOSURE IS ALWAYS UNMEASURED, AND THE GATE ALWAYS DEPLOYS. The checkout is shallow, so a
    served commit older than the pushed tip is absent from the clone - which is the normal case, because the
    site only moves when a deploy runs. Measured on the first run of this gate (52682928886, 2026-12-30): it
    answered "the commit the site serves (8b4999d97) is not in this clone ... deploying", and every push to
    main would have taken the same branch, deployed, and made a throwaway account on the live Worker - the
    measured failure (250 runs in 14.6 hours) the path list was built to prevent. One targeted fetch is
    cheaper than a full-history clone and it is the only thing that lets the comparison happen at all.
    """
    p = subprocess.run(["git", "fetch", "-q", "--depth=1", "origin", commit], capture_output=True, text=True)
    return p.returncode == 0


def inputs_moved_since(commit, head):
    """(True, sentence) when an input the id cannot see moved after the commit the site names."""
    if not commit:
        return True, ("the served document names no commit, so whether build.sh and content-id.json moved since "
                      "it was published was not measured; deploying")
    if not have_commit(commit) and not (fetch_commit(commit) and have_commit(commit)):
        return True, ("the commit the site serves (%s) is not in this clone and could not be fetched, so whether "
                      "build.sh, content-id.json and version.json moved since it was published was not measured; deploying"
                      % commit[:9])
    p = subprocess.run(["git", "diff", "--name-only", commit, head, "--", *INPUTS_OUTSIDE_THE_TREE],
                       capture_output=True, text=True)
    if p.returncode != 0:
        return True, ("git could not diff the served commit %s against this tree, so whether build.sh, "
                      "content-id.json and version.json moved was not measured; deploying" % commit[:9])
    moved = [l for l in p.stdout.splitlines() if l.strip()]
    if moved:
        return True, ("%s changed after the commit the site serves (%s), and the served bytes depend on it - the "
                      "page stamp, the worker cache name and the composed version document all come from these - "
                      "so this deploy has something to publish" % (moved[0], commit[:9]))
    return False, ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", default="")
    ap.add_argument("--head", default="")
    ap.add_argument("--served-file", default="")
    ap.add_argument("--served-url", default=SERVED_URL)
    # TWO SEAMS FOR THE CASES, so each answer is produced by the condition it names instead of by whatever
    # this checkout happens to contain. Neither is used by the workflow.
    ap.add_argument("--paths-file", default="", help="read the changed paths from here instead of git")
    ap.add_argument("--tree-id", default="", help="use this content id instead of deriving it")
    ap.add_argument("--inputs-moved", default="", choices=["", "yes", "no"],
                    help="answer the served-commit closure without git, for the cases")
    a = ap.parse_args()

    # THE PATH SEAM REPLACES THE WHOLE GIT QUESTION, not only the diff: a case that supplies its own path list
    # has no before-commit to look up, and looking one up anyway made case 1 of the cases file answer "the
    # before-commit is not in this clone" instead of the question it was asking.
    if not a.paths_file and (not a.before or not a.head):
        return say(True, "no before-commit to compare (a dispatch, or a first push on a branch), so this "
                         "assumes the payload may have moved rather than assuming it did not")
    if not a.paths_file and subprocess.run(["git", "cat-file", "-e", "%s^{commit}" % a.before], capture_output=True).returncode != 0:
        return say(True, "the before-commit %s is not in this clone, so the diff cannot be computed; assuming "
                         "the payload moved" % a.before)
    if a.paths_file:
        try:
            paths = [l.strip() for l in open(a.paths_file, encoding="utf-8").read().splitlines() if l.strip()]
        except Exception as e:
            return say(True, "the changed-path list could not be read (%s); assuming the payload moved" % e)
    else:
        paths = git_paths(a.before, a.head)
    if paths is None:
        return say(True, "git could not diff %s..%s, so this assumes the payload moved" % (a.before, a.head))

    worker = [p for p in paths if p.startswith("alhayat-room/deploy/")]
    if worker:
        return say(True, "the Worker or its config changed (%s), and what the live Worker serves cannot be read "
                         "without a credential this gate does not hold, so a change there deploys" % worker[0])
    shell = [p for p in paths if p.startswith("alhayat-room-android-src/")]
    if shell:
        return say(True, "the Android shell changed (%s); this deploy does not serve it, but the apk-cut job runs "
                         "only behind this one, so it has to run" % shell[0])

    mine, err = (a.tree_id.strip(), "") if a.tree_id.strip() else tree_id()
    if mine is None:
        return say(True, "the tree's content id could not be derived (%s), so whether this tree is already "
                         "published was not measured; deploying" % err)
    theirs, err = served_build(a.served_file, a.served_url)
    if theirs is None:
        return say(True, "%s; deploying rather than skipping on an unmeasured comparison" % err)

    # THE TWO INPUTS THE ID CANNOT SEE, CLOSED AGAINST THE COMMIT THE SITE NAMES RATHER THAN AGAINST A PATH LIST.
    # build.sh writes the page's meta, the worker cache name (version + id + label width from
    # tools/release/content-id.json + a hash of the built files) and the composed version document; none of those
    # inputs live under alhayat-room/app, so aa89fb00c - a label width inside the cache name - moved the served
    # bytes without moving the id. Extending the id's own definition to cover them would change what the site
    # stamps and what every served-versus-committed check compares, which is a bigger change than this gate; the
    # closure is instead asked of the served document's own `commit`, which names the last commit that touched
    # the room's tree. If either input moved after that commit, the deploy has something to publish.
    if a.inputs_moved == "yes":
        moved, why = True, "build.sh or content-id.json moved after the commit the site serves, so this deploy has something to publish (answer supplied by the caller)"
    elif a.inputs_moved == "no":
        moved, why = False, ""
    else:
        moved, why = inputs_moved_since(served_commit(a.served_file, a.served_url), a.head)
    if moved:
        return say(True, why)
    if mine != theirs:
        return say(True, "the site serves build %s and this tree is %s (%d path(s) changed, none of them the "
                         "Worker or the shell), so this deploy has something to publish" % (theirs, mine, len(paths)))
    return say(False, "the site already serves this tree (build %s, derived from %s); %d path(s) changed and none "
                      "of them moved the page, the Worker or the shell, so this run checks and publishes nothing"
               % (theirs, TREE, len(paths)))


if __name__ == "__main__":
    main()
