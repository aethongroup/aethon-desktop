#!/usr/bin/env python3
"""fixture-invokers.py - a fixture nobody runs is decoration, and this refuses it.

WHY. tools/release/tests/stamp-upstream-probe.sh was written on 2026-12-15 to prove the git facts the stamper's
"does the remote hold this commit" guard rests on. Nothing invoked it. On 2026-12-24 the guard grew a second way
to be defeated, prism-label-from-feed reddened on every unpushed tree, and the proof that would have shown the
shape of it sat unread for nine days. tools/ci/README.md already says a script with no invoker belongs in its
run-by-hand list - but nothing checked, so the sentence was a wish.

WHAT THIS CHECKS. Every tracked file matching *.test.sh or *-probe.sh is either
  - collected by a declared glob (run-rule-fixtures.sh runs tools/ci/*.test.sh and the product gate dirs), or
  - named somewhere else in the tree (a workflow, a rule in pre-push-consistency.sh, another script), or
  - declared run-by-hand in tools/ci/fixture-invokers.json with a reason.
Anything else is refused, by name. So is a declaration that has gone stale (the file is gone) and a declaration
that has become false (the file is invoked after all) - a declaration nobody revisits is the same decoration one
step later.

IT DOES NOT DECIDE WHETHER THE FIXTURE IS ANY GOOD. That is rule-fixtures' job, and a fixture that runs and
proves nothing fails there. This asks only the question that went unanswered for nine days: is anything at all
going to run it.

WHERE IT RUNS. In CI on every push, not inside the pre-push gate. The gate has a wall - a lane's command limit
is 120 seconds and the rules already spend most of it - and a check that has to read a tree is the wrong shape for
that budget however fast it is made. It runs here as `python3 tools/ci/fixture-invokers.py --root .` and the
workflow that runs it fails the build rather than a lane.

Exit: 0 every fixture is accounted for, 1 at least one is not, 3 the tree could not be read.
"""
import fnmatch
import json
import re
import os
import subprocess
import sys

FIXTURE_SUFFIXES = (".test.sh", "-probe.sh")
DECLARATION = "tools/ci/fixture-invokers.json"
DEFAULT_COLLECTED_BY = ["tools/ci/*.test.sh", "cortex-android-src/gate/*.test.sh"]
SKIP_DIRS = {".git", "node_modules", "dist", "build", ".next", "__pycache__"}
# A fixture name cannot be invoked from inside a PNG. Skipping these by suffix is not a guess about content: it is
# the difference between reading a tree and reading its assets.
SOURCE_SUFFIXES = {".sh", ".bash", ".zsh", ".py", ".mjs", ".cjs", ".js", ".ts", ".json", ".yml", ".yaml",
                   ".toml", ".mk", ".rb", ".pl", ".txt", ".md"}
# A RECORD IS NOT A CALL, AND NEITHER IS A SENTENCE. fixture-coverage.json lists every fixture it has a record
# for, fixture-red-proof.json names the gate file each case belongs to, and PUBLISH-GATE.md explains itself in
# prose - all three name fixtures and none of them runs one. Counting them was the second half of the same
# defect as counting comments: six correct declarations reported as contradicted on the first real run. What is
# left is what can actually start a process: a shell, python, node or workflow file.
RECORDS = {".json", ".md", ".markdown", ".txt", ".csv", ".yml.orig"}
NOT_SOURCE = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".zip", ".gz", ".tgz", ".mp4", ".mp3",
              ".wav", ".woff", ".woff2", ".ttf", ".otf", ".so", ".a", ".o", ".jar", ".apk", ".class", ".map"}


def die(code, message):
    print("COULD-NOT-RUN: " + message)
    sys.exit(code)


COMMENT_PREFIXES = ('#', '//', '*', '<!--', '--', 'REM ', ';')

def is_comment(line):
    """True when the line is a comment in any of the spellings this fleet writes, indented or not."""
    return line.lstrip().startswith(COMMENT_PREFIXES)

def tracked_files(root):
    """The files under judgement. git knows which ones are tracked; a plain directory is read as a tree."""
    p = subprocess.run(["git", "-C", root, "ls-files"], capture_output=True, text=True)
    if p.returncode == 0 and p.stdout.strip():
        return [f for f in p.stdout.split("\n") if f]
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            out.append(os.path.relpath(os.path.join(dirpath, name), root))
    return sorted(out)


def read_text(path):
    try:
        if os.path.getsize(path) > 1024 * 1024:
            return ""
        with open(path, "rb") as f:
            data = f.read()
    except OSError:
        return ""
    if b"\0" in data[:1024]:
        return ""
    return data.decode("utf-8", "replace")


def main():
    root = "."
    args = sys.argv[1:]
    if args and args[0] == "--root":
        root = args[1]
    root = os.path.abspath(root)
    if not os.path.isdir(root):
        die(3, "no tree at %s" % root)
    decl_path = os.path.join(root, DECLARATION)
    collected_by = list(DEFAULT_COLLECTED_BY)
    run_by_hand = {}
    if os.path.exists(decl_path):
        try:
            with open(decl_path) as f:
                decl = json.load(f)
        except ValueError as e:
            die(3, "%s is not JSON (%s), so nothing here can be decided" % (DECLARATION, e))
        # AN EMPTY LIST IS A DECISION, NOT AN ABSENCE. `"collected_by": []` says nothing is collected by a glob,
        # and reading it as falsy and falling back to the defaults made every fixture in the tree look collected -
        # which is how this reported a declared run-by-hand file as "invoked after all" on a tree that invokes
        # nothing. The key being present is what decides; only its absence means the defaults.
        if "collected_by" in decl:
            collected_by = list(decl["collected_by"])
        run_by_hand = decl.get("run_by_hand") or {}
        for path, reason in run_by_hand.items():
            if not str(reason).strip():
                print("FAIL: %s is declared run-by-hand with no reason, and a declaration without a reason is a"
                      " note to nobody. Say when a person should reach for it." % path)
                return 1
    files = tracked_files(root)
    fixtures = [f for f in files if f.endswith(FIXTURE_SUFFIXES)]
    # WHAT COULD POSSIBLY NAME A FIXTURE. An invocation is a line in a script, a workflow, a rule table or a
    # package manifest - never a paragraph in a document and never a byte inside an image. Restricting the read
    # to those suffixes is what keeps this cheap: on a full tree the difference was 65 seconds against a second,
    # and a check that costs a minute on every push is a check somebody deletes.
    candidates = [f for f in files
                  if os.path.splitext(f)[1].lower() in SOURCE_SUFFIXES
                  or f.startswith(".github/workflows/")
                  or f in ("Makefile", "makefile")]
    if not fixtures:
        die(3, "no %s or %s file exists under %s, so this measured nothing" % (FIXTURE_SUFFIXES[0], FIXTURE_SUFFIXES[1], root))
    # ONE PASS OVER THE TREE, NOT ONE GREP PER FIXTURE. The question is "does anything name this file", so every
    # text file is read once and every basename is looked for in it. A tree of four thousand files answers in
    # about a second, which is what lets this be a rule that runs on every push.
    # A DECLARATION IS NOT AN INVOCATION. tools/ci/fixture-invokers.json names every fixture it declares, and a
    # scan that counts its own declaration file as something that runs them reports every declared fixture as
    # "invoked after all" - which is what this did on its first run against a real tree, eight times over.
    names = {os.path.basename(f): f for f in fixtures}
    pattern = re.compile("|".join(re.escape(b) for b in sorted(names, key=len, reverse=True))) if names else None
    text_cache = {}
    for f in candidates:
        if f in names.values() or f == DECLARATION:
            continue
        if os.path.splitext(f)[1].lower() in NOT_SOURCE:
            continue
        if os.path.splitext(f)[1].lower() in RECORDS:
            continue
        body = read_text(os.path.join(root, f))
        if not body or pattern is None:
            continue
        # A COMMENT IS NOT A CALL. tools/release/door-read.sh says "tools/release/door-read.test.sh proves each"
        # in its header, gate-allowance.sh names its test the same way, and this counted both as invocations - so
        # six correct run-by-hand declarations were reported as contradicted on the first real run (2026-12-24,
        # CI run 51519602370). A scanner that reads prose as a call is the same defect as a gate that reads a step
        # name as evidence: the words are about the thing, not the thing. Only executable positions count now -
        # a bash or node line, a workflow step, a rule-table entry - and every comment marker this fleet writes is
        # stripped before the match.
        body = '\n'.join(ln for ln in body.split('\n') if not is_comment(ln))
        # ONE REGEX FOR THE WHOLE TREE. Matching every basename against every file was the whole cost of this
        # check: on a 172M tree it took 65 seconds, and a rule that costs a minute is a rule somebody deletes.
        for m in pattern.finditer(body):
            text_cache.setdefault(m.group(0), []).append(f)
    uninvoked, collected, declared, invoked_by_name = [], [], [], []
    for f in fixtures:
        base = os.path.basename(f)
        if any(fnmatch.fnmatch(f, pat) for pat in collected_by):
            collected.append(f)
            continue
        where = text_cache.get(base) or []
        if where:
            invoked_by_name.append((f, where))
            continue
        if f in run_by_hand:
            declared.append(f)
            continue
        uninvoked.append(f)
    # A DECLARATION THAT IS NO LONGER TRUE IS A DEFECT IN THE OTHER DIRECTION. A stale one says a person should
    # run something that is not there; a contradicted one says a file is uninvoked while a workflow runs it.
    stale = [p for p in run_by_hand if p not in files]
    contradicted = [p for p in run_by_hand
                    if p in files and (any(fnmatch.fnmatch(p, pat) for pat in collected_by) or p in dict(
                        (f, w) for f, w in invoked_by_name))]
    bad = 0
    if stale:
        print("FAIL: declared run-by-hand, and no longer in the tree:")
        for p in sorted(stale):
            print("  %s" % p)
        bad = 1
    if contradicted:
        print("FAIL: declared run-by-hand, and something invokes it after all - delete the declaration rather"
              " than leaving a sentence that is not true:")
        for p in sorted(contradicted):
            print("  %s" % p)
        bad = 1
    if uninvoked:
        print("FAIL: nothing runs these, and nobody has said a person should (%d):" % len(uninvoked))
        for f in uninvoked:
            print("  %s" % f)
        print("  Fix it one of two ways: invoke it from a workflow or a gate rule, or add it to %s with the"
              " reason a person would reach for it." % DECLARATION)
        bad = 1
    if bad:
        return 1
    print("PASS: %d fixture(s) are accounted for - %d collected by a glob, %d named by something else in the"
          " tree, %d declared run-by-hand with a reason" % (len(fixtures), len(collected), len(invoked_by_name),
                                                            len(declared)))
    for f in declared:
        print("  run by hand: %s - %s" % (f, run_by_hand[f]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
