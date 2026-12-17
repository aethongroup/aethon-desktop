#!/usr/bin/env python3
"""Write the platform set this gate just asserted into the release body.

The set is derived from the assertions, after they passed, by the one party that has seen every leg. It used to
be written by a leg four lines before that leg published, which is how a release could go public with a platform
missing and a body that vouched for it.
"""
import sys

path, platforms, version = sys.argv[1], sys.argv[2], sys.argv[3]
line = f"Platforms in this release: {platforms}. Missing: none. All at {version}."
try:
    body = open(path, encoding="utf-8").read()
except FileNotFoundError:
    body = ""
out, seen = [], False
for ln in body.splitlines():
    if ln.startswith("Platforms in this release:"):
        out.append(line)
        seen = True
    else:
        out.append(ln)
if not seen:
    if out and out[-1].strip():
        out.append("")
    out.append(line)
open(path, "w", encoding="utf-8").write("\n".join(out).rstrip() + "\n")
