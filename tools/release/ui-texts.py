#!/usr/bin/env python3
"""Print what a uiautomator dump actually carries: index, class, bounds and text, duplicates named.

  ui-texts.py /tmp/u.xml [limit]

Why bounds and an index: text alone tells the next attempt what to look for, not where - and "which of these
four nodes did you mean" is the question that follows. Why duplicates are called out: a page with two nodes
carrying the same words is a real ambiguity, and a drive that silently picks the first is guessing.

Why this exists at all: a verdict of "the control was not there" is unreadable on its own. On 2026-12-14 a run
reported exactly that about a 52 KB dump of real page content, and the dump itself lived in /tmp and died with
the runner, so the one thing that would have answered it was thrown away.
"""
import sys
import xml.etree.ElementTree as ET
from collections import Counter

path = sys.argv[1]
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 40
try:
    root = ET.parse(path).getroot()
except Exception as err:
    print(f"  (the dump could not be parsed: {err})")
    raise SystemExit(0)

rows = []
for index, node in enumerate(root.iter("node")):
    text = (node.get("text") or "").strip() or (node.get("content-desc") or "").strip()
    if text:
        rows.append((index, node.get("class"), node.get("bounds"), text))

if not rows:
    print("  (no node in the dump carries text or a description)")
    raise SystemExit(0)

counts = Counter(r[3] for r in rows)
for index, cls, bounds, text in rows[:limit]:
    dup = f"  <- also carried by {counts[text] - 1} other node(s)" if counts[text] > 1 else ""
    print(f"  #{index:<4} {cls} {bounds} {text[:90]}{dup}")
if len(rows) > limit:
    print(f"  ... and {len(rows) - limit} more node(s) carrying text")
print(f"  ({len(rows)} node(s) with text; {sum(1 for c in counts.values() if c > 1)} distinct text(s) appear more than once)")
