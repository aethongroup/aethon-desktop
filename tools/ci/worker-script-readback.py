#!/usr/bin/env python3
"""Print the facts of a worker script's settings that a record has to carry: its bindings and its
compatibility date. Reads the settings response from GET /workers/scripts/<name>/settings."""
import json
import sys

d = json.load(open(sys.argv[1], encoding='utf-8'))
r = d.get('result', d) or {}
print('  bindings:', [(b.get('type'), b.get('name'), b.get('class_name')) for b in r.get('bindings', [])])
print('  compatibility_date:', r.get('compatibility_date'))
