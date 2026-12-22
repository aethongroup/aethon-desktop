#!/usr/bin/env python3
"""Count the places each workflow can spend a GitHub API request.

A CENSUS OF CALL SITES, NOT A COUNT OF REQUESTS. This reads the workflow files and counts the lines that
can reach api.github.com - gh api, gh release/run/workflow/pr/issue, an explicit api.github.com URL, and a
curl at github.com - and prints them ranked. It cannot say how many requests a run actually made: that
number is not in the run record, only in the rate-limit headers the run happened to print. So a file that
tops this table is a file to go and read, not a verdict about its cost, and the number beside it is call
sites.

What it is for: on 2026-12-22 a feed generation died on a 403 rate limit and on GitHub's 1,000-result
ceiling, and the question "which workflow is spending it" had no answer anywhere. This is the cheapest
honest first answer.

  python3 tools/ci/api-spend-census.py [--top N] [--json]
"""
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
WF = os.path.join(ROOT, ".github", "workflows")

PATTERNS = [
    ("gh api", re.compile(r"\bgh\s+api\b")),
    ("gh release/run/workflow/pr/issue", re.compile(r"\bgh\s+(release|run|workflow|pr|issue)\b")),
    ("api.github.com", re.compile(r"api\.github\.com")),
    ("curl github.com", re.compile(r"curl[^\n|]*github\.com")),
]


def census():
    rows = []
    for name in sorted(os.listdir(WF)):
        if not name.endswith((".yml", ".yaml")):
            continue
        path = os.path.join(WF, name)
        with open(path, encoding="utf-8", errors="replace") as fh:
            text = fh.read()
        counts = {}
        total = 0
        for label, rx in PATTERNS:
            n = len(rx.findall(text))
            if n:
                counts[label] = n
                total += n
        # A step that walks a list multiplies its call sites. Counting the loops is a fact about the file;
        # saying how many times each loop runs is not, so the loop count is reported beside the total and
        # never multiplied into it.
        loops = len(re.findall(r"^\s*(for |while )", text, re.M))
        if total:
            rows.append({"workflow": name, "call_sites": total, "by_kind": counts, "loops": loops})
    rows.sort(key=lambda r: (-r["call_sites"], r["workflow"]))
    return rows


def main():
    top = 15
    if "--top" in sys.argv:
        top = int(sys.argv[sys.argv.index("--top") + 1])
    rows = census()
    if "--json" in sys.argv:
        print(json.dumps(rows, indent=2))
        return 0
    print("call sites that can reach the GitHub API, per workflow file (a census of code, not of requests)")
    print(f"{'workflow':52} {'sites':>6} {'loops':>6}  kinds")
    for r in rows[:top]:
        kinds = ", ".join(f"{k} {v}" for k, v in sorted(r["by_kind"].items(), key=lambda kv: -kv[1]))
        print(f"{r['workflow']:52} {r['call_sites']:6d} {r['loops']:6d}  {kinds}")
    print(f"\n{len(rows)} workflow file(s) can reach the API at all; {len(os.listdir(WF))} file(s) in .github/workflows.")
    print("A loop multiplies its step's requests by however many times it runs, which this file cannot know.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
