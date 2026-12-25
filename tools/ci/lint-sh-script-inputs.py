#!/usr/bin/env python3
"""A `script:` input is run with sh, so a bash-only line in it cannot work.

Why this exists. On 2026-12-25 run 51824421304 ("Window frame readings") failed all eight product jobs in the
same step, and none of the eight apps had anything to do with it. The workflow hands the emulator action a
script that opens with `set -u` and then reads `rc=${PIPESTATUS[0]}`. PIPESTATUS does not exist in dash, which
is what /usr/bin/sh is on the runner, so the expansion was an unbound variable under `set -u` and dash exited
2 - the annotation on every job. A one-line check at the push would have refused it; instead it cost eight
jobs, a re-dispatch, and a night of believing eight products had bad window frames.

The contract is the reason this is checkable rather than a matter of taste: .github/actions/android-emu is the
only action in this repository with a `script:` input, and it writes that input to a file and runs `sh` on it.
A caller that wants bash says so, with `bash -c '...'`, and that is the escape hatch this lint honours - the
same shape cortex-device-gate.yml uses.

What it refuses, and why each one cannot work under sh:
  PIPESTATUS        bash-only; unbound under `set -u`, so the script dies at the line after the pipe
  pipefail          `set -o pipefail` is an illegal option in dash: it fails, and under `set -e` it aborts
  [[ ... ]]         bash-only test; dash has no `[[`
  <<<               here-string, bash-only
  =~                inside [ ] it is not a POSIX operator
  declare/typeset   bash builtins
  function NAME     the keyword form; `name() { }` is POSIX and is not flagged
  ${v^^} / ${v,,}   case-modifying expansions, bash-only

Usage:
  python3 tools/ci/lint-sh-script-inputs.py [--root DIR] [--allowlist FILE]

Exit: 0 nothing new, 1 a script that cannot run under sh, 3 nothing was scanned.
"""
import argparse
import os
import re
import sys

CONSTRUCTS = [
    ("PIPESTATUS", re.compile(r"\bPIPESTATUS\b")),
    ("pipefail", re.compile(r"\bpipefail\b")),
    ("[[", re.compile(r"\[\[")),
    ("<<<", re.compile(r"<<<")),
    ("=~", re.compile(r"=~")),
    ("declare", re.compile(r"\bdeclare\b")),
    ("typeset", re.compile(r"\btypeset\b")),
    ("function", re.compile(r"^\s*function\s+\w+", re.M)),
    ("case-expansion", re.compile(r"\$\{\w+(\^\^|,,)")),
]
BASH_C = re.compile(r"\bbash\s+-c\b")
SCRIPT = re.compile(r"^(\s*)script:\s*[|>]")


def block(lines, start, indent):
    """The block scalar that begins at start, by indentation."""
    body = []
    j = start + 1
    while j < len(lines):
        line = lines[j]
        if line.strip() == "":
            body.append(line)
            j += 1
            continue
        if len(line) - len(line.lstrip()) <= indent:
            break
        body.append(line)
        j += 1
    return body, j


def without_comments(body):
    """The lines with their comments removed: prose about `declare` or `pipefail` is not a construct."""
    out = []
    for line in body:
        stripped = line.strip()
        if stripped.startswith("#"):
            out.append("")
            continue
        # a trailing comment, but not one inside a quote: a `#` after whitespace and outside single quotes
        in_single = False
        cut = len(line)
        for idx, ch in enumerate(line):
            if ch == "'":
                in_single = not in_single
            elif ch == "#" and not in_single and idx > 0 and line[idx - 1] in " \t":
                cut = idx
                break
        out.append(line[:cut])
    return out


def owning_action(lines, start, indent):
    """The `uses:` this input is passed to: the nearest one above it, inside the same step.

    A step begins at a `- ` line, so the walk stops at the first one that is not itself the `uses:` - and the
    `uses:` test comes before that stop, because the line that carries it is a `- ` line too."""
    for k in range(start - 1, -1, -1):
        line = lines[k]
        if line.strip() == "":
            continue
        ind = len(line) - len(line.lstrip())
        m = re.match(r"^\s*(?:-\s+)?uses:\s*(\S+)", line)
        if m and ind < indent:
            return m.group(1), k + 1
        if ind < indent and re.match(r"^\s*-\s+", line):
            break
        if ind == 0:
            break
    return "", 0


def runs_with(action, root):
    """How the action executes its script input, read from the action's own file."""
    if not action.startswith("./"):
        return "unknown", 0
    path = os.path.join(root, action[2:], "action.yml")
    if not os.path.exists(path):
        return "unknown", 0
    lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    for i, line in enumerate(lines):
        if re.search(r"\bsh\s+\"\$", line) and "GATE_SH" in line:
            return "sh", i + 1
        if re.search(r"\bbash\s+\"\$", line) and "GATE_SH" in line:
            return "bash", i + 1
    return "unknown", 0


def scan(root):
    findings = []
    scanned = 0
    for base in (".github/workflows", ".github/actions"):
        directory = os.path.join(root, base)
        if not os.path.isdir(directory):
            continue
        for name in sorted(os.listdir(directory)):
            if not name.endswith((".yml", ".yaml")):
                continue
            path = os.path.join(directory, name)
            rel = os.path.relpath(path, root)
            lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
            i = 0
            while i < len(lines):
                m = SCRIPT.match(lines[i])
                if not m:
                    i += 1
                    continue
                indent = len(m.group(1))
                script_line = i
                body, nxt = block(lines, i, indent)
                scanned += 1
                text = "\n".join(body)
                i = nxt
                if BASH_C.search(text):
                    continue          # the caller asked for bash in the documented way
                action, uses_line = owning_action(lines, script_line, indent)
                shell, shell_line = runs_with(action, root)
                if shell == "bash":
                    continue          # this action runs it with bash; the constructs are fine
                unknown_shell = shell != "sh"
                code = "\n".join(without_comments(body))
                for label, rx in CONSTRUCTS:
                    for hit in rx.finditer(code):
                        offset = code[:hit.start()].count("\n")
                        findings.append({
                            "unknown_shell": unknown_shell,
                            "path": rel,
                            "line": i - len(body) + offset,
                            "construct": label,
                            "action": action,
                            "uses_line": uses_line,
                            "shell": shell,
                            "shell_line": shell_line,
                            "text": body[offset].strip()[:120],
                        })
    return findings, scanned


def allowlist(path):
    counts = {}
    reasons = {}
    if not os.path.exists(path):
        return counts, reasons
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        if not line.strip() or line.strip().startswith("#"):
            continue
        parts = line.split(None, 2)
        if len(parts) < 2 or not parts[1].isdigit():
            continue
        counts[parts[0]] = int(parts[1])
        reasons[parts[0]] = parts[2] if len(parts) > 2 else ""
    return counts, reasons


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    ap.add_argument("--allowlist", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "sh-script-inputs-allowlist.txt"))
    args = ap.parse_args()

    findings, scanned = scan(args.root)
    if scanned == 0:
        print("COULD-NOT-RUN: no `script:` input was found under .github/workflows or .github/actions, so this checked nothing. A check that scanned no input is not a pass.")
        return 3

    allowed, reasons = allowlist(args.allowlist)
    by_path = {}
    for f in findings:
        by_path.setdefault(f["path"], []).append(f)

    problems = 0
    for path, hits in sorted(by_path.items()):
        limit = allowed.get(path, 0)
        for h in hits:
            named = f"{h['path']}:{h['line']} `script:` input to {h['action'] or '(no action named above it)'}"
            if h["shell"] == "sh" and h["shell_line"]:
                named += f" (run with sh - {os.path.basename(h['action'])}/action.yml:{h['shell_line']})"
            elif h["shell"] == "sh":
                named += " (run with sh)"
            if h["unknown_shell"]:
                print(f"carried  {named} uses {h['construct']}: {h['text']} - this action is not one of this repository's, so how it runs the input is not in the tree to read")
                continue
            if limit >= len(hits) and hits.index(h) < limit:
                print(f"carried  {named} uses {h['construct']}: {h['text']}")
                continue
            problems += 1
            print(f"FAIL: {named} uses {h['construct']}, which sh does not have - {h['text']}")
            print("       wrap the body in `bash -c '...'`, the way cortex-device-gate.yml does, or use POSIX")
    for path, limit in sorted(allowed.items()):
        got = len(by_path.get(path, []))
        if got < limit:
            problems += 1
            print(f"FAIL: {path} is allowed {limit} and now has {got} - lower the ratchet in the same change that fixed it")
        elif got == 0 and limit:
            problems += 1
            print(f"FAIL: {path} is listed and has none left - remove the line ({reasons.get(path, '')})")

    print(f"\n{scanned} `script:` input(s) read, {len(findings)} bash-only construct(s) in {len(by_path)} file(s), {len(allowed)} allowlisted file(s), {problems} problem(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
