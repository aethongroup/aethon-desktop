#!/usr/bin/env python3
"""Write the platforms a release does NOT carry into its body, as a line a person reads.

Why this is a file and not an inline heredoc in the workflow: a release that goes public with a declared
platform missing is a real state (allow_missing), and the failure that matters is not that it publishes - it is
that the release says nothing and the next reader sees a clean gate. The line is rebuilt rather than appended,
so a re-run replaces it instead of stacking copies.

usage: declare-absence.py <body-in> <body-out> <json {"present":[],"missing":[]}> <version>
"""
import json, sys

body_in, body_out, absent_json, version = sys.argv[1:5]
absent = json.loads(absent_json)
try:
    body = open(body_in, encoding="utf-8").read()
except OSError:
    body = ""
MARK = "**Platforms this release does not carry.**"
lines = [l for l in body.split("\n") if not l.startswith(MARK)]
if absent.get("missing"):
    lines.append(
        f"{MARK} {', '.join(absent['missing'])} - declared by the cortex-desktop family in "
        f"tools/release/products.json, absent from this tag at {version}. The build-identity documents of the "
        f"platforms that ARE here were not asserted on this path, because a gate that asserts every declared "
        f"platform's identity cannot pass while one is absent."
    )
open(body_out, "w", encoding="utf-8").write("\n".join(lines).rstrip() + "\n")
print(f"declared absence written: missing={absent.get('missing')}")
