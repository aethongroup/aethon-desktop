#!/usr/bin/env python3
"""Which push-triggered gates a commit bypasses when a workflow pushes it.

Why this exists: GitHub starts no workflow run for an event a GITHUB_TOKEN action
produces. A job that commits and pushes to main therefore lands a commit that the
push-triggered gates never see, and nothing says so - the gates stay green because
they never ran. Two workflows in this repo push to main (ident-console-deploy.yml
and release-payload.yml), and both push with the checkout's GITHUB_TOKEN.

So the guard is a question, not a dispatch: given the paths a commit changes, does
any push-triggered gate watch one of them? If yes the job stops and names the gates
to run. A dispatch wired with nothing to catch is a check that can only pass; this
one can fail, and is proved to fail.

Reads the filters out of .github/workflows/*.yml rather than keeping a second list,
because a hand-kept copy of 27 path filters is a second source of truth and will
drift the first time somebody edits a gate.

Exit codes: 0 nothing watched was touched; 1 a watched path was touched (the gates
are named); 2 the question could not be answered (unparsable workflow, no base, no
paths). 2 is never 0: a check that cannot tell "not watched" from "could not read
the filters" is the defect it exists to catch.

Two numbers from the audit that produced this file, measured 2026-12-10 against the
Actions API and worth keeping here: 1160 push-triggered runs prove that pushes fire,
not that a bot's push does - the guard is about the second thing. And `release:
published`, which three workflow headers claimed had never fired, had fired 36, 14 and
8 times. A comment that asserts what a trigger does must carry the count and the date
it was measured, or it is a guess with a commit behind it.

The same rule, one level up: a wait must be able to be satisfied by something that
can happen while the waiter is still waiting. /latest/<product> is a static rule that
only dl-worker-deploy.yml regenerates, and that workflow has no event trigger, so a
release job that polls the pointer without dispatching the router is waiting for a
chain that fires when the job ends - a timeout with extra steps. Measured on prism-web
v1685484, 2026-12-10: release published 04:55:34Z, the pointer flipped 05:05:29Z, 9m55s
later, and the 20-minute ceiling in that job could never have been reached because the
run ended at 05:03:43Z. Dispatch the router inside the wait; raising the ceiling is not
the fix and makes the lag longer. Where a job waits on something it cannot dispatch,
the comment says so rather than leaving a number that reads like a guarantee.

The pass line names the gates it read, because a silent pass and a step that never
ran look the same in a log. A green here should read "27 push-triggered gates read,
none watches any of them", never as an empty line.

Gap, recorded 2026-12-10 so the first person to see either workflow run can close it:
the guard was proved in a clone of the pushed tree in all four directions - a real
bot-shaped commit passing, a planted watched path failing by name with its dispatch
lines, and both cannot-answer cases stopping the job - but not yet inside Actions,
because dispatching either workflow needs a token this sandbox does not have. The
first real run of ident-console-deploy.yml or release-payload.yml closes it: look for
"push-triggered gates read" in that step's log. If the line is absent, the step did
not run and the wiring is wrong, which is a different thing from a pass.

Usage:
  push-gate-paths.py --list
  push-gate-paths.py --diff origin/main
  push-gate-paths.py --paths a/b.txt c/d.js
  push-gate-paths.py --diff origin/main --quiet
"""
import argparse
import glob
import os
import re
import subprocess
import sys

WORKFLOW_DIR = ".github/workflows"


def die(msg, code=2):
    print("CANNOT ANSWER: %s" % msg, file=sys.stderr)
    sys.exit(code)


def read_on_block(text):
    """Return the text of the `on:` block, or None. Handles `on:` and `true:` (YAML
    reads a bare `on` as a boolean, so a file saved by some tools says true:)."""
    m = re.search(r"^(on|true):[ \t]*(.*)$", text, re.M)
    if not m:
        return None
    rest = m.group(2).strip()
    if rest:  # flow style: on: [push, pull_request] or on: push
        return rest
    start = m.end() + 1
    lines = text[start:].split("\n")
    out = []
    for ln in lines:
        if ln.strip() == "":
            out.append(ln)
            continue
        if not ln.startswith(" "):
            break
        out.append(ln)
    return "\n".join(out)


def parse_push(block):
    """Return (present, paths, paths_ignore, branches) for a push trigger."""
    if block is None:
        return (False, [], [], [])
    flow = block.strip()
    if flow.startswith("["):
        names = [x.strip() for x in flow.strip("[]").split(",") if x.strip()]
        return ("push" in names, [], [], [])
    if flow and ":" not in flow:
        return (flow == "push", [], [], [])
    lines = block.split("\n")
    idx = None
    for i, ln in enumerate(lines):
        if re.match(r"^  push:\s*$", ln):
            idx = i
            break
        if re.match(r"^  push:\s*\S", ln):
            die("push trigger written inline, cannot read its filters: %r" % ln.strip())
    if idx is None:
        return (False, [], [], [])
    sub = []
    for ln in lines[idx + 1:]:
        if ln.strip() == "":
            sub.append(ln)
            continue
        if not ln.startswith("    "):
            break
        sub.append(ln)

    def grab(key):
        out = []
        active = False
        for ln in sub:
            m = re.match(r"^    %s:\s*(.*)$" % key, ln)
            if m:
                inline = m.group(1).strip()
                if inline.startswith("["):
                    out += [x.strip().strip("'\"") for x in inline.strip("[]").split(",") if x.strip()]
                    active = False
                elif inline:
                    out.append(inline.strip("'\""))
                    active = False
                else:
                    active = True
                continue
            if active:
                m2 = re.match(r"^      -\s*(.+?)\s*$", ln)
                if m2:
                    out.append(m2.group(1).strip().strip("'\""))
                elif ln.strip():
                    active = False
        return out

    return (True, grab("paths"), grab("paths-ignore"), grab("branches"))


def translate(pattern):
    """GitHub path filter to a regex. `**` crosses `/`, `*` and `?` do not."""
    i, out = 0, ""
    while i < len(pattern):
        c = pattern[i]
        if pattern.startswith("**/", i):
            out += "(?:.*/)?"
            i += 3
        elif pattern.startswith("**", i):
            out += ".*"
            i += 2
        elif c == "*":
            out += "[^/]*"
            i += 1
        elif c == "?":
            out += "[^/]"
            i += 1
        else:
            out += re.escape(c)
            i += 1
    return re.compile("^" + out + "$")


class Gate:
    def __init__(self, name, paths, paths_ignore, branches):
        self.name = name
        self.paths = paths
        self.paths_ignore = paths_ignore
        self.branches = branches

    @property
    def unfiltered(self):
        return not self.paths and not self.paths_ignore

    def watches(self, path):
        if self.paths:
            if not any(translate(p).match(path) for p in self.paths):
                return False
        if self.paths_ignore:
            if any(translate(p).match(path) for p in self.paths_ignore):
                return False
        return True

    def applies_to_main(self):
        if not self.branches:
            return True
        return any(translate(b).match("main") for b in self.branches)


def load_gates(root):
    files = sorted(glob.glob(os.path.join(root, WORKFLOW_DIR, "*.yml")))
    if not files:
        die("no workflows under %s (run this from the repo root)" % WORKFLOW_DIR)
    gates, total = [], 0
    for f in files:
        total += 1
        text = open(f, encoding="utf-8", errors="replace").read()
        present, paths, ignore, branches = parse_push(read_on_block(text))
        if not present:
            continue
        g = Gate(os.path.basename(f), paths, ignore, branches)
        if not g.applies_to_main():
            continue
        gates.append(g)
    return gates, total


def changed_paths(base):
    try:
        out = subprocess.run(["git", "diff", "--name-only", "%s...HEAD" % base],
                             capture_output=True, text=True, check=True).stdout
    except subprocess.CalledProcessError as e:
        die("git diff against %s failed: %s" % (base, e.stderr.strip()))
    paths = [p for p in out.split("\n") if p.strip()]
    if not paths:
        die("git diff %s...HEAD lists no changed files, so nothing was compared" % base)
    return paths


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--diff", metavar="BASE")
    ap.add_argument("--paths", nargs="*", default=None)
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()

    gates, total = load_gates(a.root)

    if a.list:
        print("%d workflows, %d of them with a push trigger that reaches main" % (total, len(gates)))
        for g in sorted(gates, key=lambda x: x.name):
            if g.unfiltered:
                print("  %-38s every push to main (no path filter)" % g.name)
            else:
                print("  %-38s %s" % (g.name, ", ".join(g.paths or [])))
        return 0

    if a.paths is not None:
        paths = a.paths
    elif a.diff:
        paths = changed_paths(a.diff)
    else:
        die("give --diff <base> or --paths <p>... so there is something to compare")

    hits = {}
    for g in gates:
        if g.unfiltered:
            continue
        matched = [p for p in paths if g.watches(p)]
        if matched:
            hits[g.name] = matched

    unfiltered = sorted(g.name for g in gates if g.unfiltered)

    if hits:
        print("FAIL: this commit touches a path that a push-triggered gate watches, and a push made "
              "with GITHUB_TOKEN starts no workflow run, so these gates will not see it "
              "(%d push-triggered gates read):" % len(gates))
        for name in sorted(hits):
            print("  %-38s %s" % (name, ", ".join(sorted(set(hits[name])))))
        print("")
        print("Run them by hand after the push, or land this commit with a person's token instead:")
        for name in sorted(hits):
            print("  gh workflow run %s --repo \"$GITHUB_REPOSITORY\" --ref main" % name)
        if unfiltered:
            print("")
            print("Also bypassed, though not by a path filter - these fire on every push to main: %s"
                  % ", ".join(unfiltered))
        return 1

    if not a.quiet:
        named = sorted(g.name for g in gates if not g.unfiltered)
        print("pass: %d changed path(s); %d push-triggered gates read, none of the %d with path filters "
              "watches any of them:" % (len(paths), len(gates), len(named)))
        print("  " + ", ".join(named))
        if unfiltered:
            print("  note: %s fire on every push to main and this commit bypassed them too; "
                  "neither has a path filter, so no path could have warned about it"
                  % ", ".join(unfiltered))
    return 0


if __name__ == "__main__":
    sys.exit(main())
