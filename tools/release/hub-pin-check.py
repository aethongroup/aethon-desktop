#!/usr/bin/env python3
"""Does the hub pin name a commit that is in the hub's history?

Why this exists: the release workflow compared the pin to datum-hub's main with `!=`, so a hub commit landed
after the pin - even a workflow-only one that cannot change the package - turned the next hub release into a
red before anything was built (run 50804917489, 2026-12-21: "the pin names e701ba31 but datum-hub main is
ebc7d6a2"). The pin's job is to say which hub the package wraps, and a commit that is in main's history does
that; equality to the tip is a stricter claim than the pin makes, and it fails on the hub's own housekeeping.

So: the pin must be an ancestor of main (or main itself). Distance from main is printed and is not a verdict -
the same rule the deploy-drift check follows, for the same reason: the honest question is "was the tree this
was built from real", not "is it the newest".

Exit 0 the pin is in the history (distance printed), 1 it is not, 3 nothing could be measured.
"""
import argparse
import json
import sys
import urllib.error
import urllib.request

API = "https://api.github.com"


def verdict(cmp_body, pin, branch="main"):
    """The rule, in one function, so --self-test drives the same code the run does."""
    if not isinstance(cmp_body, dict):
        return 3, f"COULD-NOT-RUN: the compare answer is not an object ({type(cmp_body).__name__})"
    status = cmp_body.get("status")
    if status not in ("ahead", "behind", "identical", "diverged"):
        return 3, f"COULD-NOT-RUN: the compare answer carries status {status!r}, which this check cannot read"
    ahead = cmp_body.get("ahead_by")
    if status == "identical":
        return 0, f"PASS: the pin {pin[:8]} is the hub's {branch}"
    if branch != "main":
        # A pin may name the head of a declared branch - the shape main chose on 2026-12-23 so a fix can
        # reach the page without dragging the hub's newer look onto it. Judged against that branch, the
        # compare reads from the branch's side: ahead means the branch has commits the pin does not.
        if status == "ahead":
            return 0, (f"PASS: the pin {pin[:8]} is the head of datum-hub branch {branch} "
                       f"(the branch has moved {cmp_body.get('ahead_by')} commit(s) past it, which the pin file must then name)")
        return 1, (f"FAIL: the pin {pin[:8]} is not in datum-hub branch {branch} (status {status}), so a release "
                   f"would ship a hub tree that branch does not describe.")
    if status == "ahead":
        return 0, (f"PASS: the pin {pin[:8]} is in the hub's history, {ahead} commit(s) behind main - the hub has "
                   f"moved since the pin, and a commit that is in the history is still the tree the package wraps")
    if status == "behind":
        return 1, (f"FAIL: the pin {pin[:8]} is not in datum-hub's history - main is behind it, so the pin names "
                   f"a commit the hub does not have. A release would ship a hub that does not exist.")
    return 1, (f"FAIL: the pin {pin[:8]} and datum-hub's main have diverged, so the pin names a commit that is not "
               f"in the hub's history. Land the hub commit the pin names, or move the pin to one that is.")


def _selftest():
    cases = [
        ("main itself", {"status": "identical", "ahead_by": 0}, 0, "is the hub's main"),
        ("a commit in the history, main moved on", {"status": "ahead", "ahead_by": 3}, 0, "3 commit(s) behind main"),
        ("a commit the hub does not have", {"status": "behind", "ahead_by": 2}, 1, "not in datum-hub's history"),
        ("diverged", {"status": "diverged", "ahead_by": 1}, 1, "have diverged"),
        ("an answer with no status", {}, 3, "COULD-NOT-RUN"),
        ("an answer that is not an object", "nope", 3, "COULD-NOT-RUN"),
        ("a pin the hub has no commit for is a failure, not a blind spot", {"status": "behind", "ahead_by": 1}, 1, "not in datum-hub's history"),
    ]
    branch_cases = [
        ("a pin that is the head of a declared branch", {"status": "identical", "ahead_by": 0}, 0, "is the hub's hub/site-flags"),
        ("a pin in a declared branch's history", {"status": "ahead", "ahead_by": 2}, 0, "is the head of datum-hub branch hub/site-flags"),
        ("a pin that branch does not have", {"status": "behind", "ahead_by": 1}, 1, "is not in datum-hub branch hub/site-flags"),
        ("a pin diverged from that branch", {"status": "diverged", "ahead_by": 1}, 1, "is not in datum-hub branch hub/site-flags"),
    ]
    bad = 0
    for label, body, want_code, want_text in cases:
        code, text = verdict(body, "0" * 40)
        if code != want_code or want_text not in text:
            print(f"FAIL selftest: {label} gave exit {code} and {text!r}, expected {want_code} and {want_text!r}")
            bad += 1
    for label, body, want_code, want_text in branch_cases:
        code, text = verdict(body, "0" * 40, branch="hub/site-flags")
        if code != want_code or want_text not in text:
            print(f"FAIL selftest: {label} gave exit {code} and {text!r}, expected {want_code} and {want_text!r}")
            bad += 1
    if bad:
        return 1
    print(f"SELFTEST OK: {len(cases) + len(branch_cases)} cases - the tip passes, a commit in the history passes with its distance "
          f"printed, a commit the hub does not have fails, divergence fails, an answer this check cannot "
          f"read is a could-not-run rather than a verdict, and a pin on a declared branch is judged against "
          f"that branch")
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--pin")
    ap.add_argument("--repo", default="aethongroup/datum-hub")
    ap.add_argument("--token", default="")
    ap.add_argument("--branch", default="main", help="the datum-hub branch the pin must be in (default main)")
    ap.add_argument("--compare-json", help="a canned compare answer, for the self-test and for a dry run")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)
    if a.self_test:
        return _selftest()
    pin = (a.pin or "").strip()
    if len(pin) != 40 or any(c not in "0123456789abcdef" for c in pin):
        print(f"FAIL: the pin is not a 40-character commit id ({pin!r})", file=sys.stderr)
        return 1
    if a.compare_json:
        try:
            body = json.load(open(a.compare_json, encoding="utf-8"))
        except Exception as e:
            print(f"COULD-NOT-RUN: the canned compare answer could not be read ({e})", file=sys.stderr)
            return 3
    else:
        url = f"{API}/repos/{a.repo}/compare/{pin}...{a.branch}"
        req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
                                                  "Authorization": f"Bearer {a.token}",
                                                  "User-Agent": "hub-pin-check"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            # A 404 IS AN ANSWER, not blindness: the compare API says it has no such commit, which is exactly
            # what "the pin names a hub commit that does not exist" means. Calling that could-not-run would
            # hand the one case this check exists for to a verdict that says nobody looked.
            if e.code == 404:
                print(f"FAIL: {a.repo} has no commit {pin} (the compare API answered 404), so the pin names a "
                      f"commit the hub does not have", file=sys.stderr)
                return 1
            print(f"COULD-NOT-RUN: {a.repo} could not be asked whether {pin[:8]} is in its history (HTTP {e.code})", file=sys.stderr)
            return 3
        except Exception as e:
            print(f"COULD-NOT-RUN: {a.repo} could not be asked whether {pin[:8]} is in its history ({e})", file=sys.stderr)
            return 3
    code, text = verdict(body, pin)
    print(text, file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
