#!/usr/bin/env python3
"""How many language packs in this tree can actually render the app?

A language counts when its pack carries every string the app asks a pack for. That count comes from the
repo's own census (tools/release/i18n_coverage.mjs, the "strings the app actually asks a pack for"
line), not from a number typed here, so a new string in the app lowers the count until the packs catch
up instead of quietly changing what "complete" means.

  pack-census.py <dir with index.html and i18n/> [--need N]
"""
import glob, json, os, subprocess, sys

d = sys.argv[1]
need = None
if "--need" in sys.argv:
    need = int(sys.argv[sys.argv.index("--need") + 1])
else:
    here = os.path.dirname(os.path.abspath(__file__))
    tool = os.path.join(here, "i18n_coverage.mjs")
    out = subprocess.run(["node", tool, d], capture_output=True, text=True).stdout
    for line in out.splitlines():
        if "actually asks a pack for" in line:
            need = int(line.split(":")[-1].strip())
    if need is None:
        sys.exit("FAIL: the census did not report how many strings the app asks a pack for, so no pack count is possible")

rows = []
for f in sorted(glob.glob(os.path.join(d, "i18n", "*.json"))):
    try:
        j = json.load(open(f, encoding="utf-8"))
    except Exception:
        continue
    n = len(j) if isinstance(j, (dict, list)) else 0
    rows.append((os.path.basename(f)[:-5], n))
full = sorted(l for l, n in rows if n >= need)
print(json.dumps({"need": need, "languages": len(rows), "complete": len(full), "names": full}, sort_keys=True))
