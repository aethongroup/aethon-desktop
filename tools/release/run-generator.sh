#!/usr/bin/env bash
# run-generator.sh - run the generator a product declares, before a check that needs what it writes.
#
# WHY THIS EXISTS. CORTEX's payload could not be cut from a clean checkout: public/version.json is generated and
# untracked, `release-payload.yml` never runs build.mjs, and the version check then found no file to read and
# refused - correctly, for a reason the pack created. products.json already declares the command that writes it
# (`web.build.generator`); nothing ran it.
#
# A PRODUCT WITH NO DECLARED GENERATOR IS NOT A FAILURE: its carriers are committed, and there is nothing to
# write. That is five of the six products with stamped_in_tree true - lucid, forge, eon, ident and datum-tv carry
# their carriers in the repository. Only CORTEX declares a generator, and only CORTEX needed this step.
#
# Usage:  run-generator.sh --product cortex [--root .] [--tree cortex/site-src]
# Exit:   0 ran, or nothing to run; 1 the generator ran and failed (the job must fail loudly); 3 it ran and the
#         carrier is still absent, so the check that follows would refuse for a reason nobody can act on.
set -uo pipefail
PRODUCT=""; ROOT="."; TREE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --product) PRODUCT=${2:-}; shift 2 ;;
    --root) ROOT=${2:-}; shift 2 ;;
    --tree) TREE=${2:-}; shift 2 ;;
    *) echo "usage: run-generator.sh --product NAME [--root .] [--tree DIR]" >&2; exit 2 ;;
  esac
done
[ -n "$PRODUCT" ] || { echo "usage: run-generator.sh --product NAME" >&2; exit 2; }

GEN=$(python3 - "$ROOT" "$PRODUCT" <<'PYGEN'
import json,sys
root, product = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(root + '/tools/release/products.json'))
except Exception:
    print(''); raise SystemExit(0)
prods = d.get('products', d)
p = prods.get(product) or {}
print((p.get('web') or {}).get('build', {}).get('generator') or '')
PYGEN
)
if [ -z "$GEN" ]; then
  echo "generator: $PRODUCT declares none, so its carriers are the repository's and nothing was generated"
  exit 0
fi

echo "generator: $PRODUCT declares '$GEN' - running it before the check that reads what it writes"
if ! ( cd "$ROOT" && bash -c "$GEN" ); then
  echo "FAIL: the generator '$GEN' failed, so the tree this run would pack does not carry what the check needs. That is a real failure, not a missing file."
  exit 1
fi

# THE CARRIER THE GENERATOR EXISTS FOR. A generator that succeeds and writes nothing leaves the next step to
# refuse with "no file to read", which is the sentence this whole change is here to stop.
# WHICH DIRECTORY THE CARRIER IS IN DEPENDS ON THE CALLER, so this looks in both rather than assuming one.
# Measured 2027-01-02: release-payload.yml passes --tree "$WEBDIR", and WEBDIR is products.json's web.dir -
# cortex/site-src/public, the SERVED directory, because that is what the pack reads. This script appended the
# served subtree name to it again and looked for cortex/site-src/public/public/version.json, so every CORTEX
# payload refused with COULD-NOT-RUN after a build that had succeeded and written the file. The fixture passed
# because it called the script with --tree web and planted the carrier at web/public/version.json - it tested the
# convention the script had, not the call the workflow makes. Both are accepted here, the served directory first.
if [ -n "$TREE" ]; then
  SUBTREE=$(python3 - "$ROOT" "$PRODUCT" <<'PYSUB'
import json, sys
root, product = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(root + '/tools/release/products.json'))
except Exception:
    print('public'); raise SystemExit(0)
prods = d.get('products', d)
p = prods.get(product) or {}
print(((p.get('web') or {}).get('build', {}).get('derive') or {}).get('tree') or 'public')
PYSUB
)
  CARRIER=""
  for cand in "$ROOT/$TREE/version.json" "$ROOT/$TREE/$SUBTREE/version.json"; do
    if [ -f "$cand" ]; then CARRIER="$cand"; break; fi
  done
  if [ -z "$CARRIER" ]; then
    echo "COULD-NOT-RUN: '$GEN' exited 0 and neither $ROOT/$TREE/version.json nor $ROOT/$TREE/$SUBTREE/version.json exists, so the check that follows would refuse for a reason the generator created. A generator that writes nothing is a broken generator, not a missing file."
    exit 3
  fi
  echo "generator: done; $CARRIER is present"
else
  echo "generator: done; no tree was named, so no carrier was looked for"
fi
exit 0
