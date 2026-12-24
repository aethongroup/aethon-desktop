#!/usr/bin/env python3
"""gate-receipt-reuse.py - does a gate receipt still answer for a push whose base moved?

WHY THIS EXISTS. The gate on this repository takes about ninety seconds and main takes a commit every
sixty to ninety seconds, so a lane that gates a tree and then rebases onto the tip has to earn the
receipt again - and while it earns it, main moves again. On 2026-12-23/24 that loop refused one lane five
times in a row, and the repository could only accept a push by luck. push.sh keyed its receipt by the
tree's sha, which is exactly the thing a rebase changes, so the receipt died on every rebase even when
the rebase had changed nothing the gate measured.

WHAT A RECEIPT IS. A verdict about a push, and a push has three inputs:
  - the change (the diff being pushed), which a rebase does not touch;
  - the tree the change produces, which a rebase moves by exactly what the base gained;
  - the base itself, which the rules may read.
So a receipt that names its base, the rules it ran and what each of those rules reads can be asked a
precise question after a rebase: could any rule that ran have answered differently on the new base? Three
answers, and only three:

  REUSE    no rule that ran can have changed its answer, so the verdict stands and the push goes out at
           once. On today's rule table this is rare and it is meant to be: every gate runs at least one
           unscoped rule, and an unscoped rule reads the whole repository, so the honest answer there is
           RECHECK rather than a skip.
  RECHECK  some rules can have changed theirs, and they are named. Those re-run on the rebased tree; the
           rest are not re-read, because their answer is a function of bytes that did not move. This is the
           case that fixes the defect: the re-check is a few rules, not the ninety-second gate.
  REGATE   this receipt cannot be reasoned about at all - it does not name its base, the base it names is
           not in the new base's history, or it records no rule. The whole gate runs, which is today's
           behaviour and the safe direction.

WHAT A RULE READS, and where that is decided. `pre-push-consistency.sh --rules-json` emits each rule's
declared scope and one of two classes:
  scope    it measures the paths in its scope and nothing else (the default). The base moves its answer
           only if the base's delta lands inside one of those prefixes. An unscoped rule means "the whole
           repository", so any delta moves its answer and it always re-runs.
  base     it reads the base's history or identity (--base origin/main, --range origin/main..HEAD, a
           merge-base question). Any commit on main can move its answer, so it always re-runs.
A first draft had a third class, `content`, for rules that rebuild from the pushed tree and compare. It was
wrong, and the reason is the whole shape of this problem: a rebase does not leave the tree alone, it moves it
by exactly what the base gained, so "rebuilds from the tree" is still a rule reading a tree the base changed.
`scope` says that honestly - name the paths you read, and the delta decides.
A rule that names a base ref in its command and does not declare `reads=base` is caught by
`pre-push-consistency.sh --check-base-reads`, which is a gate rule, so the declaration cannot quietly fall
behind the command it describes.

THE ASSUMPTION THIS RESTS ON, stated rather than implied: a rule's declared scope is the set of paths it
reads. That is the contract the runner already relies on to decide which rules a push is answerable for -
a rule scoped to lucid-web/ is not run when the push touches only prism/, and if it secretly read prism/
the gate would already be wrong about that push. This file does not add a new assumption; it reads the
same declaration in a second place.

Exit codes are distinct on purpose, so a caller cannot read a failure as a decision:
  0 REUSE   4 RECHECK   5 REGATE   3 COULD-NOT-RUN   2 usage
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

READS_CLASSES = ("scope", "base", "paths")


def die(code, message):
    print("COULD-NOT-RUN: " + message)
    sys.exit(code)


def git(repo, *args):
    p = subprocess.run(("git", "-C", repo) + args, capture_output=True, text=True)
    return p.returncode, p.stdout.strip(), p.stderr.strip()


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def rule_table(repo):
    """The rules as the runner parses them - one table, not a second copy of it."""
    p = subprocess.run(
        ("bash", "tools/ci/pre-push-consistency.sh", "--rules-json"),
        cwd=repo, capture_output=True, text=True,
    )
    if p.returncode != 0:
        die(3, "the rule table could not be read (pre-push-consistency.sh --rules-json exited %d): %s"
            % (p.returncode, (p.stderr or p.stdout).strip()[:400]))
    try:
        return json.loads(p.stdout)
    except ValueError as e:
        die(3, "the rule table was not JSON (%s): %s" % (e, p.stdout[:200]))


def write_receipt(path, tree, commit, base, ran, verdict, rules):
    """The receipt records what the gate measured, in the terms the reuse question needs.

    `ran` is the set of rule names the gate actually ran - a rule the push was scoped out of never
    measured anything, so it is not part of this verdict and re-checking it would be a second opinion
    about a question nobody asked.
    """
    # ONE RULE NAME PER LINE, NOT ONE PER WORD. A rule's name is the text before the first pipe, description
    # and all ("alpha: measures the lucid-web tree"), so a whitespace split turns two rules into ten names that
    # match nothing and every receipt then refuses itself as covering rules the table does not know.
    ran_set = [n.strip() for n in ran.splitlines() if n.strip()]
    by_name = {}
    for r in rules:
        by_name.setdefault(r["name"], r)
    recorded, missing = [], []
    for n in ran_set:
        r = by_name.get(n)
        if r is None:
            missing.append(n)
            continue
        recorded.append({"name": n, "scope": r.get("scope", ""), "reads": r.get("reads", "scope"),
                         "base_tokens": r.get("base_tokens", ""), "read_paths": r.get("read_paths", "")})
    body = {
        "tree": tree,
        "commit": commit,
        "at": now(),
        "verdict": verdict,
        "base": base or "",
        "ran": len(recorded),
        "rules": recorded,
        # A RULE THE GATE RAN THAT THIS TABLE DOES NOT KNOW IS A HOLE IN THE RECEIPT, not a detail: the
        # receipt would say "these are the rules" while leaving one out, and reuse would then be decided
        # over an incomplete list. It is written down so a reader can see it, and --decide refuses.
        "rules_unknown": missing,
    }
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(body, f, indent=1, sort_keys=True)
        f.write("\n")
    os.replace(tmp, path)
    print("receipt: %s (tree %s, base %s, %d rule(s) recorded%s)"
          % (path, tree[:12], (base or "unrecorded")[:12], len(recorded),
             ", %d unknown" % len(missing) if missing else ""))


def load_receipt(path):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        die(3, "no receipt at %s" % path)
    except ValueError as e:
        die(3, "the receipt at %s is not JSON (%s), so it says nothing about any tree" % (path, e))


def scope_hits(scope, delta):
    """Does the base's delta land inside this rule's declared scope?"""
    hits = []
    for token in scope.split():
        for p in delta:
            if token.endswith("/"):
                if p.startswith(token):
                    hits.append(p)
            elif p == token:
                hits.append(p)
    return hits


def decide(receipt_path, new_base, repo):
    r = load_receipt(receipt_path)
    tree = r.get("tree", "")
    base = r.get("base") or ""
    rules = r.get("rules") or []
    if not base:
        print("VERDICT=REGATE WHY=no-base")
        print("  the receipt at %s does not name the base it measured, so what it measured cannot be"
              " compared with what the base did since. The whole gate runs." % receipt_path)
        return 5
    if r.get("rules_unknown"):
        print("VERDICT=REGATE WHY=unknown-rule")
        print("  the receipt records %d rule(s) it ran that the rule table does not name: %s. A reuse"
              " decided over an incomplete list is a skip, so the whole gate runs."
              % (len(r["rules_unknown"]), " ".join(r["rules_unknown"])))
        return 5
    if not rules:
        print("VERDICT=REGATE WHY=no-rules")
        print("  the receipt records no rule at all, so there is nothing to say it measured this push."
              " The whole gate runs.")
        return 5
    if not new_base:
        print("VERDICT=REGATE WHY=no-new-base")
        print("  the base being pushed onto could not be read, so the delta is unknown. The whole gate runs.")
        return 5
    if new_base == base:
        print("VERDICT=REUSE DELTA=0 REREAD=")
        print("  the base is the one the receipt names (%s), so nothing moved under the gate." % base[:12])
        return 0
    rc, _, err = git(repo, "merge-base", "--is-ancestor", base, new_base)
    if rc != 0:
        print("VERDICT=REGATE WHY=base-not-ancestor")
        print("  the receipt's base %s is not in %s's history, so the base did not move forward and this"
              " receipt describes a world that no longer exists. The whole gate runs." % (base[:12], new_base[:12]))
        return 5
    rc, out, err = git(repo, "diff", "--name-only", base, new_base)
    if rc != 0:
        print("VERDICT=REGATE WHY=no-delta")
        print("  the paths between %s and %s could not be read (%s). The whole gate runs."
              % (base[:12], new_base[:12], (err or out)[:200]))
        return 5
    delta = [p for p in out.split("\n") if p]
    for p in delta:
        print("DELTA-PATH: %s" % p)

    reread, why, why_kept = [], [], []
    for rule in rules:
        name = rule.get("name", "")
        reads = rule.get("reads", "scope")
        if reads not in READS_CLASSES:
            # A class this program does not know is a rule it cannot reason about, and guessing "scope"
            # would be guessing in the permissive direction.
            print("VERDICT=REGATE WHY=unknown-class:%s" % name)
            print("  rule %s declares reads=%s, which is not one of %s. The whole gate runs."
                  % (name, reads, "/".join(READS_CLASSES)))
            return 5
        if reads == "base":
            reread.append(name)
            why.append("  %s re-runs: it reads the base itself (%s), and any commit on main can move its"
                       " answer" % (name, rule.get("base_tokens") or "declared reads=base"))
            continue
        if reads == "paths":
            # THE RULE NAMED WHAT IT READS, SO THE DELTA IS TESTED AGAINST THAT RATHER THAN THE WHOLE TREE.
            # A delta outside those paths cannot move the answer; one inside them can, and re-runs.
            read_paths = (rule.get("read_paths") or "").strip()
            if not read_paths:
                print("VERDICT=REGATE WHY=paths-without-paths:%s" % name)
                print("  rule %s declares reads=paths and names no path, so nothing could ever re-run it."
                      " The whole gate runs." % name)
                return 5
            hits = scope_hits(read_paths, delta)
            if hits:
                reread.append(name)
                why.append("  %s re-runs: it reads %s and the base moved %s"
                           % (name, read_paths, ", ".join(sorted(set(hits))[:4])))
            else:
                why_kept.append("  %s stands: it reads %s and the base moved none of that"
                                % (name, read_paths))
            continue
        scope = rule.get("scope", "").strip()
        if not scope:
            # AN UNSCOPED RULE READS THE WHOLE REPOSITORY - that is why it is unscoped: it exists for the
            # commits that touch nothing it names (workflow-yaml was scoped to .github/workflows/ and never
            # saw a duplicate key that made every matching run die with no job). So any delta at all can move
            # its answer, and it re-runs.
            reread.append(name)
            why.append("  %s re-runs: it is unscoped, so it measures the whole repository and the base moved"
                       " %d path(s) inside it" % (name, len(delta)))
            continue
        hits = scope_hits(scope, delta)
        if hits:
            reread.append(name)
            why.append("  %s re-runs: the base moved inside what it measures (%s meets %s)"
                       % (name, rule.get("scope", "").strip(), " ".join(sorted(set(hits))[:4])))

    if not reread:
        print("VERDICT=REUSE DELTA=%d REREAD=" % len(delta))
        print("  the base moved in %d path(s) and none of the %d rule(s) this receipt covers measures any of"
              " them, so their answers cannot have changed:" % (len(delta), len(rules)))
        for rule in rules:
            print("    %-34s reads=%-8s %s" % (rule.get("name", ""), rule.get("reads", ""),
                                               ("paths=" + rule["read_paths"]) if rule.get("read_paths")
                                               else "scope=" + (rule.get("scope", "").strip() or "(whole repo)")))
        return 0
    # A BASE-READING RULE THAT ALSO HAS A SCOPE IS THE ONE THE DELTA-SCOPED PASS CAN MISS: the runner skips a
    # scoped rule whose paths the delta does not touch, and this rule's answer does not depend on those paths at
    # all - it depends on the base. They are named separately so the caller can run exactly them.
    scoped_base = [r.get("name", "") for r in rules
                   if r.get("reads") == "base" and r.get("scope", "").strip()]
    print("VERDICT=RECHECK DELTA=%d REREAD=%s" % (len(delta), ",".join(reread)))
    print("SCOPED-BASE-RULES: %s" % " ".join(scoped_base))
    print("  the base moved in %d path(s); %d of the %d rule(s) this receipt covers can answer differently"
          " and re-run, the other %d stand:" % (len(delta), len(reread), len(rules), len(rules) - len(reread)))
    for line in why:
        print(line)
    for line in why_kept:
        print(line)
    return 4


def successor(receipt_path, to_path, tree, commit, base, decision_line):
    """A receipt for the tree a rebase produced, carrying the evidence it stands on.

    The chain is the audit: the first entry says which tree the gate actually read and against which base,
    and each later entry says what the base did and what was re-read because of it. A reader asking "why
    did this push not run the gate" reads the answer here rather than inferring it from a log that may be
    gone by morning.
    """
    r = load_receipt(receipt_path)
    body = dict(r)
    body["tree"] = tree
    body["commit"] = commit
    body["base"] = base
    body["at"] = now()
    body["verdict"] = r.get("verdict", "pass")
    history = list(r.get("history") or [])
    if not history:
        history = [{"gate": {"tree": r.get("tree", ""), "base": r.get("base", ""),
                             "at": r.get("at", ""), "rules": r.get("ran", len(r.get("rules") or []))}}]
    history.append({"after-the-base-moved": {"at": body["at"], "base": base,
                                             "tree": tree, "decision": decision_line}})
    body["history"] = history
    tmp = to_path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(body, f, indent=1, sort_keys=True)
        f.write("\n")
    os.replace(tmp, to_path)
    print("receipt: %s (tree %s, base %s, carried forward from %s)"
          % (to_path, tree[:12], base[:12], os.path.basename(receipt_path)))


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("--repo", default=".")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--decide", action="store_true")
    ap.add_argument("--successor", action="store_true")
    ap.add_argument("--receipt", required=True)
    ap.add_argument("--to")
    ap.add_argument("--tree", default="")
    ap.add_argument("--commit", default="")
    ap.add_argument("--base", default="")
    ap.add_argument("--new-base", default="")
    ap.add_argument("--ran", default="")
    ap.add_argument("--verdict", default="pass")
    ap.add_argument("--decision", default="")
    a = ap.parse_args()
    repo = os.path.abspath(a.repo)
    modes = [m for m in (a.write, a.decide, a.successor) if m]
    if len(modes) != 1:
        print("usage: gate-receipt-reuse.py --write|--decide|--successor ...", file=sys.stderr)
        return 2
    if a.write:
        if not a.tree:
            die(3, "no tree sha was given, so no receipt could be written for one")
        write_receipt(a.receipt, a.tree, a.commit, a.base, a.ran, a.verdict, rule_table(repo))
        return 0
    if a.successor:
        if not a.to:
            print("usage: --successor needs --to", file=sys.stderr)
            return 2
        successor(a.receipt, a.to, a.tree, a.commit, a.base, a.decision)
        return 0
    return decide(a.receipt, a.new_base, repo)


if __name__ == "__main__":
    sys.exit(main())
