#!/usr/bin/env python3
"""Every empty catch block has to be accounted for.

`catch (Throwable t) { }` is right for a release() or a dialog dismiss(), and wrong for a write, a
delete or an install: the failure disappears and the person is told nothing. This tool lists every
empty catch in the app, and fails when one is not in catch-allowlist.txt with a stated reason.

    python3 tools/catch-audit.py            # fail on anything unaccounted for
    python3 tools/catch-audit.py --list     # print every site with its key, for writing the list

The allowlist is keyed by file and by the statement the catch wraps, not by line number, because
line numbers move with every edit above them. An entry that no longer matches anything is reported
as stale: a list that keeps entries for code that is gone stops being read.
"""
import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, os.pardir, "app", "src")
ALLOW = os.path.join(HERE, "catch-allowlist.txt")

# The kinds an empty catch may be. A CLOSED SET on purpose: an entry whose kind is free text is an entry nobody
# had to classify, and an allowlist nobody has to classify is a place to hide things.
KINDS = {"cleanup", "platform", "fallback", "diag"}

# ANY EXCEPTION TYPE, not just the two generic ones. Measured 2026-12-29: the old pattern found 55 empty
# catches and missed two - both `catch (InterruptedException e) { }`, in Updater.java:239 and Engine.java:92 -
# because the type was not Throwable or Exception. The two it could not see were the two that matter most: a
# swallowed interrupt leaves a retry loop that cannot be cancelled. A scan whose population is narrower than
# the question it answers is the expensive kind of honest.
EMPTY = re.compile(r"catch\s*\(\s*[\w.$]+(?:\s*<[^>]*>)?\s+\w+\s*\)\s*\{\s*\}")


def norm(text):
    return " ".join(text.split())


def java_files(root):
    for base, _dirs, names in os.walk(root):
        for name in sorted(names):
            if name.endswith(".java"):
                yield os.path.join(base, name)


def key_for(text, start):
    """The guarded code immediately before the catch, as the allowlist key.

    These files are written densely, so the 90 characters before the catch keyword are the call the
    catch is answering for. Keying on that instead of a line number means the entry survives edits
    above it and dies when the guarded call itself changes, which is when it should be re-read.
    """
    before = text[max(0, start - 90): start]
    return norm(before)


def sites(root=None):
    out = []
    for path in java_files(root or SRC):
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            text = fh.read()
        for m in EMPTY.finditer(text):
            # Keys are relative to the source root, so the same list reads the same whether it is
            # pointed at the repo or at a throwaway tree in the selftest.
            rel = os.path.relpath(path, root or SRC).replace(os.sep, "/")
            line = text.count("\n", 0, m.start()) + 1
            out.append((rel, line, key_for(text, m.start())))
    return out


def read_allow(path=None):
    entries = []
    path = path or ALLOW
    if not os.path.isfile(path):
        return entries
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            line = raw.rstrip("\n")
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            # The guarded code can itself contain a pipe (a || b), so the file is the first field
            # and the reason is the last: everything between them is the key.
            parts = line.split(" | ")
            if len(parts) < 4:
                raise SystemExit("FAIL: catch-allowlist.txt line is not 'file | statement | kind | reason': %r" % line)
            kind = parts[-2].strip()
            if kind not in KINDS:
                raise SystemExit("FAIL: catch-allowlist.txt entry has kind %r, which is not one of %s: %r"
                                 % (kind, ", ".join(sorted(KINDS)), line))
            entries.append((parts[0].strip(), " | ".join(parts[1:-2]).strip(), kind, parts[-1].strip()))
    return entries


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", action="store_true", help="print every site, for writing the allowlist")
    ap.add_argument("--src", default=SRC, help="the source tree to scan (the selftest points it at a fake one)")
    ap.add_argument("--allow", default=ALLOW, help="the allowlist to read (the selftest points it at its own)")
    args = ap.parse_args(argv)

    found = sites(args.src)
    allow = read_allow(args.allow)
    allowed = {(f, s) for f, s, _k, _r in allow}

    if args.list:
        for rel, line, stmt in found:
            print("%s:%d" % (rel, line))
            print("    %s" % stmt)
        print("total %d empty catch blocks" % len(found))
        return 0

    used = set()
    unexplained = []
    for rel, line, stmt in found:
        if (rel, stmt) in allowed:
            used.add((rel, stmt))
        else:
            unexplained.append((rel, line, stmt))

    stale = [e for e in allowed if e not in used]
    counts = {}
    for _f, _s, k, _r in allow:
        counts[k] = counts.get(k, 0) + 1

    for rel, line, stmt in unexplained:
        print("FAIL: unexplained empty catch %s:%d" % (rel, line))
        print("      wraps: %s" % stmt)
        print("      fix it (log it, or surface it) or add it to tools/catch-allowlist.txt with a reason")
    for rel, stmt in stale:
        print("FAIL: stale allowlist entry, nothing matches it: %s | %s" % (rel, stmt))

    if unexplained or stale:
        return 1
    print("catch audit: %d empty catch blocks, all accounted for (%s)"
          % (len(found), ", ".join("%s %d" % (k, counts[k]) for k in sorted(counts))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
